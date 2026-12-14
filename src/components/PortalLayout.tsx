import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ACADEMY_LOGO_URL } from '../data/initialData';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import { Modal } from './Modal';
import { normalizeArabicSearch, SearchableSelect } from './SearchableSelect';

interface NavItem {
  label: string;
  icon: string;
  screen: ScreenId;
}

interface RoleProfile {
  initials: string;
  name: string;
  code: string;
  roleLabel: string;
  navItems: NavItem[];
}

const ROLE_PROFILES: Record<PortalRole, RoleProfile> = {
  [PortalRole.Student]: {
    initials: 'أس',
    name: 'أحمد محمد السنوسي',
    code: 'LA-2025-1042',
    roleLabel: 'بوابة الطالب',
    navItems: [
      { label: 'لوحة التحكم والخدمات', icon: 'dashboard', screen: ScreenId.StudentDashboard },
      { label: 'تفاصيل المقرر والمحتوى', icon: 'menu_book', screen: ScreenId.CourseDetails },
      { label: 'التسجيل وتنزيل المواد', icon: 'app_registration', screen: ScreenId.CourseRegistration },
      { label: 'تجديد القيد والسداد', icon: 'receipt_long', screen: ScreenId.EnrollmentRenewalPayment },
      { label: 'الامتحانات والسجل الأكاديمي', icon: 'grading', screen: ScreenId.ExamsAndGrades },
      { label: 'الإجراءات والتنبيهات 501', icon: 'rule', screen: ScreenId.AcademicActionsNotifications },
      { label: 'المالية والرسوم والقيود', icon: 'payments', screen: ScreenId.FinanceTuitionFees },
      { label: 'الرسالة العلمية والتخرج', icon: 'workspace_premium', screen: ScreenId.ThesisAndGraduation },
      { label: 'ملف الطالب الشامل', icon: 'folder_shared', screen: ScreenId.TranscriptProgressAlumni },
      { label: 'البطاقة الذكية (QR)', icon: 'badge', screen: ScreenId.SmartIdCards },
    ],
  },
  [PortalRole.Professor]: {
    initials: 'خم',
    name: 'د. خالد محمد المنصوري',
    code: 'FAC-1084',
    roleLabel: 'بوابة أستاذ المقرر والمرشد',
    navItems: [
      { label: 'بوابة الأستاذ ورصد الدرجات', icon: 'dashboard', screen: ScreenId.ProfessorDashboard },
      { label: 'رصد الحضور والغياب بالمجموعات', icon: 'how_to_reg', screen: ScreenId.AttendanceTracking },
      { label: 'التكليفات والأعباء واللجان', icon: 'assignment', screen: ScreenId.FacultyAssignmentsWorkload },
      { label: 'البطاقة الذكية للأستاذ', icon: 'badge', screen: ScreenId.SmartIdCards },
    ],
  },
  [PortalRole.Supervisor]: {
    initials: 'سع',
    name: 'أ.د. سالمة فرج العجيلي',
    code: 'SUP-1084',
    roleLabel: 'مشرف علمي معتمد',
    navItems: [
      { label: 'بوابة المشرف العلمي', icon: 'supervisor_account', screen: ScreenId.SupervisorPortal },
      { label: 'مراحل الرسائل والأطروحات', icon: 'timeline', screen: ScreenId.ThesisSupervisionStages },
      { label: 'التكليفات والأعباء واللجان', icon: 'assignment', screen: ScreenId.FacultyAssignmentsWorkload },
      { label: 'البطاقة الذكية للمشرف', icon: 'badge', screen: ScreenId.SmartIdCards },
    ],
  },
  [PortalRole.Coordinator]: {
    initials: 'مع',
    name: 'د. طارق فرج العوامي',
    code: 'COORD-MSC-01',
    roleLabel: 'منسق البرنامج العلمي',
    navItems: [
      { label: 'بوابة منسق البرنامج العلمي', icon: 'tune', screen: ScreenId.ProgramCoordinatorPortal },
      { label: 'البرامج والخطط الدراسية', icon: 'schema', screen: ScreenId.ProgramCurriculumManagement },
    ],
  },
  [PortalRole.Department]: {
    initials: 'عت',
    name: 'د. علي المبروك الترهوني',
    code: 'DEPT-SE-01',
    roleLabel: 'رئيس القسم العلمي',
    navItems: [
      { label: 'لوحة رئيس القسم العلمي', icon: 'domain', screen: ScreenId.DepartmentSchoolDashboard },
      { label: 'اعتماد القيد وتقارير التسجيل', icon: 'fact_check', screen: ScreenId.DepartmentCourseEnrollment },
      { label: 'رصد الحضور والغياب بالمجموعات', icon: 'how_to_reg', screen: ScreenId.AttendanceTracking },
      { label: 'ملف الطالب الشامل', icon: 'folder_shared', screen: ScreenId.TranscriptProgressAlumni },
      { label: 'البرامج والخطط الدراسية', icon: 'schema', screen: ScreenId.ProgramCurriculumManagement },
      { label: 'شؤون هيئة التدريس بالمدرسة', icon: 'groups', screen: ScreenId.FacultyAffairsManagement },
      { label: 'التكليفات والأعباء واللجان', icon: 'assignment', screen: ScreenId.FacultyAssignmentsWorkload },
      { label: 'البطاقات الذكية والتحقق', icon: 'badge', screen: ScreenId.SmartIdCards },
    ],
  },
  [PortalRole.School]: {
    initials: 'عف',
    name: 'أ.د. عبد السلام محمد الفيتوري',
    code: 'SCH-ENG-01',
    roleLabel: 'عميد / مجلس المدرسة العلمية',
    navItems: [
      { label: 'لوحة المدرسة العلمية', icon: 'account_balance', screen: ScreenId.SchoolDashboard },
      { label: 'البرامج والخطط بالمدرسة', icon: 'schema', screen: ScreenId.ProgramCurriculumManagement },
      { label: 'شؤون هيئة التدريس بالمدرسة', icon: 'groups', screen: ScreenId.FacultyAffairsManagement },
      { label: 'مكتب الجودة وتقييم الأداء', icon: 'verified_user', screen: ScreenId.QualityAssuranceOffice },
      { label: 'التقارير ومؤشرات المدرسة', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
      { label: 'مركز الطباعة والوثائق PDF', icon: 'print', screen: ScreenId.PrintingPdfViewer },
    ],
  },
  [PortalRole.Registrar]: {
    initials: 'مق',
    name: 'أ. مروان عبد السلام القماطي',
    code: 'REG-ADMIN-02',
    roleLabel: 'مكتب المسجل العام',
    navItems: [
      { label: 'المسجل العام والخريجون', icon: 'verified', screen: ScreenId.RegistrarAlumniPortal },
      { label: 'إدارة الخريجين والتحقق', icon: 'workspace_premium', screen: ScreenId.AlumniManagement },
      { label: 'ملف الطالب وكشف الدرجات', icon: 'folder_shared', screen: ScreenId.TranscriptProgressAlumni },
      { label: 'البطاقات الذكية (QR)', icon: 'badge', screen: ScreenId.SmartIdCards },
      { label: 'مركز الطباعة والوثائق PDF', icon: 'print', screen: ScreenId.PrintingPdfViewer },
      { label: 'الأعوام والفصول الدراسية', icon: 'date_range', screen: ScreenId.AcademicCalendarTerms },
    ],
  },
  [PortalRole.StudyExams]: {
    initials: 'سو',
    name: 'أ. سالمة فرج الورفلي',
    code: 'EXM-OFF-01',
    roleLabel: 'مكتب الدراسة والامتحانات',
    navItems: [
      { label: 'الدراسة والامتحانات 501', icon: 'fact_check', screen: ScreenId.StudyExamsOffice },
      { label: 'البطاقات الذكية والامتحانية', icon: 'badge', screen: ScreenId.SmartIdCards },
      { label: 'مركز الطباعة والمحاضر PDF', icon: 'print', screen: ScreenId.PrintingPdfViewer },
    ],
  },
  [PortalRole.Finance]: {
    initials: 'سف',
    name: 'أ. سعاد فرج الفيتوري',
    code: 'FIN-OFF-01',
    roleLabel: 'مكتب الشؤون المالية والخزينة',
    navItems: [
      { label: 'بوابة الشؤون المالية والخزينة', icon: 'account_balance_wallet', screen: ScreenId.FinanceOfficePortal },
      { label: 'مركز طباعة الإيصالات PDF', icon: 'print', screen: ScreenId.PrintingPdfViewer },
      { label: 'تقارير التحصيل المؤسسي', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
    ],
  },
  [PortalRole.FacultyAffairs]: {
    initials: 'شت',
    name: 'أ. نجوى عبد السلام الزروق',
    code: 'FAC-AFF-01',
    roleLabel: 'إدارة شؤون هيئة التدريس',
    navItems: [
      { label: 'لوحة شؤون هيئة التدريس', icon: 'badge', screen: ScreenId.FacultyAffairsPortal },
      { label: 'السجل المركزي للأكاديمية', icon: 'groups', screen: ScreenId.AcademyFacultyAffairs },
      { label: 'التكليفات والأعباء واللجان', icon: 'assignment', screen: ScreenId.FacultyAssignmentsWorkload },
      { label: 'شؤون الكادر بالمدرسة', icon: 'domain', screen: ScreenId.FacultyAffairsManagement },
      { label: 'البطاقات الذكية للأعضاء', icon: 'qr_code_2', screen: ScreenId.SmartIdCards },
      { label: 'التقارير والمؤشرات', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
      { label: 'مركز الطباعة والوثائق PDF', icon: 'print', screen: ScreenId.PrintingPdfViewer },
    ],
  },
  [PortalRole.Leadership]: {
    initials: 'نع',
    name: 'أ.د. نوري عمر العماري',
    code: 'VP-ACAD-RES',
    roleLabel: 'القيادة العليا والشؤون العلمية',
    navItems: [
      { label: 'وكيل الشؤون العلمية', icon: 'account_balance', screen: ScreenId.VicePresidentAcademic },
      { label: 'تقدم الطلبة عبر الأقسام (D3)', icon: 'monitoring', screen: ScreenId.VpLifecycleAnalytics },
      { label: 'وكيل البحث والدراسات العليا', icon: 'biotech', screen: ScreenId.VicePresidentResearch },
      { label: 'شؤون هيئة التدريس (الأكاديمية)', icon: 'groups', screen: ScreenId.AcademyFacultyAffairs },
      { label: 'دورة الحياة ومصفوفة الأدوار', icon: 'account_tree', screen: ScreenId.SystemLifecycleGovernance },
      { label: 'مكتب الجودة وتقييم الأداء', icon: 'verified_user', screen: ScreenId.QualityAssuranceOffice },
      { label: 'التقارير والتحليلات المؤسسية', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
      { label: 'مركز الطباعة والاعتماد PDF', icon: 'picture_as_pdf', screen: ScreenId.PrintingPdfViewer },
    ],
  },
  [PortalRole.QualityAssurance]: {
    initials: 'عو',
    name: 'د. عائشة بشير الورفلي',
    code: 'QA-EVAL-01',
    roleLabel: 'مكتب الجودة وتقييم الأداء',
    navItems: [
      { label: 'لوحة الجودة وتقييم الأداء', icon: 'verified_user', screen: ScreenId.QualityAssuranceOffice },
      { label: 'تقدم الطلبة عبر الأقسام (D3)', icon: 'monitoring', screen: ScreenId.VpLifecycleAnalytics },
      { label: 'مؤشرات الاعتماد والشؤون العلمية', icon: 'account_balance', screen: ScreenId.VicePresidentAcademic },
      { label: 'التقارير والتحليلات المؤسسية', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
      { label: 'تقارير الاعتماد الرسمية PDF', icon: 'picture_as_pdf', screen: ScreenId.PrintingPdfViewer },
    ],
  },
  [PortalRole.Admin]: {
    initials: 'من',
    name: 'م. طارق محمود الغرياني',
    code: 'SYS-ADM-01',
    roleLabel: 'إدارة النظم والدعم الفني',
    navItems: [
      { label: 'المستخدمون والصلاحيات والتدقيق', icon: 'admin_panel_settings', screen: ScreenId.UsersPermissionsAudit },
      { label: 'شؤون هيئة التدريس (إدارة الكادر)', icon: 'badge', screen: ScreenId.FacultyAffairsPortal },
      { label: 'شؤون هيئة التدريس (الأكاديمية)', icon: 'groups', screen: ScreenId.AcademyFacultyAffairs },
      { label: 'مكتب الجودة وتقييم الأداء', icon: 'verified_user', screen: ScreenId.QualityAssuranceOffice },
      { label: 'دورة الحياة ومصفوفة الأدوار', icon: 'account_tree', screen: ScreenId.SystemLifecycleGovernance },
      { label: 'تقدم الطلبة عبر الأقسام (D3)', icon: 'monitoring', screen: ScreenId.VpLifecycleAnalytics },
      { label: 'البطاقات الذكية والتحقق', icon: 'badge', screen: ScreenId.SmartIdCards },
      { label: 'الدعم الفني وحالة الأنظمة', icon: 'support_agent', screen: ScreenId.TechnicalSupport },
      { label: 'التقارير والتحليلات المؤسسية', icon: 'analytics', screen: ScreenId.ReportsAnalyticsBI },
    ],
  },
};

const ADMIN_PORTAL_SWITCH_TARGETS: Array<{
  role: PortalRole;
  label: string;
  homeScreen: ScreenId;
}> = [
  { role: PortalRole.Admin, label: 'إدارة النظم والصلاحيات (SYS-ADM-01)', homeScreen: ScreenId.UsersPermissionsAudit },
  { role: PortalRole.Student, label: 'بوابة الطالب (الدراسات العليا)', homeScreen: ScreenId.StudentDashboard },
  { role: PortalRole.Professor, label: 'بوابة أستاذ المقرر والمرشد', homeScreen: ScreenId.ProfessorDashboard },
  { role: PortalRole.Supervisor, label: 'بوابة المشرف العلمي', homeScreen: ScreenId.SupervisorPortal },
  { role: PortalRole.Coordinator, label: 'بوابة منسق البرنامج العلمي', homeScreen: ScreenId.ProgramCoordinatorPortal },
  { role: PortalRole.Department, label: 'بوابة رئيس القسم العلمي', homeScreen: ScreenId.DepartmentSchoolDashboard },
  { role: PortalRole.School, label: 'بوابة مجلس المدرسة العلمية', homeScreen: ScreenId.SchoolDashboard },
  { role: PortalRole.Registrar, label: 'بوابة المسجل العام والخريجين', homeScreen: ScreenId.RegistrarAlumniPortal },
  { role: PortalRole.StudyExams, label: 'مكتب الدراسة والامتحانات (501)', homeScreen: ScreenId.StudyExamsOffice },
  { role: PortalRole.Finance, label: 'مكتب الشؤون المالية والخزينة', homeScreen: ScreenId.FinanceOfficePortal },
  { role: PortalRole.FacultyAffairs, label: 'إدارة شؤون أعضاء هيئة التدريس (FAC-AFF-01)', homeScreen: ScreenId.FacultyAffairsPortal },
  { role: PortalRole.QualityAssurance, label: 'مكتب الجودة وتقييم الأداء (QA-EVAL-01)', homeScreen: ScreenId.QualityAssuranceOffice },
  { role: PortalRole.Leadership, label: 'القيادة العليا والشؤون العلمية', homeScreen: ScreenId.VicePresidentAcademic },
];

export function AcademyLogo({ sizeClass = 'w-12 h-12' }: { sizeClass?: string }) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center border border-light-secondary`}
        aria-label="شعار الأكاديمية الليبية للدراسات العليا"
      >
        <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
          account_balance
        </span>
      </div>
    );
  }

  return (
    <img
      src={ACADEMY_LOGO_URL}
      alt="شعار الأكاديمية الليبية للدراسات العليا"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClass} object-contain shrink-0 rounded-sm bg-light-surface-container-lowest`}
    />
  );
}

interface PortalLayoutProps {
  role: PortalRole;
  title: string;
  subtitle: string;
  termLabel?: string;
  children: React.ReactNode;
}

export function PortalLayout({
  role,
  title,
  subtitle,
  termLabel = 'فصل الخريف 2026',
  children,
}: PortalLayoutProps) {
  const {
    activeScreen,
    navigate,
    canGoBack,
    goBack,
    notifications,
    markAllNotificationsRead,
    toastMessage,
    dismissToast,
    darkMode,
    toggleDarkMode,
    firebaseUser,
    userProfile,
    sessionRole,
    isDemoSession,
    isPortalAdmin,
    signInWithGoogle,
    signOutUser,
  } = usePortal();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [quickJumpQuery, setQuickJumpQuery] = useState('');
  const [quickJumpIndex, setQuickJumpIndex] = useState(0);
  const quickJumpInputRef = useRef<HTMLInputElement>(null);

  const hasAdminPower = Boolean(isPortalAdmin || (isDemoSession && sessionRole === PortalRole.Admin));
  const profile = ROLE_PROFILES[role];
  const sameRoleUser = Boolean(
    !isDemoSession && firebaseUser && (userProfile?.portalRole === role || hasAdminPower),
  );
  const displayName = sameRoleUser
    ? userProfile?.displayName || firebaseUser?.displayName || profile.name
    : profile.name;
  const displayCode = hasAdminPower
    ? (!isDemoSession && userProfile?.universityCode) || 'SYS-ADM-01'
    : sameRoleUser
      ? userProfile?.universityCode || profile.code
      : profile.code;
  const displayInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('') || profile.initials;

  const unreadCount = notifications.filter((n) => n.unread).length;

  const quickJumpItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      category: string;
      icon: string;
      keywords: string;
      onSelect: () => void;
    }> = [];

    const seenScreens = new Set<string>();
    profile.navItems.forEach((item) => {
      seenScreens.add(item.screen);
      items.push({
        id: `screen-${item.screen}`,
        label: item.label,
        category: profile.roleLabel,
        icon: item.icon,
        keywords: `${item.label} ${profile.roleLabel}`,
        onSelect: () => navigate(item.screen, hasAdminPower ? PortalRole.Admin : role),
      });
    });

    if (hasAdminPower) {
      ADMIN_PORTAL_SWITCH_TARGETS.forEach((target) => {
        items.push({
          id: `portal-${target.role}`,
          label: target.label,
          category: 'تبديل البوابة (مدير النظم)',
          icon: 'swap_horiz',
          keywords: `${target.label} بوابة انتقال`,
          onSelect: () => navigate(target.homeScreen, PortalRole.Admin),
        });
      });
      (Object.keys(ROLE_PROFILES) as PortalRole[]).forEach((rKey) => {
        const rp = ROLE_PROFILES[rKey];
        rp.navItems.forEach((item) => {
          if (seenScreens.has(item.screen)) return;
          seenScreens.add(item.screen);
          items.push({
            id: `admin-screen-${item.screen}`,
            label: item.label,
            category: rp.roleLabel,
            icon: item.icon,
            keywords: `${item.label} ${rp.roleLabel}`,
            onSelect: () => navigate(item.screen, PortalRole.Admin),
          });
        });
      });
    }

    items.push({
      id: 'action-theme',
      label: darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي',
      category: 'إعدادات العرض',
      icon: darkMode ? 'light_mode' : 'dark_mode',
      keywords: 'الوضع الليلي النهاري السمة المظهر theme dark light',
      onSelect: toggleDarkMode,
    });

    if (unreadCount > 0) {
      items.push({
        id: 'action-mark-read',
        label: `تحديد جميع الإشعارات كمقروءة (${unreadCount})`,
        category: 'الإشعارات',
        icon: 'done_all',
        keywords: 'إشعارات مقروء مسح تنبيهات',
        onSelect: markAllNotificationsRead,
      });
    }

    return items;
  }, [profile, hasAdminPower, role, darkMode, unreadCount, navigate, toggleDarkMode, markAllNotificationsRead]);

  const filteredQuickJumpItems = useMemo(() => {
    const q = normalizeArabicSearch(quickJumpQuery);
    if (!q) return quickJumpItems.slice(0, 12);
    const tokens = q.split(' ').filter(Boolean);
    return quickJumpItems.filter((item) => {
      const hay = normalizeArabicSearch(`${item.label} ${item.category} ${item.keywords}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [quickJumpItems, quickJumpQuery]);

  useEffect(() => {
    setQuickJumpIndex(0);
  }, [quickJumpQuery, quickJumpOpen]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setNotifOpen(false);
        setMobileMenuOpen(false);
        setQuickJumpQuery('');
        setQuickJumpOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen && !notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, notifOpen]);

  const handleNavClick = (screen: ScreenId) => {
    navigate(screen, hasAdminPower ? PortalRole.Admin : role);
    setMobileMenuOpen(false);
  };

  const quickMobileItems = profile.navItems.slice(0, 3);

  const isWarningOrErrorToast = Boolean(
    toastMessage &&
      /(تعذر|لا يمكن|مرفوض|تعارض|مقفل|تنبيه|موقوف|تجاوز|يرجى|محظور|غير )/.test(toastMessage),
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Mobile & Tablet Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-light-on-surface/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Desktop Sidebar / Slide-over Mobile & Tablet Drawer */}
      <aside
        id="app-sidebar"
        className={`print:hidden ${
          mobileMenuOpen
            ? 'surface-enter fixed inset-y-0 right-0 flex w-[min(86vw,300px)] h-dvh overflow-y-auto overscroll-contain shadow-2xl z-40'
            : 'hidden lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:flex lg:w-[272px] z-30'
        } lg:shrink-0 flex-col justify-between bg-light-surface-container-lowest border-l border-light-outline-variant p-gutter-md lg:p-gutter-lg`}
      >
        <div className="flex flex-col gap-gutter-lg lg:gap-gutter-xl">
          {/* Brand Block */}
          <div className="flex items-center justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline-variant">
            <div className="flex items-center gap-gutter-sm">
              <AcademyLogo sizeClass="w-12 h-12" />
              <div className="flex flex-col">
                <span className="font-headline text-title-lg text-light-primary leading-tight">
                  الأكاديمية الليبية
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  نظام اللائحة 501 للدراسات العليا
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="إغلاق القائمة"
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="القائمة الرئيسية" className="flex flex-col gap-gutter-xs">
            {profile.navItems.map((item) => {
              const isActive = activeScreen === item.screen;
              return (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => handleNavClick(item.screen)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-2.5 min-h-[44px] rounded transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* System Admin Unrestricted Portal Switcher */}
          {hasAdminPower && (
            <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-primary">
                التنقل الشامل — مدير النظام ({ADMIN_PORTAL_SWITCH_TARGETS.length} بوابة)
              </span>
              <SearchableSelect
                aria-label="الانتقال الفوري لأي بوابة في المنظومة"
                value={role}
                onChange={(e) => {
                  const target = ADMIN_PORTAL_SWITCH_TARGETS.find(
                    (p) => p.role === (e.target.value as PortalRole),
                  );
                  if (target) {
                    navigate(target.homeScreen, PortalRole.Admin);
                    setMobileMenuOpen(false);
                  }
                }}
                searchPlaceholder="ابحث عن بوابة..."
                className="w-full"
              >
                {ADMIN_PORTAL_SWITCH_TARGETS.map((p) => (
                  <option key={p.role} value={p.role}>
                    {p.label}
                  </option>
                ))}
              </SearchableSelect>
              {role !== PortalRole.Admin && (
                <button
                  type="button"
                  onClick={() => handleNavClick(ScreenId.UsersPermissionsAudit)}
                  className="text-right font-label text-label-sm text-light-primary hover:underline py-0.5"
                >
                  العودة لإدارة النظم والصلاحيات
                </button>
              )}
            </div>
          )}
        </div>

        {/* Identity & Regulation Footer */}
        <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm p-gutter-sm rounded-md bg-light-surface-container-low">
            <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="font-label text-label-lg">{displayInitials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-light-on-surface truncate">
                {displayName}
              </span>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {displayCode}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between px-gutter-xs text-light-on-surface-variant">
            <span
              className="font-body text-body-sm truncate max-w-[130px]"
              title={
                isDemoSession
                  ? `معاينة تجريبية: ${profile.roleLabel}`
                  : firebaseUser?.email || profile.roleLabel
              }
            >
              {isDemoSession
                ? 'وضع المعاينة التجريبية'
                : firebaseUser
                  ? firebaseUser.email
                  : profile.roleLabel}
            </span>
            {firebaseUser && !isDemoSession ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
              >
                تسجيل الخروج
              </button>
            ) : (
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle(activeScreen, role)}
                  className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                >
                  حفظ سحابي
                </button>
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.UnifiedLogin)}
                  className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary hover:underline whitespace-nowrap"
                >
                  تبديل الدور
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="print:hidden sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-3 sm:px-gutter-md lg:px-gutter-lg py-2.5 sm:py-gutter-md flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <div className="flex items-center gap-gutter-sm sm:gap-gutter-md min-w-0">
            <button
              type="button"
              id="mobile-menu-btn"
              aria-label="فتح القائمة"
              aria-expanded={mobileMenuOpen}
              aria-controls="app-sidebar"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded text-light-on-surface hover:bg-light-surface-container-low shrink-0"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>
            {canGoBack && (
              <button
                type="button"
                onClick={goBack}
                aria-label="العودة للشاشة السابقة"
                title="العودة للشاشة السابقة"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
                <span className="hidden sm:inline font-label text-label-sm">رجوع</span>
              </button>
            )}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-gutter-xs min-w-0">
                <h1 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface truncate">
                  {title}
                </h1>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-gutter-sm shrink-0 relative">
            <span className="hidden md:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                calendar_month
              </span>
              <span className="font-label text-label-md">{termLabel}</span>
            </span>

            <button
              type="button"
              onClick={() => {
                setQuickJumpQuery('');
                setQuickJumpOpen(true);
              }}
              aria-label="التنقل السريع (Ctrl+K)"
              title="التنقل السريع (Ctrl+K)"
              className="inline-flex items-center justify-center gap-1.5 h-11 px-2.5 sm:px-3 rounded-full sm:rounded border border-transparent sm:border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                search
              </span>
              <span className="hidden xl:inline font-label text-label-sm">تنقل سريع</span>
              <kbd className="hidden xl:inline-block font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              aria-label={
                unreadCount > 0
                  ? `الإشعارات الأكاديمية (${unreadCount} غير مقروءة)`
                  : 'الإشعارات الأكاديمية'
              }
              aria-expanded={notifOpen}
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notifications
              </span>
              {unreadCount > 0 && (
                <span
                  role="status"
                  className="absolute top-1.5 left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-light-primary text-light-on-primary font-mono text-[10px] leading-[18px] text-center tabular-nums"
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-transparent"
                  onClick={() => setNotifOpen(false)}
                  aria-hidden="true"
                />
                <div className="surface-enter fixed sm:absolute top-16 sm:top-12 inset-x-3 sm:inset-x-auto sm:left-0 w-auto sm:w-88 max-h-[75dvh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-xl z-40 p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-xs pb-gutter-xs border-b border-light-outline-variant">
                    <span className="font-body text-title-md text-light-on-surface">
                      الإشعارات الأكاديمية
                    </span>
                    <div className="flex items-center gap-gutter-xs">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="font-label text-label-sm text-light-primary hover:underline px-1.5 py-1 whitespace-nowrap"
                        >
                          تحديد الكل كمقروء
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary px-1.5 py-1"
                      >
                        إغلاق
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-light-outline-variant">
                    {notifications.length === 0 ? (
                      <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                        لا توجد إشعارات أكاديمية حالياً.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markAllNotificationsRead();
                            if (n.targetScreen) navigate(n.targetScreen);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-right py-gutter-sm flex flex-col gap-gutter-xs rounded px-gutter-xs transition-colors duration-state-change ${
                            n.unread
                              ? 'bg-light-primary/5 hover:bg-light-primary/10'
                              : 'hover:bg-light-surface-container-low'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-gutter-xs">
                            <span className="font-label text-label-md text-light-on-surface">
                              {n.title}
                              {n.unread && (
                                <span className="mr-1.5 font-label text-label-sm text-light-primary">
                                  · جديد
                                </span>
                              )}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant shrink-0">
                              {n.time}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {n.detail}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Mobile/Tablet Active Context Strip */}
        <div className="print:hidden md:hidden px-3 py-1.5 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm text-body-sm text-light-on-surface-variant">
          <span className="font-label text-label-sm text-light-primary truncate">
            {profile.roleLabel}
          </span>
          <span className="font-label text-label-sm shrink-0">{termLabel}</span>
        </div>

        {/* Main Content */}
        <main className="flex-1 p-3 sm:p-gutter-md lg:p-gutter-lg print:p-0 print:max-w-none max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-md lg:gap-gutter-lg">
          {children}
        </main>

        {/* Floating Non-Shifting Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`surface-enter print:hidden fixed bottom-20 lg:bottom-6 left-3 right-3 sm:right-auto sm:left-6 sm:max-w-md z-50 rounded-md px-gutter-md py-gutter-sm shadow-xl border flex items-center justify-between gap-gutter-sm ${
              isWarningOrErrorToast
                ? 'bg-warning-container text-on-warning-container border-warning/50'
                : 'bg-success-container text-on-success-container border-success/40'
            }`}
          >
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                {isWarningOrErrorToast ? 'warning' : 'check_circle'}
              </span>
              <span className="font-label text-label-md break-words">{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="إغلاق التنبيه"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-black/10 transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* Quick-Jump Command Palette Modal (Ctrl+K / Cmd+K) */}
        <Modal
          open={quickJumpOpen}
          onClose={() => setQuickJumpOpen(false)}
          title="التنقل السريع في المنظومة"
          subtitle="ابحث بالاسم أو اختر شاشة أو إجراءً بالأسهم ثم اضغط Enter"
          maxWidthClass="max-w-xl"
        >
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs px-3 py-1 rounded border border-light-outline-variant bg-light-surface-container-low focus-within:ring-1 focus-within:ring-light-primary">
              <span
                className="material-symbols-outlined text-[20px] text-light-on-surface-variant shrink-0"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={quickJumpInputRef}
                data-autofocus
                type="text"
                value={quickJumpQuery}
                onChange={(e) => setQuickJumpQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (filteredQuickJumpItems.length > 0) {
                      setQuickJumpIndex((prev) => (prev + 1) % filteredQuickJumpItems.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (filteredQuickJumpItems.length > 0) {
                      setQuickJumpIndex(
                        (prev) =>
                          (prev - 1 + filteredQuickJumpItems.length) %
                          filteredQuickJumpItems.length,
                      );
                    }
                  } else if (e.key === 'Enter') {
                    const target = filteredQuickJumpItems[quickJumpIndex];
                    if (target) {
                      e.preventDefault();
                      setQuickJumpOpen(false);
                      target.onSelect();
                    }
                  }
                }}
                placeholder="اكتب اسم الشاشة أو البوابة أو الإجراء..."
                aria-label="بحث في الشاشات والإجراءات"
                className="w-full !border-0 !p-1.5 bg-transparent font-body text-body-md text-light-on-surface focus:!shadow-none"
              />
              {quickJumpQuery && (
                <button
                  type="button"
                  onClick={() => setQuickJumpQuery('')}
                  aria-label="مسح نص البحث"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              )}
            </div>

            <div className="max-h-[50dvh] overflow-y-auto divide-y divide-light-outline-variant border border-light-outline-variant rounded-md">
              {filteredQuickJumpItems.length === 0 ? (
                <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                  لا توجد شاشات أو إجراءات مطابقة للبحث.
                </p>
              ) : (
                filteredQuickJumpItems.map((item, idx) => {
                  const highlighted = idx === quickJumpIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setQuickJumpIndex(idx)}
                      onClick={() => {
                        setQuickJumpOpen(false);
                        item.onSelect();
                      }}
                      className={`w-full text-right px-gutter-md py-gutter-sm min-h-[46px] flex items-center justify-between gap-gutter-sm transition-colors duration-state-change ${
                        highlighted
                          ? 'bg-light-primary/10 text-light-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span
                          className="material-symbols-outlined text-[20px] shrink-0"
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-label-md truncate">{item.label}</span>
                          <span className="font-body text-body-xs text-light-on-surface-variant truncate">
                            {item.category}
                          </span>
                        </div>
                      </div>
                      <span
                        className="material-symbols-outlined text-[18px] text-light-on-surface-variant shrink-0"
                        aria-hidden="true"
                      >
                        keyboard_return
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between text-body-xs text-light-on-surface-variant">
              <span>↑↓ للتنقل · Enter للفتح · Esc للإغلاق</span>
              <span className="font-mono tabular-nums">{filteredQuickJumpItems.length} نتائج</span>
            </div>
          </div>
        </Modal>

        {/* Footer */}
        <footer className="print:hidden border-t border-light-outline-variant bg-light-surface-container-lowest px-3 sm:px-gutter-md lg:px-gutter-lg py-gutter-md pb-20 lg:pb-gutter-md flex flex-col sm:flex-row items-center justify-between gap-gutter-sm text-center sm:text-right text-light-on-surface-variant">
          <span className="font-body text-body-sm">
            الأكاديمية الليبية للدراسات العليا — منظومة الخدمة الذاتية وفق اللائحة 501 وتعديلاتها
          </span>
          <span className="font-mono text-body-sm tabular-nums">2026 © جنزور، ليبيا</span>
        </footer>

        {/* Mobile & Tablet Ergonomic Bottom Quick-Navigation Bar */}
        <nav
          aria-label="التنقل السريع للهاتف والأجهزة اللوحية"
          className="print:hidden lg:hidden fixed bottom-0 inset-x-0 z-20 bg-light-surface-container-lowest/95 backdrop-blur-sm border-t border-light-outline-variant px-1.5 py-1 grid grid-cols-4 gap-1 shadow-lg"
        >
          {quickMobileItems.map((item) => {
            const isActive = activeScreen === item.screen;
            return (
              <button
                key={`mobile-nav-${item.screen}`}
                type="button"
                onClick={() => handleNavClick(item.screen)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[52px] px-1 py-1 rounded flex flex-col items-center justify-center gap-0.5 transition-colors duration-state-change ${
                  isActive
                    ? 'bg-light-primary/10 text-light-primary'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="font-label text-[10px] sm:text-label-sm leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="min-h-[52px] px-1 py-1 rounded flex flex-col items-center justify-center gap-0.5 text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              apps
            </span>
            <span className="font-label text-[10px] sm:text-label-sm leading-tight truncate max-w-full">
              كل القائمة
            </span>
          </button>
        </nav>
      </div>
    </div>
  );
}
