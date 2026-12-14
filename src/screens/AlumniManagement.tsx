import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { PortalRole, ScreenId } from '../types/portal';
import { evaluateGraduateDocumentEligibility } from '../utils/graduationEligibility';

interface AlumniRecord {
  id: string;
  name: string;
  degree: 'ماجستير' | 'دكتوراه' | 'دبلوم';
  program: string;
  gradYear: string;
  gpa: string;
  verifyCode: string;
  employment: string;
}

const ALUMNI_DIRECTORY: AlumniRecord[] = [
  {
    id: 'LA-2024-0615',
    name: 'مريم سالم الفيتوري',
    degree: 'ماجستير',
    program: 'هندسة البرمجيات — مدرسة العلوم التطبيقية',
    gradYear: '2026',
    gpa: '3.84',
    verifyCode: 'VER-LA-2026-88412',
    employment: 'مهندسة نظم — قطاع الاتصالات',
  },
  {
    id: 'LA-2021-0194',
    name: 'د. طارق علي بن عامر',
    degree: 'دكتوراه',
    program: 'إدارة الأعمال — مدرسة العلوم الإدارية',
    gradYear: '2026',
    gpa: '3.91',
    verifyCode: 'VER-LA-2026-77305',
    employment: 'مستشار حوكمة مؤسسية',
  },
  {
    id: 'LA-2023-0788',
    name: 'سعاد مفتاح الورفلي',
    degree: 'دبلوم',
    program: 'القانون الجنائي — مدرسة القانون',
    gradYear: '2025',
    gpa: '3.58',
    verifyCode: 'VER-LA-2025-64210',
    employment: 'باحثة قانونية',
  },
];

export function AlumniManagement() {
  const {
    alumniCandidates,
    issueAlumniCertificate,
    navigate,
    showToast,
    departmentStudentFiles,
    financeAccounts,
    studentLifecycleCards,
    deptGradeSheets,
    academicEngineConfig,
    invoices,
    tuitionPaid,
    libraryDeposited,
    transcript,
    openStudentFilePage,
  } = usePortal();
  const [activeTab, setActiveTab] = useState<'directory' | 'clearance' | 'verify'>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [degreeFilter, setDegreeFilter] = useState('all');

  const mergedStudentFiles = [
    ...departmentStudentFiles,
    ...INITIAL_GRADUATE_STUDENT_FILES.filter(
      (g) => !departmentStudentFiles.some((d) => d.studentId === g.studentId),
    ),
  ];

  const getEligibility = (studentId: string) =>
    evaluateGraduateDocumentEligibility({
      studentId,
      studentFile: mergedStudentFiles.find((f) => f.studentId === studentId),
      alumniRecord: alumniCandidates.find((a) => a.studentId === studentId),
      financeAccount: financeAccounts.find((a) => a.studentId === studentId),
      lifecycleCard: studentLifecycleCards.find((c) => c.studentId === studentId),
      deptGradeSheets,
      engineConfig: academicEngineConfig,
      isPrimaryStudent: studentId === 'LA-2025-1042',
      primaryInvoices: invoices,
      primaryTuitionPaid: tuitionPaid,
      primaryLibraryDeposited: libraryDeposited,
      primaryTranscript: transcript,
    });

  const fatimaElig = getEligibility('LA-2025-1108');
  const ahmedElig = getEligibility('LA-2025-1042');
  const hudaCandidate = alumniCandidates.find((c) => c.studentId === 'LA-2024-0612');
  const hudaElig = getEligibility('LA-2024-0612');
  const ahmedCandidate = alumniCandidates.find((c) => c.studentId === 'LA-2025-1042');
  const [verifyInput, setVerifyInput] = useState('VER-LA-2026-88412');
  const [verifyResult, setVerifyResult] = useState<{
    found: boolean;
    message: string;
    detail: string;
  } | null>({
    found: true,
    message: 'الشهادة صحيحة ومعتمدة رسمياً',
    detail: 'مريم سالم الفيتوري (LA-2024-0615) — ماجستير هندسة البرمجيات — المعدل التراكمي 3.84',
  });

  const filteredAlumni = ALUMNI_DIRECTORY.filter((row) => {
    const matchesSearch =
      searchQuery.trim() === '' ||
      row.name.includes(searchQuery.trim()) ||
      row.id.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchesDegree = degreeFilter === 'all' || row.degree === degreeFilter;
    return matchesSearch && matchesDegree;
  });

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const q = verifyInput.trim().toUpperCase();
    const matched = ALUMNI_DIRECTORY.find(
      (a) => a.verifyCode.toUpperCase() === q || a.id.toUpperCase() === q,
    );
    const issuedCandidate = alumniCandidates.find(
      (c) =>
        c.certificateIssued &&
        ((c.qrCode && c.qrCode.toUpperCase() === q) || c.studentId.toUpperCase() === q),
    );
    if (matched) {
      setVerifyResult({
        found: true,
        message: 'الشهادة صحيحة ومعتمدة رسمياً',
        detail: `${matched.name} (${matched.id}) — ${matched.degree} ${matched.program} — المعدل ${matched.gpa}`,
      });
    } else if (issuedCandidate) {
      setVerifyResult({
        found: true,
        message: 'الشهادة صحيحة ومعتمدة رسمياً',
        detail: `${issuedCandidate.name} (${issuedCandidate.studentId}) — ${issuedCandidate.program} — المعدل ${issuedCandidate.gpa}`,
      });
    } else if (q.startsWith('QR-2026')) {
      setVerifyResult({
        found: true,
        message: 'الشهادة صحيحة ومعتمدة رسمياً',
        detail: 'وثيقة خريج صادرة عن مكتب المسجل العام وفق اللائحة 501',
      });
    } else {
      setVerifyResult({
        found: false,
        message: 'لم يتم العثور على وثيقة مطابقة للرمز المدخل',
        detail: 'تأكد من كتابة رمز التحقق الصحيح مثل VER-LA-2026-88412 أو الرقم الجامعي.',
      });
    }
  };

  return (
    <PortalLayout
      role={PortalRole.Registrar}
      title="إدارة الخريجين والتحقق الإلكتروني من الشهادات"
      subtitle="سجل الخريجين المعتمدين، استكمال إجراءات التخرج وبراءة الذمة، والتحقق الرقمي من الوثائق"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي الخريجين الموثقين
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              workspace_premium
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {(1480 + alumniCandidates.filter((c) => c.certificateIssued).length).toLocaleString()}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">خريجاً عبر الدرجات العلمية</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">طلبات براءة الذمة</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              fact_check
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {alumniCandidates.filter((c) => !c.certificateIssued).length + 1}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">قيد الاستكمال والإصدار</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">وثائق وإفادات صادرة</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              qr_code_2
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {316 + alumniCandidates.filter((c) => c.certificateIssued).length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">موقعة إلكترونياً برمز تحقق</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">مؤشر التوظيف والتواصل</h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              work
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">86%</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">خريجون محدثو البيانات</p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام إدارة الخريجين"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'directory'}
            onClick={() => setActiveTab('directory')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'directory'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            سجل الخريجين المعتمدين
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'clearance'}
            onClick={() => setActiveTab('clearance')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'clearance'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            إجراءات التخرج وبراءة الذمة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'verify'}
            onClick={() => setActiveTab('verify')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'verify'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            التحقق من الشهادات والروابط
          </button>
        </div>

        {/* Panel 1: Directory */}
        {activeTab === 'directory' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو الرقم الجامعي..."
                  aria-label="بحث في سجل الخريجين"
                  className="w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
                <SearchableSelect
                  aria-label="تصفية حسب الدرجة"
                  value={degreeFilter}
                  onChange={(e) => setDegreeFilter(e.target.value)}
                  searchPlaceholder="ابحث بالدرجة العلمية..."
                  className="min-w-[190px]"
                >
                  <option value="all">جميع الدرجات العلمية</option>
                  <option value="ماجستير">ماجستير</option>
                  <option value="دكتوراه">دكتوراه</option>
                  <option value="دبلوم">دبلوم عالٍ</option>
                </SearchableSelect>
              </div>
              <button
                type="button"
                onClick={() => navigate(ScreenId.TranscriptProgressAlumni)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  description
                </span>
                <span className="font-label text-label-lg">إصدار كشف وإفادة</span>
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم الجامعي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الخريج
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدرجة والبرنامج
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المعدل
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رمز التوثيق
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المسار المهني
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAlumni.map((row) => (
                    <tr key={row.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {row.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {row.name}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-label text-label-md text-light-primary">
                            {row.degree} ({row.gradYear})
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {row.program}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {row.gpa}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-success tabular-nums">
                        {row.verifyCode}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {row.employment}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Clearance */}
        {activeTab === 'clearance' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            {hudaCandidate && (
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      {hudaCandidate.name}
                    </h3>
                    <Badge variant={hudaCandidate.certificateIssued ? 'success' : 'warning'}>
                      {hudaCandidate.certificateIssued
                        ? `شهادة صادرة · ${hudaCandidate.qrCode}`
                        : `مستوفٍ (${hudaElig.passedCount}/5) — جاهز للإصدار`}
                    </Badge>
                  </div>
                  <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    {hudaCandidate.studentId} • {hudaCandidate.program}
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    المعدل التراكمي: {hudaCandidate.gpa} • {hudaElig.blockingSummaryAr}
                  </p>
                </div>
                {hudaElig.eligible && !hudaCandidate.certificateIssued ? (
                  <button
                    type="button"
                    onClick={() => issueAlumniCertificate(hudaCandidate.studentId)}
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                  >
                    اعتماد التخرج وإصدار الإفادة (QR)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openStudentFilePage(hudaCandidate.studentId, ScreenId.AlumniManagement, 'certificate')
                    }
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
                  >
                    عرض وطباعة الإفادة وكشف الخريج
                  </button>
                )}
              </article>
            )}

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    فاطمة علي الزروق
                  </h3>
                  <Badge variant={fatimaElig.eligible ? 'success' : 'warning'}>
                    {fatimaElig.eligible
                      ? 'مستوفية (5/5) — جاهزة للإصدار'
                      : `مقفلة (${fatimaElig.passedCount}/5 شروط)`}
                  </Badge>
                </div>
                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  LA-2025-1108 • ماجستير هندسة البرمجيات
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {fatimaElig.eligible
                    ? 'استوفت كافة متطلبات التخرج والنتائج والسداد وبراءة الذمة.'
                    : fatimaElig.blockingReasonsAr.slice(0, 2).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                disabled={!fatimaElig.eligible}
                onClick={() => {
                  if (!fatimaElig.eligible) {
                    showToast(fatimaElig.blockingSummaryAr);
                    return;
                  }
                  issueAlumniCertificate('LA-2025-1108');
                }}
                className={`px-gutter-md py-gutter-sm rounded font-label text-label-lg ${
                  fatimaElig.eligible
                    ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    : 'border border-light-outline-variant text-light-on-surface-variant cursor-not-allowed opacity-70'
                }`}
              >
                {fatimaElig.eligible
                  ? 'اعتماد التخرج وإصدار الإفادة'
                  : 'محظور حتى التخرج وسداد كامل الرسوم'}
              </button>
            </article>

            {ahmedCandidate && (
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      {ahmedCandidate.name}
                    </h3>
                    <Badge
                      variant={
                        ahmedCandidate.certificateIssued
                          ? 'success'
                          : ahmedElig.eligible
                            ? 'success'
                            : 'warning'
                      }
                    >
                      {ahmedCandidate.certificateIssued
                        ? `شهادة صادرة · ${ahmedCandidate.qrCode}`
                        : `قيد الاستكمال (${ahmedElig.passedCount}/5 شروط)`}
                    </Badge>
                  </div>
                  <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    {ahmedCandidate.studentId} • {ahmedCandidate.program}
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    المعدل التراكمي: {ahmedCandidate.gpa} •{' '}
                    {ahmedElig.eligible
                      ? 'مستوفٍ لجميع شروط التخرج والطباعة'
                      : ahmedElig.blockingReasonsAr[0] || ahmedCandidate.clearanceLabel}
                  </p>
                </div>
                {ahmedElig.eligible && !ahmedCandidate.certificateIssued && (
                  <button
                    type="button"
                    onClick={() => issueAlumniCertificate(ahmedCandidate.studentId)}
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                  >
                    إصدار شهادة التخرج برمز QR
                  </button>
                )}
              </article>
            )}

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    عبد الله سالم البرعصي
                  </h3>
                  <Badge variant="warning">ناقص مستند إيداع</Badge>
                </div>
                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  LA-2022-0309 • دكتوراه العلوم الإدارية
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  الشؤون المالية: خالص • بانتظار إيداع النسخة الورقية المجمدة بالمكتبة المركزية
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  showToast('تم إرسال إشعار فوري للخريج عبد الله البرعصي لاستكمال مستند الإيداع.')
                }
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
              >
                إرسال إشعار للخريج
              </button>
            </article>
          </div>
        )}

        {/* Panel 3: Verify */}
        {activeTab === 'verify' && (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl max-w-3xl flex flex-col gap-gutter-md">
            <h3 className="font-headline text-title-lg text-light-on-surface">
              التحقق الفوري من الشهادات والإفادات الرسمية
            </h3>
            <form onSubmit={handleVerify} className="flex flex-wrap items-center gap-gutter-sm">
              <input
                type="text"
                value={verifyInput}
                onChange={(e) => setVerifyInput(e.target.value)}
                placeholder="أدخل رمز التحقق (مثال: VER-LA-2026-88412)"
                aria-label="رمز التحقق الإلكتروني"
                className="flex-1 min-w-[240px] rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
              />
              <button
                type="submit"
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
              >
                تحقق الآن
              </button>
            </form>

            {verifyResult && (
              <div
                className={`p-gutter-md rounded border flex items-start gap-gutter-sm ${
                  verifyResult.found
                    ? 'bg-success-container text-on-success-container border-success/40'
                    : 'bg-light-error-container text-light-on-error-container border-light-error/40'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {verifyResult.found ? 'verified' : 'error'}
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-headline text-title-md">{verifyResult.message}</span>
                  <span className="font-body text-body-sm">{verifyResult.detail}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
