import { useMemo, useRef, useState } from 'react';
import { AcademyLogo, PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { SmartQrMatrix, buildQrRectPaths } from '../components/SmartQrMatrix';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import { NfcStudentReadResult, useWebNfcReader } from '../utils/webNfc';

const ROLE_CAN_MANAGE_ALL_CARDS = new Set<PortalRole>([
  PortalRole.Registrar,
  PortalRole.StudyExams,
  PortalRole.Department,
  PortalRole.Finance,
  PortalRole.FacultyAffairs,
  PortalRole.Admin,
]);

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getHolderMonogram(name: string): string {
  const parts = name
    .replace(/أ\.د\.|د\.|أ\.|م\./g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'LA';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}

export function SmartIdCards() {
  const {
    sessionRole,
    userProfile,
    smartCards,
    smartCardBundles,
    getSmartCardBundle,
    rotateSmartCardQr,
    toggleSmartCardStatus,
    renewSmartCardValidity,
    issueSmartCardForHolder,
    verifySmartCardToken,
    admissions,
    facultyMembers,
    navigate,
    showToast,
  } = usePortal();

  const effectiveRole: PortalRole =
    sessionRole || userProfile?.portalRole || PortalRole.Student;

  const isManagerView = ROLE_CAN_MANAGE_ALL_CARDS.has(effectiveRole);
  const canIssueCards =
    effectiveRole === PortalRole.Registrar ||
    effectiveRole === PortalRole.Department ||
    effectiveRole === PortalRole.FacultyAffairs ||
    effectiveRole === PortalRole.Admin;

  const lockedHolderId = useMemo(() => {
    const profileCode = userProfile?.universityCode;
    if (profileCode && smartCards.some((c) => c.holderId === profileCode)) {
      return profileCode;
    }
    if (
      effectiveRole === PortalRole.Professor ||
      effectiveRole === PortalRole.Supervisor ||
      effectiveRole === PortalRole.FacultyAffairs
    ) {
      return 'FAC-1084';
    }
    return 'LA-2025-1042';
  }, [effectiveRole, smartCards, userProfile?.universityCode]);

  const [selectedHolderId, setSelectedHolderId] = useState<string>(lockedHolderId);
  const [cardViewMode, setCardViewMode] = useState<'dual' | 'front' | 'back'>('dual');
  const [directoryFilter, setDirectoryFilter] = useState<
    'all' | 'student' | 'faculty' | 'flagged'
  >(effectiveRole === PortalRole.FacultyAffairs ? 'faculty' : 'all');
  const [directorySearch, setDirectorySearch] = useState('');

  const activeHolderId = isManagerView ? selectedHolderId : lockedHolderId;
  const activeBundle =
    getSmartCardBundle(activeHolderId) ||
    getSmartCardBundle(lockedHolderId) ||
    smartCardBundles[0];

  const [verifyQuery, setVerifyQuery] = useState('');
  const [verifySubmitted, setVerifySubmitted] = useState('');
  const [suspendReason, setSuspendReason] = useState('تعليق إداري / مراجعة قيد');
  const [issueTargetId, setIssueTargetId] = useState('');

  const unissuedHolders = useMemo(() => {
    const existing = new Set(smartCards.map((c) => c.holderId));
    const admOptions =
      effectiveRole === PortalRole.FacultyAffairs
        ? []
        : admissions
            .filter((a) => a.assignedUniversityId && !existing.has(a.assignedUniversityId))
            .map((a) => ({
              id: a.assignedUniversityId as string,
              label: `${a.name} — طالب مقبول (${a.assignedUniversityId})`,
            }));
    const facOptions = facultyMembers
      .filter((f) => !existing.has(f.id))
      .map((f) => ({
        id: f.id,
        label: `${f.name} — ${f.rank} (${f.id})`,
      }));
    return [...admOptions, ...facOptions];
  }, [admissions, effectiveRole, facultyMembers, smartCards]);

  const filteredDirectoryBundles = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return smartCardBundles.filter((b) => {
      if (directoryFilter === 'student' && b.card.cardType !== 'student') return false;
      if (directoryFilter === 'faculty' && b.card.cardType !== 'faculty') return false;
      if (
        directoryFilter === 'flagged' &&
        b.card.status === 'active' &&
        !b.financialHoldActive
      ) {
        return false;
      }
      if (!q) return true;
      return (
        b.card.holderName.toLowerCase().includes(q) ||
        b.card.holderId.toLowerCase().includes(q) ||
        b.card.department.toLowerCase().includes(q) ||
        b.card.qrToken.toLowerCase().includes(q)
      );
    });
  }, [smartCardBundles, directoryFilter, directorySearch]);

  const verificationResult = useMemo(
    () => (verifySubmitted ? verifySmartCardToken(verifySubmitted) : null),
    [verifySubmitted, verifySmartCardToken],
  );

  const nfc = useWebNfcReader();
  const nfcTerminalRef = useRef<HTMLElement | null>(null);
  const [nfcPanelExpanded, setNfcPanelExpanded] = useState(false);

  const nfcMatchedBundle = useMemo(() => {
    const read = nfc.lastRead;
    if (!read) return undefined;
    const candidates = [
      read.embedded.qrToken,
      read.embedded.holderId,
      read.embedded.cardId,
      read.lookupToken,
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim().toUpperCase());
    if (candidates.length === 0) return undefined;

    return smartCardBundles.find((b) => {
      const qrMatch = candidates.includes(b.card.qrToken.toUpperCase());
      if (qrMatch) return true;
      if (isManagerView || b.card.holderId === lockedHolderId) {
        return (
          candidates.includes(b.card.holderId.toUpperCase()) ||
          candidates.includes(b.card.cardId.toUpperCase())
        );
      }
      return false;
    });
  }, [nfc.lastRead, smartCardBundles, isManagerView, lockedHolderId]);

  const handleTapToRead = async (scrollToTerminal = false) => {
    setNfcPanelExpanded(true);
    if (scrollToTerminal && nfcTerminalRef.current) {
      nfcTerminalRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (nfc.status === 'scanning') {
      nfc.stopScan();
      showToast('تم إيقاف انتظار قراءة البطاقة عبر NFC.');
      return;
    }
    await nfc.startScan((result: NfcStudentReadResult) => {
      if (result.lookupToken) {
        setVerifyQuery(result.lookupToken);
        setVerifySubmitted(result.lookupToken);
      }
      const qrUpper = result.embedded.qrToken?.toUpperCase();
      const idUpper = (result.embedded.holderId || result.lookupToken).toUpperCase();
      const matched = smartCardBundles.find(
        (b) =>
          (qrUpper && b.card.qrToken.toUpperCase() === qrUpper) ||
          (isManagerView &&
            (b.card.holderId.toUpperCase() === idUpper ||
              b.card.cardId.toUpperCase() === idUpper)),
      );
      if (matched && isManagerView) {
        setSelectedHolderId(matched.card.holderId);
      }
      const displayLabel =
        matched?.card.holderName ||
        result.embedded.holderName ||
        result.embedded.holderId ||
        result.serialNumber;
      showToast(`تمت قراءة البطاقة الفيزيائية عبر NFC: ${displayLabel}`);
    });
  };

  const isFacultyCard = activeBundle?.card.cardType === 'faculty';
  const isSuspended = activeBundle?.card.status !== 'active';

  const handleOpenLinkedScreen = (screen: ScreenId, roleOverride?: PortalRole) => {
    navigate(screen, roleOverride || effectiveRole);
  };

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      showToast(`تم نسخ رمز التحقق (${token}) إلى الحافظة.`);
    } catch {
      showToast(`رمز التحقق الفوري: ${token}`);
    }
  };

  const handleDownloadDigitalPass = () => {
    if (!activeBundle) return;
    const { card } = activeBundle;
    const bgStart = isSuspended ? '#382E2D' : isFacultyCard ? '#001D2E' : '#3D0302';
    const bgEnd = isSuspended ? '#554340' : isFacultyCard ? '#00334C' : '#5A1812';
    const qrPath = buildQrRectPaths(card.qrToken);
    const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="460" viewBox="0 0 760 460" direction="rtl">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgStart}"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
  </defs>
  <rect width="760" height="460" rx="22" fill="url(#cardBg)"/>
  <path d="M0,360 C180,290 360,420 760,310 L760,460 L0,460 Z" fill="#FFFFFF" fill-opacity="0.05"/>
  <rect x="28" y="28" width="164" height="164" rx="14" fill="#FFFFFF"/>
  <g transform="translate(38,38) scale(5.76)">
    <path d="${qrPath}" fill="#191110"/>
  </g>
  <text x="720" y="64" text-anchor="end" fill="#FED269" font-family="Cairo, Arial, sans-serif" font-size="22" font-weight="700">الأكاديمية الليبية للدراسات العليا</text>
  <text x="720" y="92" text-anchor="end" fill="#FFFFFF" fill-opacity="0.85" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="14">${escapeXml(isFacultyCard ? 'بطاقة عضو هيئة تدريس ومشرف علمي' : 'بطاقة طالب دراسات عليا — اللائحة 501')}</text>
  <text x="720" y="180" text-anchor="end" fill="#FFFFFF" font-family="Cairo, Arial, sans-serif" font-size="30" font-weight="700">${escapeXml(card.holderName)}</text>
  <text x="720" y="218" text-anchor="end" fill="#FFFFFF" fill-opacity="0.9" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="16">${escapeXml(card.department)} — ${escapeXml(card.programOrRank)}</text>
  <line x1="32" y1="270" x2="728" y2="270" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1"/>
  <text x="720" y="315" text-anchor="end" fill="#FFFFFF" fill-opacity="0.72" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="13">${escapeXml(isFacultyCard ? 'الرقم الوظيفي' : 'الرقم الجامعي')}</text>
  <text x="720" y="346" text-anchor="end" fill="#FFFFFF" font-family="IBM Plex Mono, monospace" font-size="20" font-weight="700">${escapeXml(card.holderId)}</text>
  <text x="450" y="315" text-anchor="end" fill="#FFFFFF" fill-opacity="0.72" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="13">الحالة</text>
  <text x="450" y="346" text-anchor="end" fill="#FED269" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="18" font-weight="600">${escapeXml(activeBundle.academicStatus)}</text>
  <text x="190" y="315" text-anchor="end" fill="#FFFFFF" fill-opacity="0.72" font-family="IBM Plex Sans Arabic, Arial, sans-serif" font-size="13">الصلاحية حتى</text>
  <text x="190" y="346" text-anchor="end" fill="#FFFFFF" font-family="IBM Plex Mono, monospace" font-size="18">${escapeXml(card.validUntil)}</text>
  <text x="720" y="422" text-anchor="end" fill="#FFFFFF" fill-opacity="0.75" font-family="IBM Plex Mono, monospace" font-size="13">TOKEN: ${escapeXml(card.qrToken)} · REF: ${escapeXml(card.linkedRecordRef || 'REG')}</text>
</svg>`;
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LA-SmartPass-${card.holderId}-V${card.qrVersion}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`تم تنزيل البطاقة الرقمية (${card.holderId}) بصيغة SVG عالية الدقة.`);
  };

  const gateAccessItems = activeBundle
    ? [
        {
          label: 'بوابات الحرم الجامعي والمختبرات',
          allowed: !isSuspended,
          stateText: !isSuspended ? 'عبور مفعّل' : 'عبور موقوف',
          icon: 'door_sliding',
        },
        {
          label: 'المكتبة المركزية والمستودع الرقمي',
          allowed: !isSuspended,
          stateText: !isSuspended ? 'استعارة وبحث متاح' : 'مقيد مؤقتاً',
          icon: 'local_library',
        },
        {
          label: 'قاعات الامتحانات والجلوس الرسمي',
          allowed: !isSuspended && !activeBundle.financialHoldActive,
          stateText: isSuspended
            ? 'البطاقة موقوفة'
            : activeBundle.financialHoldActive
              ? 'مقيد مالياً (يتطلب السداد)'
              : 'مؤهل لدخول القاعات',
          icon: 'fact_check',
        },
        {
          label: isFacultyCard ? 'الإشراف واللجان العلمية' : 'المناقشة والتوثيق الأكاديمي',
          allowed: activeBundle.isLiveEligible,
          stateText: activeBundle.isLiveEligible ? 'صلاحية كاملة' : 'مراجعة مستحقة',
          icon: 'verified_user',
        },
      ]
    : [];

  return (
    <PortalLayout
      role={effectiveRole}
      title="البطاقة الجامعية والمهنية الذكية"
      subtitle="هوية رقمية مشفّرة مرتبطة لحظياً بسجلات القيد والمالية والامتحانات والإشراف العلمي"
    >
      {/* Hero Smart Pass Stage + Live Access Gate Telemetry */}
      {activeBundle && (
        <section
          aria-label="منصة عرض البطاقة الذكية والتحكم"
          className="flex flex-col gap-gutter-lg"
        >
          {/* Primary Visual Showcase: Interactive ISO ID-1 Card Pair */}
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  بطاقة الهوية الرقمية — {activeBundle.card.holderName}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {activeBundle.card.holderId} · {activeBundle.card.linkedRecordRef || 'REG-LIVE'} ·{' '}
                  {activeBundle.card.status === 'active'
                    ? 'سارية المفعول'
                    : activeBundle.card.status === 'suspended'
                      ? 'موقوفة مؤقتاً'
                      : 'منتهية الصلاحية'}
                </p>
              </div>

              {/* Interactive Segmented Control */}
              <div
                role="tablist"
                aria-label="وضع معاينة البطاقة"
                className="print:hidden inline-flex items-center gap-1 p-1 bg-light-surface-container rounded-lg shrink-0"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={cardViewMode === 'dual'}
                  onClick={() => setCardViewMode('dual')}
                  className={`px-3 py-1.5 text-label-md rounded-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    cardViewMode === 'dual'
                      ? 'bg-light-surface-container-lowest text-light-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  عرض الوجهين
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={cardViewMode === 'front'}
                  onClick={() => setCardViewMode('front')}
                  className={`px-3 py-1.5 text-label-md rounded-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    cardViewMode === 'front'
                      ? 'bg-light-surface-container-lowest text-light-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  الوجه الأمامي
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={cardViewMode === 'back'}
                  onClick={() => setCardViewMode('back')}
                  className={`px-3 py-1.5 text-label-md rounded-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    cardViewMode === 'back'
                      ? 'bg-light-surface-container-lowest text-light-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  الوجه الخلفي
                </button>
              </div>
            </div>

            <div
              className={`grid gap-gutter-lg ${
                cardViewMode === 'dual' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-[540px]'
              }`}
            >
              {/* Front Face */}
              {(cardViewMode === 'dual' || cardViewMode === 'front') && (
                <article
                  aria-label="الوجه الأمامي للبطاقة الذكية"
                  className={`print-avoid-break relative overflow-hidden rounded-xl p-gutter-lg min-h-[268px] flex flex-col justify-between gap-gutter-md border ${
                    isSuspended
                      ? 'bg-light-surface-container-high text-light-on-surface border-light-error/50'
                      : isFacultyCard
                        ? 'bg-gradient-to-br from-[#001D2E] to-[#00334C] text-white border-[#775A00]/40'
                        : 'bg-gradient-to-br from-[#3D0302] to-[#5A1812] text-white border-[#775A00]/40'
                  }`}
                >
                  {/* Subtle Security Guilloché Pattern SVG */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 400 260"
                    className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.07]"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M-20,210 C80,140 180,260 420,140"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M-20,230 C110,165 210,275 420,165"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                    />
                    <circle cx="340" cy="45" r="95" fill="none" stroke="currentColor" strokeWidth="1" />
                    <circle cx="340" cy="45" r="70" fill="none" stroke="currentColor" strokeWidth="0.75" />
                  </svg>

                  {/* Top Institutional Header */}
                  <header className="relative z-10 flex items-start justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <div className="rounded-sm bg-white/95 p-0.5 shrink-0">
                        <AcademyLogo sizeClass="w-10 h-10 shrink-0" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-headline text-title-md leading-tight truncate">
                          الأكاديمية الليبية للدراسات العليا
                        </h3>
                        <p className="font-body text-body-sm opacity-80 truncate">
                          {isFacultyCard
                            ? 'هوية عضو هيئة التدريس والإشراف'
                            : 'هوية طالب الدراسات العليا · اللائحة 501'}
                        </p>
                      </div>
                    </div>

                    {/* Smart EMV Chip + Contactless Waves */}
                    <div className="flex items-center gap-1.5 shrink-0 opacity-90" aria-hidden="true">
                      <svg width="28" height="22" viewBox="0 0 28 22" fill="none">
                        <rect
                          x="0.75"
                          y="0.75"
                          width="26.5"
                          height="20.5"
                          rx="3.5"
                          fill="#FED269"
                          fillOpacity="0.88"
                          stroke="#775A00"
                          strokeWidth="1"
                        />
                        <path
                          d="M9 1V21M19 1V21M1 8H9M1 14H9M19 8H27M19 14H27"
                          stroke="#3F2E00"
                          strokeOpacity="0.55"
                          strokeWidth="1"
                        />
                      </svg>
                      <span className="material-symbols-outlined text-[20px]">contactless</span>
                    </div>
                  </header>

                  {/* Holder Identity Core */}
                  <div className="relative z-10 flex items-center gap-gutter-md py-1">
                    <div
                      aria-hidden="true"
                      className={`w-14 h-14 rounded-lg border flex items-center justify-center font-headline text-title-lg shrink-0 ${
                        isSuspended
                          ? 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface'
                          : 'bg-white/10 border-white/25 text-[#FED269]'
                      }`}
                    >
                      {getHolderMonogram(activeBundle.card.holderName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="font-label text-label-sm opacity-75 block">
                        {isFacultyCard ? 'الاسم والدرجة العلمية' : 'الاسم الكامل والبرنامج'}
                      </span>
                      <p className="font-headline text-headline-md leading-snug truncate">
                        {activeBundle.card.holderName}
                      </p>
                      <p className="font-body text-body-sm opacity-90 truncate">
                        {activeBundle.card.department} · {activeBundle.card.programOrRank}
                      </p>
                    </div>
                  </div>

                  {/* Card Footer Telemetry Strip */}
                  <footer className="relative z-10 grid grid-cols-3 gap-gutter-sm pt-gutter-sm border-t border-current/20">
                    <div>
                      <span className="font-label text-label-sm opacity-75 block">
                        {isFacultyCard ? 'الرقم الوظيفي' : 'الرقم الجامعي'}
                      </span>
                      <span className="font-mono text-label-lg tabular-nums">
                        {activeBundle.card.holderId}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm opacity-75 block">
                        القيد بالسجل
                      </span>
                      <span className="font-label text-label-md block truncate">
                        {activeBundle.academicStatus}
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="font-label text-label-sm opacity-75 block">
                        صالحة حتى
                      </span>
                      <span className="font-mono text-label-lg tabular-nums">
                        {activeBundle.card.validUntil}
                      </span>
                    </div>
                  </footer>
                </article>
              )}

              {/* Back Face */}
              {(cardViewMode === 'dual' || cardViewMode === 'back') && (
                <article
                  aria-label="الوجه الخلفي ورمز التحقق QR"
                  className="print-avoid-break bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden min-h-[268px] flex flex-col justify-between"
                >
                  {/* Security Magnetic Band */}
                  <div className="bg-[#191110] text-[#EFDFDC] px-gutter-lg py-2.5 flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-label-sm tabular-nums truncate">
                      {activeBundle.card.linkedRecordRef || 'REG-LIVE'}
                    </span>
                    <span className="font-body text-label-sm opacity-80 whitespace-nowrap">
                      التحقق الأمني الفوري — اللائحة 501
                    </span>
                  </div>

                  {/* Deterministic QR + Status */}
                  <div className="p-gutter-lg flex flex-col lg:flex-row items-center gap-gutter-md flex-1">
                    <SmartQrMatrix
                      token={activeBundle.card.qrToken}
                      version={activeBundle.card.qrVersion}
                      status={activeBundle.card.status}
                      size={128}
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs text-center lg:text-right">
                      <span
                        className={`font-label text-label-md ${
                          isSuspended
                            ? 'text-light-error'
                            : activeBundle.financialHoldActive
                              ? 'text-warning'
                              : 'text-success'
                        }`}
                      >
                        {isSuspended
                          ? 'البطاقة موقوفة إدارياً'
                          : activeBundle.financialHoldActive
                            ? 'سارية مع قيد مالي للامتحان'
                            : 'موثقة ومفعّلة بالكامل'}
                      </span>
                      <h3 className="font-headline text-title-md text-light-on-surface leading-snug">
                        {activeBundle.eligibilitySummary}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        يُستخدم رمز QR للمطابقة الحية على بوابات الحرم وقاعات الامتحان والمكتبة.
                      </p>
                      <div className="pt-1 flex items-center justify-center lg:justify-start gap-gutter-xs">
                        <code
                          dir="ltr"
                          className="font-mono text-label-md text-light-primary tabular-nums select-all truncate"
                        >
                          {activeBundle.card.qrToken}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyToken(activeBundle.card.qrToken)}
                          aria-label="نسخ رمز التحقق QR"
                          className="p-1.5 rounded hover:bg-light-surface-container-low text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change shrink-0"
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            content_copy
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}
            </div>
          </div>

          {/* Gate Telemetry & Operational Control Strip (Single-Elevation Surface, No Nested Cards) */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-7 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    بوابات الصلاحية والأهلية اللحظية
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تحديث تلقائي مرتبط بحالة القيد والذمة المالية
                  </p>
                </div>
                <span
                  className={`font-label text-label-md whitespace-nowrap ${
                    isSuspended
                      ? 'text-light-error'
                      : activeBundle.financialHoldActive
                        ? 'text-warning'
                        : 'text-success'
                  }`}
                >
                  {isSuspended ? 'موقوفة' : activeBundle.financialHoldActive ? 'صلاحية جزئية' : 'سارية'}
                </span>
              </div>

              <ul className="divide-y divide-light-outline-variant">
                {gateAccessItems.map((gate) => (
                  <li
                    key={gate.label}
                    className="py-2.5 flex items-center justify-between gap-gutter-sm"
                  >
                    <span className="inline-flex items-center gap-2 font-body text-body-md text-light-on-surface min-w-0">
                      <span
                        className={`material-symbols-outlined text-[18px] shrink-0 ${
                          gate.allowed ? 'text-success' : 'text-light-error'
                        }`}
                        aria-hidden="true"
                      >
                        {gate.icon}
                      </span>
                      <span className="truncate">{gate.label}</span>
                    </span>
                    <span
                      className={`font-label text-label-md whitespace-nowrap shrink-0 ${
                        gate.allowed ? 'text-success' : 'text-light-error'
                      }`}
                    >
                      {gate.stateText}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Operational Controls */}
            <div className="print:hidden xl:col-span-5 xl:border-r xl:border-light-outline-variant xl:pr-gutter-lg flex flex-col gap-gutter-sm pt-gutter-sm xl:pt-0 border-t xl:border-t-0 border-light-outline-variant">
              <h3 className="font-headline text-title-md text-light-on-surface">
                إجراءات البطاقة الرقمية والتحكم
              </h3>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  disabled={isSuspended}
                  onClick={() => rotateSmartCardQr(activeBundle.card.holderId)}
                  className="inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>تحديث رمز QR</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadDigitalPass}
                  className="inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    download
                  </span>
                  <span>تنزيل البطاقة SVG</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleTapToRead(true)}
                  className={`inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded border font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    nfc.status === 'scanning'
                      ? 'border-light-primary bg-light-primary/10 text-light-primary'
                      : 'border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {nfc.status === 'scanning' ? 'sensors' : 'contactless'}
                  </span>
                  <span>
                    {nfc.status === 'scanning' ? 'إيقاف مسح NFC' : 'قراءة بطاقة NFC'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    print
                  </span>
                  <span>طباعة</span>
                </button>
              </div>

              {isManagerView && (
                <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                  {!isSuspended && (
                    <input
                      id="card-suspend-reason"
                      type="text"
                      aria-label="سبب التعليق عند الإيقاف الإداري"
                      placeholder="سبب التعليق الإداري أو المالي..."
                      value={suspendReason}
                      onChange={(e) => setSuspendReason(e.target.value)}
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    {canIssueCards && (
                      <button
                        type="button"
                        onClick={() => renewSmartCardValidity(activeBundle.card.holderId)}
                        className="inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          event_repeat
                        </span>
                        <span>تمديد الصلاحية (+سنة)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={
                        isSuspended &&
                        activeBundle.financialHoldActive &&
                        effectiveRole !== PortalRole.Finance
                      }
                      title={
                        isSuspended &&
                        activeBundle.financialHoldActive &&
                        effectiveRole !== PortalRole.Finance
                          ? 'يتطلب رفع القيد المالي من مكتب الشؤون المالية قبل إعادة التفعيل'
                          : undefined
                      }
                      onClick={() =>
                        toggleSmartCardStatus(
                          activeBundle.card.holderId,
                          isSuspended ? 'active' : 'suspended',
                          isSuspended ? 'إعادة تفعيل رسمي من الإدارة المختصة' : suspendReason,
                        )
                      }
                      className={`inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded border font-label text-label-md transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                        isSuspended
                          ? 'border-success/40 bg-success-container/30 text-success'
                          : 'border-light-error/40 bg-light-error-container/25 text-light-error'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {isSuspended ? 'verified_user' : 'block'}
                      </span>
                      <span>
                        {isSuspended
                          ? activeBundle.financialHoldActive && effectiveRole !== PortalRole.Finance
                            ? 'مقيد مالياً (يتطلب المالية)'
                            : 'إعادة تفعيل البطاقة'
                          : 'تعليق البطاقة مؤقتاً'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Clean Hairline-Divided Live Registry Matrix (Zero Nested Cards) */}
      {activeBundle && (
        <section
          aria-label="مصفوفة الربط الحي مع السجلات"
          className="flex flex-col gap-gutter-sm"
        >
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                مصفوفة الربط الحي مع السجلات الأكاديمية والمالية
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                أي تحديث في السداد أو القيد أو محاضر الدرجات أو الإشراف ينعكس فورياً على صلاحية البطاقة
              </p>
            </div>
            {effectiveRole === PortalRole.Student && (
              <button
                type="button"
                onClick={() => handleOpenLinkedScreen(ScreenId.CourseRegistration)}
                className="font-label text-label-md text-light-primary hover:underline self-start whitespace-nowrap shrink-0"
              >
                فتح سجل تنزيل المقررات ←
              </button>
            )}
          </header>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-light-outline-variant">
            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  {isFacultyCard ? 'الدرجة العلمية والعبء' : 'السجل الأكاديمي والمعدل'}
                </span>
                <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
                  school
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface tabular-nums">
                {activeBundle.gpaOrRank}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {activeBundle.creditsOrLoad}
              </p>
            </div>

            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t md:border-t-0 border-light-outline-variant">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  {isFacultyCard ? 'التكليفات واللجان' : 'حالة القيد الفصلي'}
                </span>
                <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
                  fact_check
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface">
                {activeBundle.enrollmentSummary}
              </p>
              {effectiveRole === PortalRole.Department && (
                <button
                  type="button"
                  onClick={() => handleOpenLinkedScreen(ScreenId.DepartmentCourseEnrollment)}
                  className="font-label text-label-sm text-light-primary hover:underline text-right self-start"
                >
                  مراجعة القيد بالقسم ←
                </button>
              )}
            </div>

            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t xl:border-t-0 border-light-outline-variant">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  الموقف المالي وبراءة الذمة
                </span>
                <span
                  className={`material-symbols-outlined text-[20px] ${
                    activeBundle.financialHoldActive ? 'text-warning' : 'text-success'
                  }`}
                  aria-hidden="true"
                >
                  payments
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface tabular-nums">
                {activeBundle.financialSummary}
              </p>
              {effectiveRole === PortalRole.Student && activeBundle.financialHoldActive && (
                <button
                  type="button"
                  onClick={() => handleOpenLinkedScreen(ScreenId.FinanceTuitionFees)}
                  className="font-label text-label-sm text-light-primary hover:underline text-right self-start"
                >
                  استكمال السداد المالي ←
                </button>
              )}
            </div>

            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t border-light-outline-variant">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  أهلية الامتحانات والمحاضر
                </span>
                <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
                  grading
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface">
                {activeBundle.examSummary}
              </p>
              {(effectiveRole === PortalRole.Student || effectiveRole === PortalRole.StudyExams) && (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenLinkedScreen(
                      effectiveRole === PortalRole.StudyExams
                        ? ScreenId.StudyExamsOffice
                        : ScreenId.ExamsAndGrades,
                    )
                  }
                  className="font-label text-label-sm text-light-primary hover:underline text-right self-start"
                >
                  {effectiveRole === PortalRole.StudyExams
                    ? 'فتح مكتب الدراسة والامتحانات ←'
                    : 'عرض جدول وجلوس الامتحانات ←'}
                </button>
              )}
            </div>

            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t border-light-outline-variant">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  الرسالة العلمية والإشراف
                </span>
                <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
                  menu_book
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface">
                {activeBundle.thesisOrSupervisionSummary}
              </p>
              {(effectiveRole === PortalRole.Student || effectiveRole === PortalRole.Supervisor) && (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenLinkedScreen(
                      effectiveRole === PortalRole.Supervisor
                        ? ScreenId.ThesisSupervisionStages
                        : ScreenId.ThesisAndGraduation,
                    )
                  }
                  className="font-label text-label-sm text-light-primary hover:underline text-right self-start"
                >
                  متابعة ملف الرسالة ←
                </button>
              )}
            </div>

            <div className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t border-light-outline-variant">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  التوثيق والتخرج (QR)
                </span>
                <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
                  verified
                </span>
              </div>
              <p className="font-title text-title-md text-light-on-surface tabular-nums">
                {activeBundle.alumniSummary}
              </p>
              {effectiveRole === PortalRole.Registrar && (
                <button
                  type="button"
                  onClick={() => handleOpenLinkedScreen(ScreenId.RegistrarAlumniPortal)}
                  className="font-label text-label-sm text-light-primary hover:underline text-right self-start"
                >
                  فتح سجل المسجل والخريجين ←
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Live Security QR Scanner & Web NFC Tap-to-Read Terminal */}
      <section
        ref={nfcTerminalRef}
        aria-label="ماسح التحقق الأمني الفوري والقراءة اللاتلامسية NFC"
        className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              ماسح التحقق الفوري والقراءة اللاتلامسية (QR / Web NFC)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              امسح البطاقة الفيزيائية عبر خاصية المس البطاقة للقراءة (Web NFC) أو أدخل رمز البطاقة أو الشهادة للتحقق اللحظي
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => void handleTapToRead(false)}
              className={`inline-flex items-center justify-center gap-gutter-xs px-3.5 py-1.5 min-h-[38px] rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                nfc.status === 'scanning'
                  ? 'border-light-primary bg-light-primary text-light-on-primary'
                  : 'border-light-primary/40 bg-light-primary/5 text-light-primary hover:bg-light-primary/10'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {nfc.status === 'scanning' ? 'sensors' : 'contactless'}
              </span>
              <span>
                {nfc.status === 'scanning'
                  ? 'بانتظار ملامسة البطاقة (إلغاء)'
                  : 'المس البطاقة للقراءة · Tap to Read'}
              </span>
            </button>
            {activeBundle && (
              <button
                type="button"
                onClick={() => {
                  setVerifyQuery(activeBundle.card.qrToken);
                  setVerifySubmitted(activeBundle.card.qrToken);
                }}
                className="px-3 py-1.5 min-h-[38px] rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
              >
                فحص البطاقة المعروضة
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setVerifyQuery('QR-2026-991');
                setVerifySubmitted('QR-2026-991');
              }}
              className="px-3 py-1.5 min-h-[38px] rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              فحص شهادة خريج (QR-2026-991)
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setVerifySubmitted(verifyQuery.trim());
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
        >
          <input
            type="text"
            value={verifyQuery}
            onChange={(e) => setVerifyQuery(e.target.value)}
            placeholder={`مثال: ${activeBundle?.card.qrToken || 'LA-STU-1042-V3'} أو QR-2026-991`}
            aria-label="رمز التحقق للبطاقة أو الشهادة"
            className="flex-1 rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              qr_code_scanner
            </span>
            <span>فحص ومطابقة السجل</span>
          </button>
          {verifySubmitted && (
            <button
              type="button"
              onClick={() => {
                setVerifyQuery('');
                setVerifySubmitted('');
              }}
              className="px-gutter-md py-gutter-sm min-h-[42px] rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              مسح
            </button>
          )}
        </form>

        {/* Live Web NFC Hardware Status & Physical Card Readout */}
        {(nfcPanelExpanded || nfc.status === 'scanning' || nfc.lastRead) && (
          <div
            aria-live="polite"
            className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm"
          >
            {nfc.status === 'scanning' && (
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low rounded-md px-gutter-md py-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className="material-symbols-outlined text-light-primary text-[24px] animate-pulse shrink-0"
                    aria-hidden="true"
                  >
                    nfc
                  </span>
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-light-on-surface">
                      قارئ Web NFC نشط — قرّب البطاقة الجامعية من ظهر الهاتف
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      يتم استخلاص بيانات الطالب وسجلات NDEF (النص، الرابط، JSON) ومعرّف الشريحة فور التلامس.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => nfc.stopScan()}
                  className="px-3 py-1.5 min-h-[38px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap shrink-0"
                >
                  إيقاف المسح
                </button>
              </div>
            )}

            {(nfc.status === 'unsupported' || nfc.status === 'error') && nfc.errorMessage && (
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low rounded-md px-gutter-md py-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className={`material-symbols-outlined text-[22px] shrink-0 ${
                      nfc.status === 'error' ? 'text-light-error' : 'text-warning'
                    }`}
                    aria-hidden="true"
                  >
                    {nfc.status === 'error' ? 'error' : 'nfc'}
                  </span>
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-light-on-surface">
                      {nfc.status === 'unsupported'
                        ? 'ميزة القراءة اللاتلامسية (Web NFC) غير متاحة على هذا الجهاز'
                        : 'تعذّرت قراءة البطاقة عبر NFC'}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {nfc.errorMessage}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-xs shrink-0">
                  {nfc.capability.supported && (
                    <button
                      type="button"
                      onClick={() => void handleTapToRead(false)}
                      className="px-3 py-1.5 min-h-[38px] rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container whitespace-nowrap shrink-0"
                    >
                      إعادة المحاولة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      nfc.clearResult();
                      setNfcPanelExpanded(false);
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap shrink-0"
                  >
                    إخفاء
                  </button>
                </div>
              </div>
            )}

            {nfc.lastRead && (
              <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-xs">
                    <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
                      contactless
                    </span>
                    <strong className="font-title text-title-md text-light-on-surface">
                      بيانات الطالب المقروءة مباشرة من البطاقة الفيزيائية (NFC)
                    </strong>
                  </div>
                  <div className="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
                    <span className="font-mono tabular-nums" dir="ltr">
                      UID: {nfc.lastRead.serialNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{nfc.lastRead.readAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>{nfc.lastRead.recordSummary}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md py-gutter-sm border-y border-light-outline-variant">
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      اسم الطالب / حامل البطاقة
                    </span>
                    <span className="font-title text-title-md text-light-on-surface">
                      {nfc.lastRead.embedded.holderName ||
                        nfcMatchedBundle?.card.holderName ||
                        'غير مضمّن في سجل NDEF'}
                    </span>
                  </div>
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      الرقم الجامعي / الوظيفي
                    </span>
                    <span className="font-mono text-mono-md text-light-primary tabular-nums">
                      {nfc.lastRead.embedded.holderId ||
                        nfcMatchedBundle?.card.holderId ||
                        nfc.lastRead.lookupToken ||
                        '—'}
                    </span>
                  </div>
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      القسم والبرنامج العلمي
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      {[
                        nfc.lastRead.embedded.department || nfcMatchedBundle?.card.department,
                        nfc.lastRead.embedded.programOrRank ||
                          nfcMatchedBundle?.card.programOrRank,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      حالة البطاقة والصلاحية
                    </span>
                    <span
                      className={`font-label text-label-md tabular-nums ${
                        nfcMatchedBundle
                          ? nfcMatchedBundle.card.status === 'active'
                            ? nfcMatchedBundle.financialHoldActive
                              ? 'text-warning'
                              : 'text-success'
                            : 'text-light-error'
                          : 'text-light-on-surface'
                      }`}
                    >
                      {nfcMatchedBundle
                        ? `${nfcMatchedBundle.academicStatus} (حتى ${nfcMatchedBundle.card.validUntil})`
                        : nfc.lastRead.embedded.academicStatus ||
                          nfc.lastRead.embedded.validUntil ||
                          'مقروءة من الشريحة الفيزيائية'}
                    </span>
                  </div>
                </div>

                {nfcMatchedBundle && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm text-light-on-surface-variant">
                    <span>
                      المطابقة الحية: {nfcMatchedBundle.gpaOrRank} ·{' '}
                      {nfcMatchedBundle.enrollmentSummary} · {nfcMatchedBundle.financialSummary}
                    </span>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      {isManagerView && (
                        <button
                          type="button"
                          onClick={() => setSelectedHolderId(nfcMatchedBundle.card.holderId)}
                          className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                        >
                          عرض البطاقة بالمنصة ↑
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleTapToRead(false)}
                        className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                      >
                        قراءة بطاقة أخرى
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          nfc.clearResult();
                          setNfcPanelExpanded(false);
                        }}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
                      >
                        مسح القراءة
                      </button>
                    </div>
                  </div>
                )}

                {!nfcMatchedBundle && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm text-light-on-surface-variant">
                    <span>
                      {nfc.lastRead.rawTextPreview
                        ? `البيانات الأولية المقروءة من الشريحة: ${nfc.lastRead.rawTextPreview}`
                        : 'لم تُطابق الشريحة سجلاً مسجلاً حالياً؛ تم عرض البيانات المستخلصة من البطاقة الفيزيائية.'}
                    </span>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleTapToRead(false)}
                        className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                      >
                        قراءة بطاقة أخرى
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          nfc.clearResult();
                          setNfcPanelExpanded(false);
                        }}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
                      >
                        مسح القراءة
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {verificationResult && (
          <div
            className={`pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs ${
              verificationResult.valid ? 'text-light-on-surface' : 'text-light-error'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <strong className="font-title text-title-md text-light-on-surface">
                {verificationResult.title}
              </strong>
              <span
                className={`inline-flex items-center gap-1 font-label text-label-md whitespace-nowrap ${
                  verificationResult.valid ? 'text-success' : 'text-light-error'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {verificationResult.valid ? 'check_circle' : 'cancel'}
                </span>
                <span>{verificationResult.statusLabel}</span>
              </span>
            </div>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {verificationResult.subtitle}
            </span>
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface">
                {verificationResult.detail}
              </p>
              {isManagerView &&
                verificationResult.holderId &&
                smartCards.some((c) => c.holderId === verificationResult.holderId) && (
                  <button
                    type="button"
                    onClick={() => setSelectedHolderId(verificationResult.holderId!)}
                    className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                  >
                    عرض البطاقة بالمنصة ↑
                  </button>
                )}
            </div>
          </div>
        )}
      </section>

      {/* Manager Directory & Issuance Console */}
      {isManagerView && (
        <section
          aria-label="دليل البطاقات الذكية وإصدارها"
          className="flex flex-col gap-gutter-md"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            {/* Compact 4-Column Metric Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
              <div>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  إجمالي البطاقات المربوطة
                </span>
                <span className="font-mono text-headline-lg text-light-primary tabular-nums">
                  {smartCardBundles.length}
                </span>
              </div>
              <div>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  البطاقات السارية
                </span>
                <span className="font-mono text-headline-lg text-success tabular-nums">
                  {smartCardBundles.filter((b) => b.card.status === 'active').length}
                </span>
              </div>
              <div>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  بطاقات مقيدة مالياً
                </span>
                <span className="font-mono text-headline-lg text-warning tabular-nums">
                  {smartCardBundles.filter((b) => b.financialHoldActive).length}
                </span>
              </div>
              <div>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  بطاقات معلّقة / منتهية
                </span>
                <span className="font-mono text-headline-lg text-light-error tabular-nums">
                  {smartCardBundles.filter((b) => b.card.status !== 'active').length}
                </span>
              </div>
            </div>

            {/* Filter Controls + Issuance */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <div
                  role="tablist"
                  aria-label="تصنيف دليل البطاقات"
                  className="inline-flex items-center gap-1 p-1 bg-light-surface-container rounded-lg"
                >
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'student', label: 'الطلبة' },
                    { id: 'faculty', label: 'هيئة التدريس' },
                    { id: 'flagged', label: 'مقيدة / موقوفة' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={directoryFilter === tab.id}
                      onClick={() =>
                        setDirectoryFilter(tab.id as 'all' | 'student' | 'faculty' | 'flagged')
                      }
                      className={`px-3 py-1.5 text-label-md rounded-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                        directoryFilter === tab.id
                          ? 'bg-light-surface-container-lowest text-light-primary'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <input
                  type="search"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الرقم أو الرمز..."
                  aria-label="بحث في دليل البطاقات الذكية"
                  className="w-full sm:w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
              </div>

              {canIssueCards && unissuedHolders.length > 0 && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-xs w-full lg:w-auto">
                  <div className="flex flex-col gap-gutter-xs w-full sm:min-w-[240px]">
                    <label
                      htmlFor="issue-holder-select"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      سجلات بدون بطاقة ذكية ({unissuedHolders.length})
                    </label>
                    <SearchableSelect
                      id="issue-holder-select"
                      value={issueTargetId || unissuedHolders[0].id}
                      onChange={(e) => setIssueTargetId(e.target.value)}
                      searchPlaceholder="اختر طالباً أو عضو تدريس..."
                      className="w-full"
                    >
                      {unissuedHolders.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.label}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = issueTargetId || unissuedHolders[0]?.id;
                      if (!target) return;
                      const created = issueSmartCardForHolder(target);
                      if (created) {
                        setSelectedHolderId(created.holderId);
                        setIssueTargetId('');
                      }
                    }}
                    className="inline-flex items-center justify-center gap-gutter-xs px-4 py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add_card
                    </span>
                    <span>إصدار وربط بطاقة</span>
                  </button>
                </div>
              )}
            </div>

            {/* Directory Table */}
            <div className="w-full overflow-x-auto border-t border-light-outline-variant">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      حامل البطاقة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الفئة والقسم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الأهلية المالية والأكاديمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الصلاحية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      معاينة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredDirectoryBundles.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        لا توجد بطاقات مطابقة لمعايير التصفية الحالية.
                      </td>
                    </tr>
                  ) : (
                    filteredDirectoryBundles.map((bundle) => {
                      const isCurrent = bundle.card.holderId === activeBundle?.card.holderId;
                      return (
                        <tr
                          key={bundle.card.holderId}
                          className={
                            isCurrent
                              ? 'bg-light-surface-container-low'
                              : 'hover:bg-light-surface-container-low transition-colors duration-state-change'
                          }
                        >
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-primary tabular-nums whitespace-nowrap">
                            {bundle.card.holderId}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                            {bundle.card.holderName}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {bundle.card.cardType === 'faculty' ? 'هيئة تدريس' : 'طالب'} · {bundle.card.department}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-label text-label-md">
                            <span
                              className={
                                bundle.card.status !== 'active'
                                  ? 'text-light-error'
                                  : bundle.financialHoldActive
                                    ? 'text-warning'
                                    : 'text-success'
                              }
                            >
                              {bundle.card.status !== 'active'
                                ? 'موقوفة'
                                : bundle.financialHoldActive
                                  ? 'قيد مالي'
                                  : 'سارية وكاملة'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                            {bundle.card.validUntil}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <button
                              type="button"
                              onClick={() => setSelectedHolderId(bundle.card.holderId)}
                              className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                            >
                              {isCurrent ? 'قيد العرض' : 'عرض البطاقة'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </PortalLayout>
  );
}
