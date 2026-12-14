import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { AcademyLogo } from '../components/PortalLayout';
import { Modal } from '../components/Modal';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';

type RoleGroup = 'all' | 'academic' | 'admin';

const ROLE_TARGETS: Array<{
  label: string;
  target: ScreenId;
  role: PortalRole;
  defaultId: string;
  icon: string;
  group: Exclude<RoleGroup, 'all'>;
  hint: string;
}> = [
  {
    label: 'بوابة الطالب',
    target: ScreenId.StudentDashboard,
    role: PortalRole.Student,
    defaultId: 'LA-2025-1042',
    icon: 'school',
    group: 'academic',
    hint: 'التسجيل، السجل الأكاديمي، الرسوم، والرسالة',
  },
  {
    label: 'أستاذ المقرر',
    target: ScreenId.ProfessorDashboard,
    role: PortalRole.Professor,
    defaultId: 'FAC-1084',
    icon: 'cast_for_education',
    group: 'academic',
    hint: 'الإرشاد الأكاديمي ورصد درجات المقررات',
  },
  {
    label: 'المشرف العلمي',
    target: ScreenId.SupervisorPortal,
    role: PortalRole.Supervisor,
    defaultId: 'SUP-1084',
    icon: 'supervisor_account',
    group: 'academic',
    hint: 'متابعة الرسائل العلمية وتوصية المناقشة',
  },
  {
    label: 'منسق البرنامج',
    target: ScreenId.ProgramCoordinatorPortal,
    role: PortalRole.Coordinator,
    defaultId: 'COORD-MSC-01',
    icon: 'tune',
    group: 'academic',
    hint: 'توصيف المقررات ومعادلات البرنامج',
  },
  {
    label: 'رئيس القسم العلمي',
    target: ScreenId.DepartmentSchoolDashboard,
    role: PortalRole.Department,
    defaultId: 'DEPT-SE-01',
    icon: 'domain',
    group: 'academic',
    hint: 'اعتماد القيد وكشوف الدرجات بالقسم',
  },
  {
    label: 'مجلس المدرسة العلمية',
    target: ScreenId.SchoolDashboard,
    role: PortalRole.School,
    defaultId: 'SCH-ENG-01',
    icon: 'account_balance',
    group: 'academic',
    hint: 'تصديق الخطط الدراسية ولجان المناقشة',
  },
  {
    label: 'المسجل العام',
    target: ScreenId.RegistrarAlumniPortal,
    role: PortalRole.Registrar,
    defaultId: 'REG-ADMIN-02',
    icon: 'verified',
    group: 'admin',
    hint: 'القيد الجامعي، التقويم، وشهادات التخرج',
  },
  {
    label: 'الدراسة والامتحانات',
    target: ScreenId.StudyExamsOffice,
    role: PortalRole.StudyExams,
    defaultId: 'EXM-OFF-01',
    icon: 'fact_check',
    group: 'admin',
    hint: 'المراجعة النهائية وقفل محاضر الدرجات',
  },
  {
    label: 'موظف المالية',
    target: ScreenId.FinanceOfficePortal,
    role: PortalRole.Finance,
    defaultId: 'FIN-OFF-01',
    icon: 'account_balance_wallet',
    group: 'admin',
    hint: 'الفواتير، الإيصالات، وتأكيد الذمة المالية',
  },
  {
    label: 'شؤون هيئة التدريس',
    target: ScreenId.FacultyAffairsPortal,
    role: PortalRole.FacultyAffairs,
    defaultId: 'FAC-AFF-01',
    icon: 'badge',
    group: 'admin',
    hint: 'ملفات الأعضاء والترقيات والأعباء',
  },
  {
    label: 'مكتب الجودة وتقييم الأداء',
    target: ScreenId.QualityAssuranceOffice,
    role: PortalRole.QualityAssurance,
    defaultId: 'QA-EVAL-01',
    icon: 'verified_user',
    group: 'admin',
    hint: 'ضمان الجودة، تقييم الأداء، والاعتماد البرامجي',
  },
  {
    label: 'القيادة العليا',
    target: ScreenId.VicePresidentAcademic,
    role: PortalRole.Leadership,
    defaultId: 'VP-ACAD-RES',
    icon: 'monitoring',
    group: 'admin',
    hint: 'الشؤون العلمية والبحث ومؤشرات الأداء',
  },
  {
    label: 'النظم والدعم',
    target: ScreenId.UsersPermissionsAudit,
    role: PortalRole.Admin,
    defaultId: 'SYS-ADM-01',
    icon: 'admin_panel_settings',
    group: 'admin',
    hint: 'المستخدمون، مصفوفة RBAC، والمحرك 501',
  },
];

export function UnifiedLogin() {
  const {
    navigate,
    showToast,
    darkMode,
    toggleDarkMode,
    canAccessRole,
    firebaseUser,
    userProfile,
    authLoading,
    enterDemoPortal,
    signInWithGoogle,
    signOutUser,
    verifySmartCardToken,
  } = usePortal();

  const [selectedTarget, setSelectedTarget] = useState<ScreenId>(ScreenId.StudentDashboard);
  const [roleGroup, setRoleGroup] = useState<RoleGroup>('all');
  const [supportInfoOpen, setSupportInfoOpen] = useState(false);
  const [qrVerifyOpen, setQrVerifyOpen] = useState(false);
  const [qrInput, setQrInput] = useState('QR-2026-991');
  const [qrQueried, setQrQueried] = useState('QR-2026-991');

  const selectedRoleItem =
    ROLE_TARGETS.find((r) => r.target === selectedTarget) || ROLE_TARGETS[0];

  const visibleRoleTargets = useMemo(() => {
    if (roleGroup === 'all') return ROLE_TARGETS;
    return ROLE_TARGETS.filter((r) => r.group === roleGroup);
  }, [roleGroup]);

  const qrResult = useMemo(
    () => verifySmartCardToken(qrQueried),
    [qrQueried, verifySmartCardToken],
  );

  const handleRoleSelect = (target: ScreenId) => {
    setSelectedTarget(target);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(selectedRoleItem.defaultId);
      showToast(`تم نسخ المعرّف المرجعي (${selectedRoleItem.defaultId}).`);
    } catch {
      showToast(`المعرّف المرجعي للبوابة: ${selectedRoleItem.defaultId}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (firebaseUser && canAccessRole(selectedRoleItem.role)) {
      navigate(selectedTarget, selectedRoleItem.role);
      return;
    }
    enterDemoPortal(selectedTarget, selectedRoleItem.role);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-3 sm:p-gutter-lg bg-light-surface text-light-on-surface">
      <div className="flex justify-end max-w-lg w-full mx-auto mb-2 sm:mb-0">
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {darkMode ? 'light_mode' : 'dark_mode'}
          </span>
          <span className="font-label text-label-sm">
            {darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
          </span>
        </button>
      </div>

      <main className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-xl flex flex-col gap-gutter-md sm:gap-gutter-lg">
          {/* Academy Identity */}
          <header className="flex flex-col items-center text-center gap-gutter-sm">
            <AcademyLogo sizeClass="w-20 h-20" />
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-light-primary text-balance">
                البوابة الإلكترونية الموحدة
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                منظومة التسجيل والدراسة والامتحانات والخريجين — اللائحة 501
              </p>
            </div>
          </header>

          {/* Role Filter & Selector */}
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                اختر البوابة المستهدفة ({ROLE_TARGETS.length} أدوار)
              </span>
              <div
                role="group"
                aria-label="تصنيف البوابات"
                className="inline-flex items-center gap-0.5 p-0.5 rounded bg-light-surface-container-low border border-light-outline-variant"
              >
                {[
                  { id: 'all' as const, label: 'الكل' },
                  { id: 'academic' as const, label: 'أكاديمي' },
                  { id: 'admin' as const, label: 'إداري وقيادي' },
                ].map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    aria-pressed={roleGroup === grp.id}
                    onClick={() => setRoleGroup(grp.id)}
                    className={`px-2 py-1 rounded font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                      roleGroup === grp.id
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-xs bg-light-surface-container-low p-gutter-xs rounded-md">
              {visibleRoleTargets.map((role, idx) => {
                const active = selectedTarget === role.target;
                const spanOddLast =
                  idx === visibleRoleTargets.length - 1 && visibleRoleTargets.length % 2 === 1
                    ? 'col-span-2 '
                    : '';
                return (
                  <button
                    key={role.target}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleRoleSelect(role.target)}
                    className={
                      spanOddLast +
                      'min-h-[44px] inline-flex items-center justify-start gap-1.5 text-right ' +
                      (active
                        ? 'px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary font-label text-label-sm sm:text-label-md border border-light-primary/60 transition-colors duration-state-change'
                        : 'px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-lowest/60 hover:text-light-on-surface font-label text-label-sm sm:text-label-md transition-colors duration-state-change')
                    }
                  >
                    <span className="material-symbols-outlined text-[17px] shrink-0" aria-hidden="true">
                      {role.icon}
                    </span>
                    <span className="truncate">{role.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <div className="p-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-start gap-gutter-xs min-w-0">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-primary mt-0.5 shrink-0"
                    aria-hidden="true"
                  >
                    {selectedRoleItem.icon}
                  </span>
                  <div className="min-w-0">
                    <span className="font-label text-label-md text-light-on-surface block">
                      {selectedRoleItem.label}
                    </span>
                    <span className="font-body text-body-xs text-light-on-surface-variant block">
                      {selectedRoleItem.hint}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="نسخ المعرّف المرجعي"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-xs text-light-primary hover:bg-light-surface-container transition-colors duration-state-change tabular-nums shrink-0"
                >
                  <span>{selectedRoleItem.defaultId}</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    content_copy
                  </span>
                </button>
              </div>
              <div className="pt-gutter-xs border-t border-light-outline-variant/60 flex items-center justify-between gap-gutter-xs text-body-xs text-light-on-surface-variant">
                <span>
                  {firebaseUser
                    ? `جلسة سحابية موثقة (${userProfile?.active === false ? 'حساب موقوف' : firebaseUser.email}) · المعاينة التجريبية متاحة لكافة الأدوار`
                    : 'دخول تجريبي فوري لكافة البوابات أو مصادقة سحابية عبر Google'}
                </span>
                <button
                  type="button"
                  onClick={() => setSupportInfoOpen(true)}
                  className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
                >
                  مساعدة الصلاحيات؟
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  login
                </span>
                <span className="font-label text-label-lg">
                  {firebaseUser && canAccessRole(selectedRoleItem.role)
                    ? `دخول مباشر — ${selectedRoleItem.label}`
                    : `دخول تجريبي — ${selectedRoleItem.label}`}
                </span>
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle(selectedTarget, selectedRoleItem.role)}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified_user
                </span>
                <span className="font-label text-label-md">
                  {authLoading
                    ? 'جاري المصادقة...'
                    : firebaseUser
                      ? `متابعة الحساب السحابي (${firebaseUser.email})`
                      : 'تسجيل الدخول السحابي بحساب Google الموثق'}
                </span>
              </button>

              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary hover:underline pt-1"
                >
                  تبديل حساب Google الحالي
                </button>
              )}
            </div>
          </form>

          {/* Public QR Verification Modal Trigger */}
          <footer className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              التحقق من صحة الشهادات والبطاقات
            </span>
            <button
              type="button"
              onClick={() => setQrVerifyOpen(true)}
              className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-light-primary hover:underline"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>التحقق برمز QR</span>
            </button>
          </footer>
        </div>
      </main>

      <footer className="pt-gutter-lg text-center text-light-on-surface-variant">
        <span className="font-body text-body-sm">
          الأكاديمية الليبية للدراسات العليا — جنزور، ليبيا • جميع الحقوق محفوظة 2026
        </span>
      </footer>

      <Modal
        open={supportInfoOpen}
        onClose={() => setSupportInfoOpen(false)}
        title="الدعم الفني واستعادة الوصول الموحد"
        subtitle="تعتمد المنظومة على المصادقة الموثقة عبر Google Workspace"
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-light-on-surface">
            لأسباب أمنية، لا تخزن البوابة كلمات مرور محلية. لاستعادة حسابك البريدي أو طلب ترقية
            صلاحيات الدور الأكاديمي، يرجى التواصل مع مكتب النظم والأمن السيبراني بالأكاديمية الليبية
            أو استخدام خيارات استرداد حساب Google.
          </p>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setSupportInfoOpen(false)}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              فهمت
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={qrVerifyOpen}
        onClose={() => setQrVerifyOpen(false)}
        title="التحقق الفوري من الشهادات والبطاقات الذكية (QR)"
        subtitle="بوابة التحقق العلني بدون الدخول للوحة المسجل العام"
      >
        <div className="flex flex-col gap-gutter-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQrQueried(qrInput.trim());
            }}
            className="flex flex-col sm:flex-row gap-gutter-xs"
          >
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="مثال: QR-2026-991 أو LA-STU-1042-V3"
              aria-label="رمز التحقق الرقمي QR"
              className="flex-1 rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
            />
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
            >
              تحقق الآن
            </button>
          </form>

          <div
            className={`p-gutter-md rounded border flex flex-col gap-gutter-xs ${
              qrResult.valid
                ? 'bg-success-container/25 border-success/40'
                : 'bg-error-container/20 border-error/40'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
              <strong className="font-title text-title-md text-light-on-surface">
                {qrResult.title}
              </strong>
              <Badge variant={qrResult.valid ? 'success' : 'error'}>
                {qrResult.statusLabel}
              </Badge>
            </div>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {qrResult.subtitle}
            </span>
            <p className="font-body text-body-sm text-light-on-surface">
              {qrResult.detail}
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
