import {
  AcademicActionState,
  AcademicActivityCategory,
  AcademicEngineConfig,
  AcademicLifecycleStageDefinition,
  AcademicLifecycleStageId,
  AlumniCandidate,
  CommitteeProposal,
  CustomAcademicRule,
  DepartmentGradeSheet,
  DepartmentStudentFile,
  LifecycleTriggerRule,
  PortalRole,
  ScreenId,
  SmartCardRecord,
  StudentExamGradeSummary,
  StudentGradeRow,
  StudentLifecycleCardState,
  SupervisedStudent,
  TranscriptRecord,
} from '../types/portal';
import {
  calculateOfficialGpa,
  getLatestAttemptTranscriptRecords,
} from '../utils/gpaCalculator';

export type RbacGateId =
  | 'calendar_terms'
  | 'curriculum_propose'
  | 'curriculum_approve'
  | 'admissions_id'
  | 'course_register'
  | 'finance_assess_collect'
  | 'finance_holds_clearance'
  | 'advisor_review'
  | 'dept_enrollment_seal'
  | 'grades_entry_submit'
  | 'grades_dept_approve'
  | 'grades_exams_seal'
  | 'defense_recommend_seal'
  | 'alumni_qr_issue'
  | 'faculty_affairs'
  | 'quality_audit_eval'
  | 'rbac_audit_admin';

export interface RbacGateDefinition {
  id: RbacGateId;
  actNumber: number;
  label: string;
  regulationRef: string;
}

export interface SystemPlayerDefinition {
  role: PortalRole;
  stageTitle: string;
  actorName: string;
  actorCode: string;
  mandate: string;
  permittedScreens: ScreenId[];
  primaryActions: string[];
  strictRestrictions: string[];
  handoffFrom: string;
  handoffTo: string;
}

export interface LifecycleEpisodeDefinition {
  episodeNumber: number;
  title: string;
  dramaticSubtitle: string;
  regulationScope: string;
  leadRole: PortalRole;
  supportingRoles: PortalRole[];
  gateRule: string;
  ownScreens: ScreenId[];
}

export const RBAC_GATES: RbacGateDefinition[] = [
  {
    id: 'calendar_terms',
    actNumber: 1,
    label: 'إدارة الفصول وفتح/إغلاق التقويم الأكاديمي',
    regulationRef: 'اللائحة 501 — ضوابط المواقيت',
  },
  {
    id: 'curriculum_propose',
    actNumber: 1,
    label: 'مراجعة المفردات وطلبات المعادلة والتوصية بها',
    regulationRef: 'صلاحية منسق البرنامج',
  },
  {
    id: 'curriculum_approve',
    actNumber: 1,
    label: 'الاعتماد النهائي للخطط والمقررات وتكليف المنسقين',
    regulationRef: 'صلاحية القسم والقيادة',
  },
  {
    id: 'admissions_id',
    actNumber: 2,
    label: 'فحص ملفات التنسيب وإصدار الأرقام الجامعية',
    regulationRef: 'بوابة القبول — المسجل العام',
  },
  {
    id: 'course_register',
    actNumber: 3,
    label: 'تجديد القيد والسداد وتنزيل المقررات (6–12 ساعة)',
    regulationRef: 'المادة 12 والمادة 18',
  },
  {
    id: 'finance_assess_collect',
    actNumber: 3,
    label: 'اعتماد الفواتير ومطابقة الحوالات وإصدار الإيصالات',
    regulationRef: 'صلاحية موظف المالية الحصرية',
  },
  {
    id: 'finance_holds_clearance',
    actNumber: 6,
    label: 'إدارة القيود المالية والتقسيط وبراءة الذمة',
    regulationRef: 'صلاحية موظف المالية والخزينة',
  },
  {
    id: 'advisor_review',
    actNumber: 3,
    label: 'الموافقة الأولية للمرشد/الأستاذ على تسجيل الطالب',
    regulationRef: 'التوجيه الأكاديمي المبدئي',
  },
  {
    id: 'dept_enrollment_seal',
    actNumber: 3,
    label: 'اعتماد/رفض قيد المواد وإخطار منسقي البرامج',
    regulationRef: 'بشرط التقويم + خلو التعارضات',
  },
  {
    id: 'grades_entry_submit',
    actNumber: 4,
    label: 'رصد درجات الأعمال والنهائي ورفع الكشف للقسم',
    regulationRef: 'يُقفل التعديل فور الرفع',
  },
  {
    id: 'grades_dept_approve',
    actNumber: 4,
    label: 'الاعتماد الأول لكشوف الدرجات المرفوعة من الأساتذة',
    regulationRef: 'شرط مسبق للدراسة والامتحانات',
  },
  {
    id: 'grades_exams_seal',
    actNumber: 4,
    label: 'الاعتماد النهائي وقفل محاضر الدرجات بالسجل',
    regulationRef: 'قسم الدراسة والامتحانات',
  },
  {
    id: 'defense_recommend_seal',
    actNumber: 5,
    label: 'إجازة الرسالة وتشكيل واعتماد لجان المناقشة',
    regulationRef: 'المشرف ← القسم ← البحث العلمي',
  },
  {
    id: 'alumni_qr_issue',
    actNumber: 6,
    label: 'اعتماد براءة الذمة وإصدار الشهادات بختم QR',
    regulationRef: 'ختم التخرج — المسجل العام',
  },
  {
    id: 'faculty_affairs',
    actNumber: 1,
    label: 'إدارة شؤون هيئة التدريس (الترقيات، التفرغ، النقل والتنسيب)',
    regulationRef: 'فصل الصلاحيات — المدرسة والأكاديمية',
  },
  {
    id: 'quality_audit_eval',
    actNumber: 6,
    label: 'تقييم أداء هيئة التدريس والمقررات والتدقيق المؤسسي (CAPA)',
    regulationRef: 'استقلالية مكتب الجودة — معايير NQAA واللائحة 501',
  },
  {
    id: 'rbac_audit_admin',
    actNumber: 1,
    label: 'إدارة المستخدمين ومصفوفة الصلاحيات وسجل التدقيق',
    regulationRef: 'حوكمة النظم والأمان',
  },
];

export const INITIAL_RBAC_MATRIX: Record<PortalRole, Record<RbacGateId, boolean>> = {
  [PortalRole.Admin]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: true,
  },
  [PortalRole.Registrar]: {
    calendar_terms: true,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: true,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: true,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.StudyExams]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: true,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Finance]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: true,
    finance_holds_clearance: true,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.FacultyAffairs]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: true,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Leadership]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: true,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: true,
    alumni_qr_issue: false,
    faculty_affairs: true,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Department]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: true,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: true,
    grades_entry_submit: false,
    grades_dept_approve: true,
    grades_exams_seal: false,
    defense_recommend_seal: true,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.School]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: true,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: true,
    alumni_qr_issue: false,
    faculty_affairs: true,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Coordinator]: {
    calendar_terms: false,
    curriculum_propose: true,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Professor]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: true,
    dept_enrollment_seal: false,
    grades_entry_submit: true,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Supervisor]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: true,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.Student]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: true,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: false,
    rbac_audit_admin: false,
  },
  [PortalRole.QualityAssurance]: {
    calendar_terms: false,
    curriculum_propose: false,
    curriculum_approve: false,
    admissions_id: false,
    course_register: false,
    finance_assess_collect: false,
    finance_holds_clearance: false,
    advisor_review: false,
    dept_enrollment_seal: false,
    grades_entry_submit: false,
    grades_dept_approve: false,
    grades_exams_seal: false,
    defense_recommend_seal: false,
    alumni_qr_issue: false,
    faculty_affairs: false,
    quality_audit_eval: true,
    rbac_audit_admin: false,
  },
};

export const SYSTEM_PLAYERS: SystemPlayerDefinition[] = [
  {
    role: PortalRole.Admin,
    stageTitle: 'مدير حوكمة النظم والرقابة الفنية (فصل المهام)',
    actorName: 'م. طارق محمود الغرياني',
    actorCode: 'SYS-ADM-01',
    mandate: 'صلاحية حوكمة وأمان لإدارة المستخدمين ومصفوفة RBAC وتهيئة المحرك الأكاديمي وضبط العتبات وحدود الإنذارات المسموح بها وإضافة الشروط التنظيمية، مع منع التعديل المباشر على الدرجات أو الفواتير التزاماً بمبدأ الفصل بين المهام (SoD).',
    permittedScreens: (Object.values(ScreenId) as ScreenId[]).filter(
      (s) => s !== ScreenId.UnifiedLogin,
    ),
    primaryActions: [
      'إنشاء وتفعيل/إيقاف حسابات المستخدمين وتعيين أدوارهم الوظيفية',
      'ضبط مصفوفة الصلاحيات (RBAC) وتعديل قواعد وعتبات المحرك الأكاديمي وحدّ الإنذارات والشروط الإضافية',
      'معالجة تذاكر الدعم الفني ومراجعة سجل التدقيق التاريخي غير القابل للتعديل',
      'المعاينة الرقابية لكافة البوابات الـ 11 والبطاقات الذكية دون تعديل أكاديمي أو مالي فردي',
    ],
    strictRestrictions: [
      'ممنوع من تعديل درجات الطلبة الفردية أو اعتماد المحاضر أو إصدار/إلغاء الفواتير وشهادات التخرج (فصل المهام SoD)',
      'تُحفظ سجلات التدقيق التاريخية (audit_logs) بصيغة غير قابلة للتعديل أو الحذف لضمان التوثيق القانوني',
    ],
    handoffFrom: 'جميع بوابات المنظومة الـ 11 (رقابة فنية وأمنية)',
    handoffTo: 'إدارات الأكاديمية والمستخدمين (توفير الحسابات والحوكمة والتدقيق)',
  },
  {
    role: PortalRole.Registrar,
    stageTitle: 'حارس البوابة الأولى والختم الأخير',
    actorName: 'أ. مروان عبد السلام القماطي',
    actorCode: 'REG-ADMIN-02',
    mandate: 'إدارة التقويم الأكاديمي، إصدار أرقام القيد الجامعية والبطاقات الذكية، وإصدار شهادات التخرج الموثقة بـ QR بعد استلام المحاضر المعتمدة.',
    permittedScreens: [
      ScreenId.RegistrarAlumniPortal,
      ScreenId.AlumniManagement,
      ScreenId.TranscriptProgressAlumni,
      ScreenId.SmartIdCards,
      ScreenId.PrintingPdfViewer,
      ScreenId.AcademicCalendarTerms,
    ],
    primaryActions: [
      'استحداث الفصول الدراسية وفتح/إغلاق نوافذ التسجيل',
      'إصدار الرقم الجامعي وتفعيل البطاقة الذكية QR للمتقدمين المقبولين',
      'إدارة البطاقات الذكية والتحقق من سريان القيد والرموز',
      'إصدار شهادة التخرج ورمز التحقق QR بعد اكتمال براءة الذمة',
    ],
    strictRestrictions: [
      'مفصول وظيفياً عن قفل محاضر الدرجات وإجراءات 501 (اختصاص الدراسة والامتحانات)',
      'لا يصدر شهادة تخرج قبل اكتمال براءة الذمة المالية وإيداع الرسالة',
    ],
    handoffFrom: 'مكتب الدراسة والامتحانات (النتائج المعتمدة) وموظف المالية (براءة الذمة)',
    handoffTo: 'الطالب والخريج والجهات الخارجية (البطاقات الذكية والوثائق الموثقة)',
  },
  {
    role: PortalRole.StudyExams,
    stageTitle: 'أمين المحاضر واللوائح الامتحانية (501)',
    actorName: 'أ. سالمة فرج الورفلي',
    actorCode: 'EXM-OFF-01',
    mandate: 'التدقيق النهائي لكشوف الدرجات المعتمدة من الأقسام، إغلاق المحاضر الرسمية، ومعالجة طلبات الانسحاب والاختبار التكميلي (IC).',
    permittedScreens: [
      ScreenId.StudyExamsOffice,
      ScreenId.SmartIdCards,
      ScreenId.PrintingPdfViewer,
    ],
    primaryActions: [
      'مراجعة واعتماد محاضر الدرجات المصدّقة من رئيس القسم العلمي',
      'البت في طلبات الانسحاب الجزئي والكلي وإيقاف القيد (المادة 18)',
      'البت في التماسات الاختبار التكميلي (IC) والتحقق من البطاقات الامتحانية',
    ],
    strictRestrictions: [
      'ممنوع من اعتماد كشف درجات قبل تصديق رئيس القسم العلمي أولاً',
      'لا يصدر أرقام القيد الجامعية أو شهادات التخرج (اختصاص المسجل العام)',
    ],
    handoffFrom: 'رئيس القسم العلمي (كشوف الدرجات المصدقة) والطالب (إجراءات 501)',
    handoffTo: 'المسجل العام (النتائج النهائية المقفلة للتخرج والوثائق)',
  },
  {
    role: PortalRole.Finance,
    stageTitle: 'مراقب الخزينة والرسوم وبراءة الذمة',
    actorName: 'أ. سعاد فرج الفيتوري',
    actorCode: 'FIN-OFF-01',
    mandate: 'تحصيل الرسوم الدراسية ومطابقة الحوالات المصرفية، إصدار الفواتير والقيود المحاسبية، اعتماد التماسات التقسيط، ورفع القيود المالية لإتمام براءة الذمة.',
    permittedScreens: [
      ScreenId.FinanceOfficePortal,
      ScreenId.PrintingPdfViewer,
      ScreenId.ReportsAnalyticsBI,
    ],
    primaryActions: [
      'مطابقة وتأكيد الحوالات المصرفية وإصدار الإيصالات المصدقة',
      'إصدار فواتير رسوم إضافية (مناقشة/ساعات/خدمات) وقيدها بدفتر الأستاذ',
      'مراجعة التماسات التقسيط وتأجيل القيود المالية ومنح الاعتماد المشروط',
      'رفع القيود المالية ومنح براءة الذمة المالية للطلبة والخريجين',
    ],
    strictRestrictions: [
      'ممنوع من تعديل درجات الطلبة أو اعتماد تنزيل المقررات أو الخطط العلمية',
      'مقيد بنطاق الشؤون المالية والخزينة طوال الجلسة ولا يعدّل سجل التدقيق',
    ],
    handoffFrom: 'الطالب (الحوالات والتماسات التقسيط) + القسم (تحديد الساعات)',
    handoffTo: 'المسجل العام (براءة الذمة للتخرج) + الطالب (الإيصالات المصدقة)',
  },
  {
    role: PortalRole.Leadership,
    stageTitle: 'صانع القرار الاستراتيجي والاعتماد الأعلى',
    actorName: 'أ.د. نوري عمر العماري',
    actorCode: 'VP-ACAD-RES',
    mandate: 'الاعتماد المؤسسي الأعلى للخطط الدراسية والترقيات ولجان المناقشة والمنح البحثية عبر مؤشرات BI.',
    permittedScreens: [
      ScreenId.VicePresidentAcademic,
      ScreenId.VicePresidentResearch,
      ScreenId.AcademyFacultyAffairs,
      ScreenId.ReportsAnalyticsBI,
      ScreenId.SystemLifecycleGovernance,
    ],
    primaryActions: [
      'المصادقة على تحديثات الخطط والبرامج بعد اعتماد مجلس المدرسة',
      'إدارة شؤون هيئة التدريس للأكاديمية وكل مدارسها وإصدار قرارات الترقية والتفرغ والإعارة',
      'الاعتماد الأعلى لخطط الرسائل ولجان المناقشة والمنح البحثية',
    ],
    strictRestrictions: [
      'لا يتدخل في الرصد التفصيلي للدرجات أو قفل المحاضر أو التسجيل الفردي للطلبة',
      'مقيد بنطاق القيادة العليا فقط طوال الجلسة',
    ],
    handoffFrom: 'مجلس المدرسة العلمية ومجالس الأقسام ومؤشرات الأداء',
    handoffTo: 'المسجل العام وأعضاء هيئة التدريس والباحثين',
  },
  {
    role: PortalRole.QualityAssurance,
    stageTitle: 'مراقب الجودة والاعتماد وتقييم الأداء',
    actorName: 'د. عائشة بشير الورفلي',
    actorCode: 'QA-EVAL-01',
    mandate: 'متابعة مؤشرات الاعتماد المؤسسي والبرامجي عبر المدارس العلمية التسع، وتقييم الأداء التدريسي للمقررات، وإدارة الملاحظات التدقيقية والإجراءات التصحيحية (CAPA) باستقلالية تامة.',
    permittedScreens: [
      ScreenId.QualityAssuranceOffice,
      ScreenId.VicePresidentAcademic,
      ScreenId.VpLifecycleAnalytics,
      ScreenId.ReportsAnalyticsBI,
      ScreenId.PrintingPdfViewer,
    ],
    primaryActions: [
      'متابعة نسب الاعتماد المؤسسي والبرامجي والامتثال للائحة 501 عبر 9 مدارس علمية',
      'تقييم الأداء الفصلي لأعضاء هيئة التدريس والمقررات وفق التوصيف والحضور ورصد الدرجات',
      'إصدار ومتابعة وإغلاق ملاحظات التدقيق الداخلي والإجراءات التصحيحية (CAPA)',
      'إصدار تقارير الاعتماد والامتثال الرسمية بصيغة PDF للقيادة العليا',
    ],
    strictRestrictions: [
      'مفصول وظيفياً عن رصد الدرجات أو اعتماد قيد الطلبة أو التحصيل المالي (استقلالية التدقيق SoD)',
      'لا يصدر شهادات تخرج ولا يعدّل صلاحيات المستخدمين في مصفوفة RBAC',
    ],
    handoffFrom: 'كافة المدارس والأقسام ومكتب الدراسة والامتحانات (مخرجات الأداء والامتثال)',
    handoffTo: 'القيادة العليا ومجالس المدارس (تقارير الاعتماد وطلبات التحسين التصحيحية)',
  },
  {
    role: PortalRole.FacultyAffairs,
    stageTitle: 'مديرة إدارة شؤون أعضاء هيئة التدريس',
    actorName: 'أ. نجوى عبد السلام الزروق',
    actorCode: 'FAC-AFF-01',
    mandate: 'الإدارة المركزية لملفات أعضاء هيئة التدريس القارّين والمتعاونين عبر كافة المدارس العلمية، ومعالجة العقود الفصلية، والترقيات الأكاديمية، والتفرغ العلمي، والإعارة، والتقاعد، وتوزيع الأعباء واللجان وفق اللائحة 501.',
    permittedScreens: [
      ScreenId.FacultyAffairsPortal,
      ScreenId.AcademyFacultyAffairs,
      ScreenId.FacultyAffairsManagement,
      ScreenId.FacultyAssignmentsWorkload,
      ScreenId.SmartIdCards,
      ScreenId.TranscriptProgressAlumni,
      ScreenId.ReportsAnalyticsBI,
      ScreenId.PrintingPdfViewer,
    ],
    primaryActions: [
      'تسجيل وتنسيب أعضاء هيئة التدريس القارّين والمتعاونين وتحديث حالاتهم الوظيفية ونقلهم بين المدارس',
      'إدارة وتجديد العقود الفصلية لأعضاء هيئة التدريس المتعاونين والزائرين',
      'معالجة واعتماد ملفات الترقيات العلمية والتفرغ العلمي والإعارة والتقاعد والبطاقات الذكية للأعضاء',
      'مراقبة النصاب التدريسي وحدود الإشراف (8 رسائل للقارّ / 3 للمتعاون) وتوزيع اللجان (حد أقصى 4 لجان)',
    ],
    strictRestrictions: [
      'مفصول وظيفياً عن رصد أو اعتماد درجات الطلبة وقفل محاضر الامتحانات (فصل المهام SoD)',
      'لا يتدخل في التحصيل المالي أو إصدار شهادات التخرج والقبول الطلابي',
    ],
    handoffFrom: 'مجالس المدارس العلمية ورؤساء الأقسام (التوصيات والاحتياجات)',
    handoffTo: 'أعضاء هيئة التدريس والأقسام والقيادة العليا (القرارات التنفيذية والتكليفات)',
  },
  {
    role: PortalRole.School,
    stageTitle: 'عميد ومجلس المدرسة العلمية',
    actorName: 'أ.د. عبد السلام محمد الفيتوري',
    actorCode: 'SCH-ENG-01',
    mandate: 'الإشراف الكلي على الأقسام العلمية بالمدرسة، تصديق خطط البرامج والمقررات، وإدارة كادر المدرسة فقط مع رفع التوصيات السيادية لمكتب الأكاديمية.',
    permittedScreens: [
      ScreenId.SchoolDashboard,
      ScreenId.ProgramCurriculumManagement,
      ScreenId.FacultyAffairsManagement,
      ScreenId.ReportsAnalyticsBI,
      ScreenId.PrintingPdfViewer,
    ],
    primaryActions: [
      'متابعة مؤشرات الأقسام العلمية التابعة للمدرسة ونسب الإنجاز',
      'المصادقة المجلسية على خطط البرامج الدراسية المحالة من الأقسام',
      'التصديق على مقترحات لجان المناقشة وإحالتها للقيادة العليا',
      'إدارة شؤون هيئة التدريس بالمدرسة فقط (التوزيع والمتعاونون) ورفع توصيات الترقية والتفرغ للأكاديمية',
    ],
    strictRestrictions: [
      'لا يتدخل في اعتماد القيد الفردي للمقررات أو رصد الدرجات داخل الأقسام',
      'لا يملك صلاحية قفل كشوف الدراسة والامتحانات أو إصدار شهادات التخرج',
    ],
    handoffFrom: 'رؤساء الأقسام العلمية التابعة للمدرسة',
    handoffTo: 'القيادة العليا (وكيلا الشؤون العلمية والبحث العلمي)',
  },
  {
    role: PortalRole.Department,
    stageTitle: 'قائد العمليات الأكاديمية في القسم العلمي',
    actorName: 'د. علي المبروك الترهوني',
    actorCode: 'DEPT-SE-01',
    mandate: 'اعتماد قيد الطلبة وفق الجدول الفصلي والتقويم وإخطار المنسقين، متابعة ملفات الطلبة والبحث، والاعتماد الأول لكشوف الدرجات.',
    permittedScreens: [
      ScreenId.DepartmentSchoolDashboard,
      ScreenId.DepartmentCourseEnrollment,
      ScreenId.AttendanceTracking,
      ScreenId.ProgramCurriculumManagement,
      ScreenId.FacultyAffairsManagement,
      ScreenId.FacultyAssignmentsWorkload,
      ScreenId.SmartIdCards,
    ],
    primaryActions: [
      'اعتماد أو رفض/إرجاع قيد الطلبة في المواد وإصدار تقارير التسجيل',
      'إخطار منسقي البرامج تلقائياً أو يدوياً بقرار القيد',
      'الاعتماد الأول لكشوف الدرجات المرفوعة من الأساتذة',
      'اعتماد توصيفات المقررات والمعادلات ومقترحات اللجان وتكليف الأساتذة',
    ],
    strictRestrictions: [
      'ممنوع من اعتماد القيد خارج نافذة التقويم أو مع وجود تعارض جدول',
      'لا يتجاوز دوره لإصدار شهادات التخرج أو القفل النهائي للامتحانات',
    ],
    handoffFrom: 'الأستاذ/المشرف ومنسقو البرامج العلمية',
    handoffTo: 'مجلس المدرسة العلمية + منسقو البرامج + الدراسة والامتحانات',
  },
  {
    role: PortalRole.Coordinator,
    stageTitle: 'همزة الوصل الميدانية للبرنامج العلمي',
    actorName: 'د. طارق فرج العوامي',
    actorCode: 'COORD-MSC-01',
    mandate: 'فحص توصيفات المقررات ومعادلة المواد ورفع التوصية للقسم، واستلام تنبيهات قيد الطلبة وتأكيد الاطلاع عليها.',
    permittedScreens: [
      ScreenId.ProgramCoordinatorPortal,
      ScreenId.ProgramCurriculumManagement,
    ],
    primaryActions: [
      'رفع التوصيات العلمية لتوصيفات المقررات وطلبات المعادلة',
      'استقبال تنبيهات اعتماد/رفض القيد الواردة من رئيس القسم',
      'تأكيد الاطلاع وتوثيق متابعة القيد داخل البرنامج',
    ],
    strictRestrictions: [
      'صلاحية التوصية فقط — لا يملك زر الاعتماد النهائي للمقررات أو القيد',
      'لا يرى أو يدير برامج خارج نطاق المنسقين والتوصيات',
    ],
    handoffFrom: 'رئيس القسم العلمي (التكليفات وتنبيهات القيد)',
    handoffTo: 'رئيس القسم العلمي (التوصيات العلمية وتأكيدات الاطلاع)',
  },
  {
    role: PortalRole.Professor,
    stageTitle: 'أستاذ المقرر والمرشد الأكاديمي',
    actorName: 'د. خالد محمد المنصوري',
    actorCode: 'FAC-1084',
    mandate: 'الموافقة المبدئية على تسجيل الطلبة، متابعة الحضور والغياب حسب المجموعة، ورصد درجات أعمال السنة والامتحان النهائي ورفع الكشوف للقسم العلمي.',
    permittedScreens: [
      ScreenId.ProfessorDashboard,
      ScreenId.AttendanceTracking,
      ScreenId.FacultyAssignmentsWorkload,
      ScreenId.SmartIdCards,
    ],
    primaryActions: [
      'مراجعة واعتماد أو إرجاع طلبات تسجيل الطلبة أولياً',
      'رصد حضور وغياب الطلبة لكل مجموعة دراسية وفق قوائم التسجيل النشطة',
      'رصد درجات أعمال السنة (0–40) والامتحان النهائي (0–60)',
      'رفع كشف الدرجات النهائي إلى رئيس القسم العلمي',
    ],
    strictRestrictions: [
      'يُقفل الكشف نهائياً ضد التعديل فور رفعه للقسم العلمي',
      'مفصول وظيفياً عن بوابة الإشراف العلمي وإجازة الرسائل',
    ],
    handoffFrom: 'الطالب (طلبات التسجيل وأعمال السنة)',
    handoffTo: 'رئيس القسم العلمي (مراجعة القيد وكشوف الدرجات)',
  },
  {
    role: PortalRole.Supervisor,
    stageTitle: 'المشرف العلمي على المسار البحثي',
    actorName: 'أ.د. سالمة فرج العجيلي',
    actorCode: 'SUP-1084',
    mandate: 'متابعة التقدم البحثي ونسب الاستلال، توثيق التقارير الدورية، وإجازة الرسائل للتوصية بتشكيل لجان المناقشة.',
    permittedScreens: [
      ScreenId.SupervisorPortal,
      ScreenId.ThesisSupervisionStages,
      ScreenId.FacultyAssignmentsWorkload,
      ScreenId.SmartIdCards,
    ],
    primaryActions: [
      'توثيق تقارير المتابعة الدورية وتحديث نسبة الإنجاز',
      'فحص نسبة الاقتباس ومراجعة فصول الرسالة',
      'إجازة الرسالة والتوصية بتشكيل لجنة المناقشة',
    ],
    strictRestrictions: [
      'لا يرصد درجات المقررات ولا يعتمد التسجيل الفصلي للطلبة',
      'لا يصدر قرار تشكيل اللجنة رسمياً بنفسه بل يرفع التوصية للقسم',
    ],
    handoffFrom: 'الطالب الباحث (مسودات الرسالة وتقارير الفحص)',
    handoffTo: 'رئيس القسم العلمي ووكيل البحث والدراسات العليا',
  },
  {
    role: PortalRole.Student,
    stageTitle: 'بطل المسار الأكاديمي والبحثي',
    actorName: 'أحمد محمد السنوسي',
    actorCode: 'LA-2025-1042',
    mandate: 'تجديد القيد وسداد الرسوم، تنزيل المقررات ضمن ضوابط اللائحة 501، متابعة السجل، ورفع مسودات الرسالة حتى التخرج.',
    permittedScreens: [
      ScreenId.StudentDashboard,
      ScreenId.CourseDetails,
      ScreenId.CourseRegistration,
      ScreenId.EnrollmentRenewalPayment,
      ScreenId.ExamsAndGrades,
      ScreenId.AcademicActionsNotifications,
      ScreenId.FinanceTuitionFees,
      ScreenId.ThesisAndGraduation,
      ScreenId.SmartIdCards,
    ],
    primaryActions: [
      'تجديد القيد الفصلي أو تقديم طلب إيقاف مؤقت (المادة 18)',
      'سداد الفواتير الإلكترونية وتنزيل 6–12 ساعة دون تعارض',
      'رفع إجراءات اللائحة 501 ومسودات الرسالة العلمية',
    ],
    strictRestrictions: [
      'ممنوع من تنزيل أكثر من 12 ساعة أو تجاوز المتطلبات السابقة',
      'لا يرى الدرجة في كشفه الرسمي قبل اعتماد القسم ثم الدراسة والامتحانات',
    ],
    handoffFrom: 'المسجل العام (القبول والنتائج) ومنظومة التقويم',
    handoffTo: 'الأستاذ والقسم العلمي والمشرف (التسجيل والرسالة)',
  },
];

export const LIFECYCLE_EPISODES: LifecycleEpisodeDefinition[] = [
  {
    episodeNumber: 1,
    title: 'الحلقة 1: تهيئة المسرح والخطط والتقويم',
    dramaticSubtitle: 'ضبط الصلاحيات، فتح الفصل في التقويم، وتكليف المنسقين لاعتماد الخطط',
    regulationScope: 'حوكمة النظم + التقويم + توصيف البرامج',
    leadRole: PortalRole.Registrar,
    supportingRoles: [PortalRole.Admin, PortalRole.Coordinator, PortalRole.Department, PortalRole.School],
    gateRule: 'يجب فتح مرحلة التسجيل أو الإضافة والحذف في التقويم قبل بدء أي اعتماد قيد',
    ownScreens: [
      ScreenId.UsersPermissionsAudit,
      ScreenId.AcademicCalendarTerms,
      ScreenId.ProgramCoordinatorPortal,
      ScreenId.ProgramCurriculumManagement,
      ScreenId.SchoolDashboard,
    ],
  },
  {
    episodeNumber: 2,
    title: 'الحلقة 2: بوابة القبول وولادة الرقم الجامعي',
    dramaticSubtitle: 'تدقيق ملفات التنسيب وإصدار أرقام القيد الجامعية للمستوفين',
    regulationScope: 'شروط القبول — اللائحة 501',
    leadRole: PortalRole.Registrar,
    supportingRoles: [PortalRole.Student],
    gateRule: 'إصدار الرقم الجامعي وتفعيل بوابة الطالب والبطاقة الذكية QR',
    ownScreens: [ScreenId.RegistrarAlumniPortal, ScreenId.SmartIdCards],
  },
  {
    episodeNumber: 3,
    title: 'الحلقة 3: معركة التنزيل واعتماد القيد والتنبيهات',
    dramaticSubtitle: 'السداد ومطابقة المالية ← تنزيل المقررات ← مراجعة المرشد ← اعتماد القسم وإخطار المنسقين',
    regulationScope: 'المادة 12 والمادة 18 — الجدول الفصلي واللائحة المالية',
    leadRole: PortalRole.Department,
    supportingRoles: [PortalRole.Student, PortalRole.Finance, PortalRole.Professor, PortalRole.Coordinator],
    gateRule: 'النصاب 6–12 ساعة + تسوية/جدولة القيد المالي + التقويم مفتوح + 0 تعارضات جدول',
    ownScreens: [
      ScreenId.CourseRegistration,
      ScreenId.EnrollmentRenewalPayment,
      ScreenId.FinanceOfficePortal,
      ScreenId.ProfessorDashboard,
      ScreenId.DepartmentCourseEnrollment,
      ScreenId.ProgramCoordinatorPortal,
    ],
  },
  {
    episodeNumber: 4,
    title: 'الحلقة 4: امتحان النهاية وسلسلة الاعتماد المزدوج وإجراءات 501',
    dramaticSubtitle: 'رصد الأستاذ والقفل ← اعتماد القسم العلمي ← الختم النهائي وإدارة الانسحاب وIC بالدراسة والامتحانات',
    regulationScope: 'حوكمة الدرجات، الانسحاب الجزئي/الكلي، وغير المكمل (501)',
    leadRole: PortalRole.Department,
    supportingRoles: [PortalRole.Professor, PortalRole.StudyExams, PortalRole.Student],
    gateRule: 'يُمنع على الدراسة والامتحانات قفل الكشف قبل تصديق القسم العلمي، وتظهر الدرجة للطالب بعد القفل فقط',
    ownScreens: [
      ScreenId.ProfessorDashboard,
      ScreenId.DepartmentSchoolDashboard,
      ScreenId.StudyExamsOffice,
      ScreenId.ExamsAndGrades,
      ScreenId.AcademicActionsNotifications,
    ],
  },
  {
    episodeNumber: 5,
    title: 'الحلقة 5: الرحلة البحثية ولجان المناقشة',
    dramaticSubtitle: 'تقارير الإشراف وفحص الاستلال ← إجازة المشرف ← قرار القسم ومجلس المدرسة والبحث العلمي ← الإيداع',
    regulationScope: 'المرحلة البحثية — الماجستير والدكتوراه',
    leadRole: PortalRole.Supervisor,
    supportingRoles: [PortalRole.Student, PortalRole.Department, PortalRole.School, PortalRole.Leadership],
    gateRule: 'تتطلب إجازة المشرف وتقارير المتابعة قبل اعتماد لجنة المناقشة في القسم والمدرسة والقيادة العليا',
    ownScreens: [
      ScreenId.ThesisAndGraduation,
      ScreenId.SupervisorPortal,
      ScreenId.ThesisSupervisionStages,
      ScreenId.SchoolDashboard,
      ScreenId.VicePresidentResearch,
    ],
  },
  {
    episodeNumber: 6,
    title: 'الحلقة 6: براءة الذمة وختم التخرج الرقمي',
    dramaticSubtitle: 'اعتماد براءة الذمة المالية + استيفاء الساعات والمناقشة والإيداع ثم إصدار الشهادة بـ QR',
    regulationScope: 'اعتماد الخريجين والتوثيق الرقمي',
    leadRole: PortalRole.Registrar,
    supportingRoles: [PortalRole.Finance, PortalRole.Student, PortalRole.Department, PortalRole.Leadership],
    gateRule: 'اكتمال براءة الذمة المالية + الاعتماد النهائي للدرجات + إيداع الرسالة = جاهزية إصدار QR',
    ownScreens: [
      ScreenId.FinanceOfficePortal,
      ScreenId.RegistrarAlumniPortal,
      ScreenId.AlumniManagement,
      ScreenId.TranscriptProgressAlumni,
      ScreenId.PrintingPdfViewer,
    ],
  },
];

export const LIFECYCLE_STAGES: AcademicLifecycleStageDefinition[] = [
  {
    id: 'coursework_in_progress',
    order: 1,
    title: 'مرحلة دراسة المقررات والامتحانات',
    shortLabel: 'مقررات وامتحانات جارية',
    description: 'مسجل في مقررات الفصل وينتظر رصد أو قفل محضر الامتحانات من الدراسة والامتحانات.',
    regulationRef: 'المادة 12 — التسجيل والامتحانات',
    badgeVariant: 'secondary',
    icon: 'menu_book',
  },
  {
    id: 'academic_review_hold',
    order: 2,
    title: 'مراجعة التعثر / غير مكمل (IC)',
    shortLabel: 'مراجعة أكاديمية (< 70%)',
    description: 'درجة مقفلة دون حد النجاح (70%) أو معدل منخفض أو التماس امتحان غير مكمل (IC).',
    regulationRef: 'اللائحة 501 — ضوابط النجاح و IC',
    badgeVariant: 'error',
    icon: 'warning',
  },
  {
    id: 'exams_passed_promoted',
    order: 3,
    title: 'اجتياز الامتحانات واستيفاء المقررات',
    shortLabel: 'اجتياز معتمد (≥ 70%)',
    description: 'أُقفل محضر الدرجات نهائياً من الدراسة والامتحانات بدرجات نجاح مستوفية.',
    regulationRef: 'قفل المحضر النهائي — الدراسة والامتحانات',
    badgeVariant: 'success',
    icon: 'task_alt',
  },
  {
    id: 'research_thesis_stage',
    order: 4,
    title: 'المرحلة البحثية وإعداد الرسالة',
    shortLabel: 'البحث والرسالة العلمية',
    description: 'استيفاء رصيد المقررات بنجاح والانتقال للتقارير الدورية وإعداد الرسالة أو المشروع.',
    regulationRef: 'الإشراف العلمي — الماجستير والدكتوراه',
    badgeVariant: 'warning',
    icon: 'science',
  },
  {
    id: 'defense_committee_ready',
    order: 5,
    title: 'جاهز لتشكيل لجنة المناقشة',
    shortLabel: 'أهليّة المناقشة العلمية',
    description: 'اكتمال امتحانات المقررات المعتمدة وبلوغ الإنجاز البحثي ≥ 85% أو إجازة المشرف.',
    regulationRef: 'المشرف ← القسم ← مجلس المدرسة',
    badgeVariant: 'success',
    icon: 'groups',
  },
  {
    id: 'graduation_cleared',
    order: 6,
    title: 'مؤهل للتخرج والاعتماد النهائي',
    shortLabel: 'تخرج وبراءة ذمة 4/4',
    description: 'اكتمال كافة الدرجات المقفلة وإيداع الرسالة وبراءة الذمة المالية وإصدار QR.',
    regulationRef: 'الختم الرقمي — المسجل العام',
    badgeVariant: 'success',
    icon: 'workspace_premium',
  },
];

export const INITIAL_ACADEMIC_ENGINE_CONFIG: AcademicEngineConfig = {
  maxAllowedWarnings: 2,
  warningGpaThreshold: 2.5,
  minPassScore: 70,
  minGpa: 3.0,
  minCreditsForResearch: 18,
  minResearchProgressForResearch: 70,
  minPhdResearchProgress: 75,
  minThesisProgressForDefense: 85,
};

export const INITIAL_LIFECYCLE_TRIGGER_RULES: LifecycleTriggerRule[] = [
  {
    id: 'RULE_IC_FAIL_HOLD',
    priority: 1,
    name: 'رصد تعثر / غير مكمل أو تجاوز الإنذارات',
    conditionSummary: 'تحويل فوري للمراجعة إذا أُقفل محضر بدرجة دون حد النجاح أو المعدل دون الحد الأدنى أو طلب IC مفتوح أو تجاوز الإنذارات المسموح بها',
    regulationRef: 'المادة 15 و 18 و 24 — اللائحة 501',
    targetStage: 'academic_review_hold',
    enabled: true,
    minPassScore: 70,
    minGpa: 3.0,
    minCreditsForResearch: 18,
    minResearchProgressForResearch: 70,
    minThesisProgressForDefense: 85,
  },
  {
    id: 'RULE_GRADUATION_CLEARED',
    priority: 2,
    name: 'الاعتماد التلقائي للتخرج وبراءة الذمة',
    conditionSummary: 'انتقال لمرحلة التخرج عند استيفاء الامتحانات المقفلة + الإيداع بالمكتبة + براءة الذمة (4/4)',
    regulationRef: 'حوكمة التخرج — المسجل والمالية',
    targetStage: 'graduation_cleared',
    enabled: true,
    minPassScore: 70,
    minGpa: 3.0,
    minCreditsForResearch: 18,
    minResearchProgressForResearch: 70,
    minThesisProgressForDefense: 85,
  },
  {
    id: 'RULE_DEFENSE_ELIGIBLE',
    priority: 3,
    name: 'تأهيل تلقائي لتشكيل لجنة المناقشة',
    conditionSummary: 'اجتياز كافة محاضر الامتحانات المقفلة (0 معلق) + بلوغ عتبة التقدم البحثي للمناقشة أو إجازة المشرف',
    regulationRef: 'الحلقة 5 — الإشراف ولجان المناقشة',
    targetStage: 'defense_committee_ready',
    enabled: true,
    minPassScore: 70,
    minGpa: 3.0,
    minCreditsForResearch: 18,
    minResearchProgressForResearch: 70,
    minThesisProgressForDefense: 85,
  },
  {
    id: 'RULE_RESEARCH_PROMOTE',
    priority: 4,
    name: 'الانتقال التلقائي للمرحلة البحثية',
    conditionSummary: 'إغلاق محاضر المقررات بنجاح + استيفاء الساعات المطلوبة وعتبة التقدم البحثي للانتقال',
    regulationRef: 'الانتقال من التمهيدي للبحث العلمي',
    targetStage: 'research_thesis_stage',
    enabled: true,
    minPassScore: 70,
    minGpa: 3.0,
    minCreditsForResearch: 18,
    minResearchProgressForResearch: 70,
    minThesisProgressForDefense: 85,
  },
  {
    id: 'RULE_EXAMS_SEALED_PASS',
    priority: 5,
    name: 'ترقية اجتياز الامتحانات عند قفل المحضر',
    conditionSummary: 'قفل كشف الدرجات من الدراسة والامتحانات بدرجات تجتاز حد النجاح لكل المقررات المجدولة',
    regulationRef: 'الحلقة 4 — قفل محاضر 501',
    targetStage: 'exams_passed_promoted',
    enabled: true,
    minPassScore: 70,
    minGpa: 3.0,
    minCreditsForResearch: 18,
    minResearchProgressForResearch: 70,
    minThesisProgressForDefense: 85,
  },
];

export const CUSTOM_RULE_METRIC_LABELS: Record<CustomAcademicRule['metric'], string> = {
  gpa: 'المعدل التراكمي (GPA)',
  min_exam_score: 'أقل درجة مقفلة بالمقررات (%)',
  completed_credits: 'الساعات المعتمدة المنجزة',
  research_progress: 'نسبة التقدم البحثي (%)',
  warnings_count: 'عدد الإنذارات الأكاديمية',
  sealed_passed_count: 'عدد المقررات المقفلة الناجحة',
};

export const CUSTOM_RULE_OPERATOR_LABELS: Record<CustomAcademicRule['operator'], string> = {
  '>=': '≥ (أكبر من أو يساوي)',
  '>': '> (أكبر من)',
  '<=': '≤ (أقل من أو يساوي)',
  '<': '< (أقل من)',
  '==': '= (يساوي)',
};

export function formatCustomRuleCondition(rule: CustomAcademicRule): string {
  const metricLabel = CUSTOM_RULE_METRIC_LABELS[rule.metric];
  const scopeLabel =
    rule.programScope === 'all'
      ? 'جميع البرامج'
      : rule.programScope === 'msc'
        ? 'الماجستير'
        : rule.programScope === 'phd'
          ? 'الدكتوراه'
          : 'الدبلوم العالي';
  return `${metricLabel} ${rule.operator} ${rule.threshold} (${scopeLabel})`;
}

export const ACADEMIC_ACTIVITY_CATEGORY_LABELS: Record<AcademicActivityCategory, string> = {
  warnings_thresholds: 'عتبات الإنذارات والنجاح',
  engine_parameters: 'معاملات المحرك الأكاديمي',
  custom_rules: 'الشروط والقواعد الإضافية',
  grades_exams: 'الدرجات وكشوف الامتحانات',
  lifecycle_scan: 'فحوصات انتقال الحالات',
  rbac_policy: 'صلاحيات الحوكمة (RBAC)',
};

export const ACADEMIC_ENGINE_FIELD_META: Record<
  keyof AcademicEngineConfig,
  { label: string; unit: string; category: AcademicActivityCategory }
> = {
  maxAllowedWarnings: {
    label: 'عدد الإنذارات المسموح بها',
    unit: 'إنذار',
    category: 'warnings_thresholds',
  },
  warningGpaThreshold: {
    label: 'عتبة معدل الإنذار الأكاديمي (GPA)',
    unit: 'GPA',
    category: 'warnings_thresholds',
  },
  minPassScore: {
    label: 'عتبة النجاح الصغرى للمقررات',
    unit: '%',
    category: 'warnings_thresholds',
  },
  minGpa: {
    label: 'الحد الأدنى للمعدل للترقية',
    unit: 'GPA',
    category: 'warnings_thresholds',
  },
  minCreditsForResearch: {
    label: 'الساعات المطلوبة للانتقال البحثي',
    unit: 'ساعة',
    category: 'engine_parameters',
  },
  minResearchProgressForResearch: {
    label: 'عتبة التقدم البحثي — ماجستير ودبلوم',
    unit: '%',
    category: 'engine_parameters',
  },
  minPhdResearchProgress: {
    label: 'عتبة التقدم البحثي — دكتوراه',
    unit: '%',
    category: 'engine_parameters',
  },
  minThesisProgressForDefense: {
    label: 'عتبة إنجاز الرسالة للمناقشة',
    unit: '%',
    category: 'engine_parameters',
  },
};

export const PORTAL_ROLE_LABELS: Record<PortalRole, string> = {
  [PortalRole.Admin]: 'مدير النظام',
  [PortalRole.Leadership]: 'القيادة العليا',
  [PortalRole.Registrar]: 'المسجل العام',
  [PortalRole.StudyExams]: 'الدراسة والامتحانات',
  [PortalRole.Department]: 'رئيس القسم العلمي',
  [PortalRole.School]: 'عميد المدرسة العلمية',
  [PortalRole.Coordinator]: 'منسق البرنامج',
  [PortalRole.Professor]: 'أستاذ المقرر',
  [PortalRole.Supervisor]: 'المشرف العلمي',
  [PortalRole.Finance]: 'الشؤون المالية',
  [PortalRole.FacultyAffairs]: 'شؤون هيئة التدريس',
  [PortalRole.QualityAssurance]: 'مكتب الجودة وتقييم الأداء',
  [PortalRole.Student]: 'طالب دراسات عليا',
};

export function scoreToLetterGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 70) return 'B-';
  return 'F';
}

export interface LifecycleEvaluationInput {
  rules: LifecycleTriggerRule[];
  engineConfig?: AcademicEngineConfig;
  customRules?: CustomAcademicRule[];
  departmentStudentFiles: DepartmentStudentFile[];
  gradeRows: StudentGradeRow[];
  deptGradeSheets: DepartmentGradeSheet[];
  supervisedStudents: SupervisedStudent[];
  academicActions: AcademicActionState[];
  alumniCandidates: AlumniCandidate[];
  committeeProposals: CommitteeProposal[];
  vpDecisions: Record<string, boolean>;
  smartCards: SmartCardRecord[];
  timestampLabel?: string;
}

export function evaluateStudentLifecycleCards(
  input: LifecycleEvaluationInput,
): StudentLifecycleCardState[] {
  const {
    rules,
    engineConfig = INITIAL_ACADEMIC_ENGINE_CONFIG,
    customRules = [],
    departmentStudentFiles,
    gradeRows,
    deptGradeSheets,
    supervisedStudents,
    academicActions,
    alumniCandidates,
    committeeProposals,
    vpDecisions,
    smartCards,
    timestampLabel = 'محدّث تلقائياً',
  } = input;

  const findRule = (id: LifecycleTriggerRule['id']) => rules.find((r) => r.id === id);
  const icFailRule = findRule('RULE_IC_FAIL_HOLD');
  const gradRule = findRule('RULE_GRADUATION_CLEARED');
  const defenseRule = findRule('RULE_DEFENSE_ELIGIBLE');
  const researchRule = findRule('RULE_RESEARCH_PROMOTE');
  const examsPassRule = findRule('RULE_EXAMS_SEALED_PASS');

  const minPassScore = icFailRule?.minPassScore ?? engineConfig.minPassScore ?? 70;
  const examsMinPassScore = examsPassRule?.minPassScore ?? engineConfig.minPassScore ?? minPassScore;
  const minGpa = icFailRule?.minGpa ?? engineConfig.minGpa ?? 3.0;
  const minCreditsForResearch =
    researchRule?.minCreditsForResearch ?? engineConfig.minCreditsForResearch ?? 18;
  const minResearchProgress =
    researchRule?.minResearchProgressForResearch ?? engineConfig.minResearchProgressForResearch ?? 70;
  const minPhdResearchProgress = engineConfig.minPhdResearchProgress ?? Math.max(minResearchProgress, 75);
  const minThesisForDefense =
    defenseRule?.minThesisProgressForDefense ?? engineConfig.minThesisProgressForDefense ?? 85;
  const maxAllowedWarnings = Math.max(0, engineConfig.maxAllowedWarnings ?? 2);
  const warningGpaThreshold = engineConfig.warningGpaThreshold ?? 2.5;

  const se612Sheet = deptGradeSheets.find((s) => s.code === 'SE-612');
  const se624Sheet = deptGradeSheets.find((s) => s.code === 'SE-624');
  const cs604Sheet = deptGradeSheets.find((s) => s.code === 'CS-604');

  interface CandidateDescriptor {
    studentId: string;
    studentName: string;
    programName: string;
    programKey: 'msc' | 'phd' | 'diploma';
    gpa: string;
    baseCredits: number;
    requiredCredits: number;
    researchProgress: number;
    historicalFailedCount: number;
    libraryDeposited: boolean;
    recommendedForDefense: boolean;
    clearanceComplete: boolean;
    certificateIssued: boolean;
    examSummaries: StudentExamGradeSummary[];
  }

  const descriptors: CandidateDescriptor[] = departmentStudentFiles.map((file) => {
    const supervised = supervisedStudents.find((s) => s.id === file.studentId);
    const alumni = alumniCandidates.find((a) => a.studentId === file.studentId);
    const committeeApproved = committeeProposals.some(
      (c) =>
        c.studentId === file.studentId &&
        (c.approved ||
          (Boolean(vpDecisions[`school_committee_${c.id}`]) &&
            Boolean(vpDecisions[`vp_committee_${c.id}`]))),
    );

    const { latestRecords } = getLatestAttemptTranscriptRecords(file.transcript);

    const summaries: StudentExamGradeSummary[] = latestRecords
      .filter((tr) => !(file.studentId === 'LA-2025-1108' && tr.code === 'SE-624'))
      .map((tr) => ({
        courseCode: tr.code,
        courseName: tr.name,
        score: tr.score,
        letter: tr.letter,
        passed: tr.score >= minPassScore,
        sealedByExamsOffice: true,
        source: 'transcript',
      }));

    const officialTranscriptForGpa: TranscriptRecord[] = [...latestRecords];
    let activeSheetExtraCredits = 0;

    if (file.studentId === 'LA-2025-1042' || file.studentId === 'LA-2024-0891') {
      const liveRow = gradeRows.find((r) => r.studentId === file.studentId);
      if (liveRow) {
        const total = liveRow.coursework + liveRow.finalExam;
        const sealed = Boolean(se612Sheet?.examsOfficeApproved);
        const alreadyInTranscript = summaries.some((s) => s.courseCode === 'SE-612');
        if (!alreadyInTranscript) {
          summaries.unshift({
            courseCode: 'SE-612',
            courseName: 'هندسة المتطلبات المتقدمة',
            score: total,
            letter: scoreToLetterGrade(total),
            passed: total >= minPassScore,
            sealedByExamsOffice: sealed,
            source: sealed ? 'sealed_sheet' : 'pending_sheet',
          });
          if (sealed) {
            officialTranscriptForGpa.unshift({
              term: 'خريف 2026',
              code: 'SE-612',
              name: 'هندسة المتطلبات المتقدمة',
              credits: 3,
              score: total,
              letter: scoreToLetterGrade(total),
              status: total >= minPassScore ? 'ناجح ومعتمد نهائياً' : 'راسب',
            });
            if (total >= minPassScore) {
              activeSheetExtraCredits += 3;
            }
          }
        }
      }
    }

    if (file.studentId === 'LA-2025-1108') {
      const sealed624 = Boolean(se624Sheet?.examsOfficeApproved);
      const se624Record = latestRecords.find((t) => t.code === 'SE-624');
      summaries.unshift({
        courseCode: 'SE-624',
        courseName: se624Record?.name || 'معمارية النظم الموزعة',
        score: se624Record?.score ?? 93,
        letter: se624Record?.letter || 'A',
        passed: (se624Record?.score ?? 93) >= minPassScore,
        sealedByExamsOffice: sealed624,
        source: sealed624 ? 'sealed_sheet' : 'pending_sheet',
      });
      if (sealed624) {
        activeSheetExtraCredits += 3;
      }
    }

    if (file.studentId === 'LA-2023-0398') {
      const sealed604 = Boolean(cs604Sheet?.examsOfficeApproved);
      summaries.unshift({
        courseCode: 'CS-604',
        courseName: 'النظم الموزعة والمتوازية',
        score: 88,
        letter: 'A-',
        passed: 88 >= minPassScore,
        sealedByExamsOffice: sealed604,
        source: sealed604 ? 'sealed_sheet' : 'pending_sheet',
      });
      if (sealed604) {
        officialTranscriptForGpa.unshift({
          term: 'خريف 2026',
          code: 'CS-604',
          name: 'النظم الموزعة والمتوازية',
          credits: 3,
          score: 88,
          letter: 'A-',
          status: 'ناجح ومعتمد نهائياً',
        });
        activeSheetExtraCredits += 3;
      }
    }

    const computedOfficialGpa =
      officialTranscriptForGpa.length > 0
        ? calculateOfficialGpa(officialTranscriptForGpa).gpa
        : file.gpa;

    const historicalFailedCount = file.transcript.filter(
      (tr) => tr.letter === 'F' || tr.score < minPassScore,
    ).length;

    const recommended = Boolean(
      supervised?.recommendedForDefense ||
        committeeApproved ||
        (file.studentId === 'LA-2025-1042' && vpDecisions['ahmed_defense']),
    );

    return {
      studentId: file.studentId,
      studentName: file.studentName,
      programName: file.programName,
      programKey: file.programKey,
      gpa: computedOfficialGpa,
      baseCredits: file.completedCredits + activeSheetExtraCredits,
      requiredCredits: file.requiredCredits,
      researchProgress: Math.max(file.researchProgress, supervised?.progress ?? 0),
      historicalFailedCount,
      libraryDeposited: file.libraryDeposited,
      recommendedForDefense: recommended,
      clearanceComplete: Boolean(alumni?.clearanceComplete),
      certificateIssued: Boolean(alumni?.certificateIssued),
      examSummaries: summaries,
    };
  });

  // Include LA-2025-1114 (IC exam action student)
  const mariamAction = academicActions.find((a) => a.studentId === 'LA-2025-1114');
  const mariamIcApproved = mariamAction?.status === 'approved';
  descriptors.push({
    studentId: 'LA-2025-1114',
    studentName: 'مريم عبد السلام الفيتوري',
    programName: 'ماجستير هندسة البرمجيات',
    programKey: 'msc',
    gpa: '3.56',
    baseCredits: mariamIcApproved ? 15 : 12,
    requiredCredits: 36,
    researchProgress: 45,
    historicalFailedCount: 0,
    libraryDeposited: false,
    recommendedForDefense: false,
    clearanceComplete: false,
    certificateIssued: false,
    examSummaries: [
      {
        courseCode: 'SE-602',
        courseName: 'ضمان الجودة والاختبار (امتحان غير مكمل IC)',
        score: mariamIcApproved ? 84 : 36,
        letter: mariamIcApproved ? 'B+' : 'IC',
        passed: mariamIcApproved,
        sealedByExamsOffice: mariamIcApproved,
        source: mariamIcApproved ? 'sealed_sheet' : 'ic_pending',
      },
      {
        courseCode: 'SE-601',
        courseName: 'نظم قواعد البيانات المتقدمة',
        score: 88,
        letter: 'A-',
        passed: true,
        sealedByExamsOffice: true,
        source: 'transcript',
      },
    ],
  });

  // Include LA-2024-0612 (Alumni graduate candidate)
  const hudaAlumni = alumniCandidates.find((a) => a.studentId === 'LA-2024-0612');
  descriptors.push({
    studentId: 'LA-2024-0612',
    studentName: hudaAlumni?.name || 'هدى مفتاح الشيباني',
    programName: 'ماجستير هندسة البرمجيات',
    programKey: 'msc',
    gpa: hudaAlumni?.gpa || '3.84',
    baseCredits: 36,
    requiredCredits: 36,
    researchProgress: 100,
    historicalFailedCount: 0,
    libraryDeposited: true,
    recommendedForDefense: true,
    clearanceComplete: Boolean(hudaAlumni?.clearanceComplete ?? true),
    certificateIssued: Boolean(hudaAlumni?.certificateIssued),
    examSummaries: [
      {
        courseCode: 'SE-601',
        courseName: 'معمارية البرمجيات',
        score: 95,
        letter: 'A',
        passed: true,
        sealedByExamsOffice: true,
        source: 'sealed_sheet',
      },
      {
        courseCode: 'SE-624',
        courseName: 'معمارية النظم الموزعة',
        score: 91,
        letter: 'A',
        passed: true,
        sealedByExamsOffice: true,
        source: 'transcript',
      },
      {
        courseCode: 'SE-605',
        courseName: 'منهجية البحث العلمي',
        score: 94,
        letter: 'A',
        passed: true,
        sealedByExamsOffice: true,
        source: 'transcript',
      },
    ],
  });

  const activeCustomRules = [...customRules]
    .filter((r) => r.enabled)
    .sort((a, b) => a.priority - b.priority);

  const matchesCustomRule = (
    rule: CustomAcademicRule,
    params: {
      programKey: 'msc' | 'phd' | 'diploma';
      gpa: number;
      minExamScore: number;
      completedCredits: number;
      researchProgress: number;
      warningsCount: number;
      sealedPassedCount: number;
    },
  ): boolean => {
    if (rule.programScope !== 'all' && rule.programScope !== params.programKey) {
      return false;
    }
    let actual = 0;
    switch (rule.metric) {
      case 'gpa':
        actual = params.gpa;
        break;
      case 'min_exam_score':
        actual = params.minExamScore;
        break;
      case 'completed_credits':
        actual = params.completedCredits;
        break;
      case 'research_progress':
        actual = params.researchProgress;
        break;
      case 'warnings_count':
        actual = params.warningsCount;
        break;
      case 'sealed_passed_count':
        actual = params.sealedPassedCount;
        break;
    }
    switch (rule.operator) {
      case '>=':
        return actual >= rule.threshold;
      case '>':
        return actual > rule.threshold;
      case '<=':
        return actual <= rule.threshold;
      case '<':
        return actual < rule.threshold;
      case '==':
        return Math.abs(actual - rule.threshold) < 0.001;
    }
  };

  return descriptors.map((desc) => {
    const sealedPassedCount = desc.examSummaries.filter(
      (e) => e.sealedByExamsOffice && e.passed,
    ).length;
    const sealedFailedExams = desc.examSummaries.filter(
      (e) => e.sealedByExamsOffice && !e.passed,
    );
    const pendingExams = desc.examSummaries.filter((e) => !e.sealedByExamsOffice);
    const pendingIcCount = desc.examSummaries.filter((e) => e.source === 'ic_pending').length;
    const numericGpa = Number.parseFloat(desc.gpa) || 0;
    const smartCard = smartCards.find((c) => c.holderId === desc.studentId);

    const lowGpaWarning = numericGpa > 0 && numericGpa < warningGpaThreshold ? 1 : 0;
    const warningsCount = Math.max(desc.historicalFailedCount, sealedFailedExams.length) + lowGpaWarning;
    const maxWarningsExceeded = warningsCount > maxAllowedWarnings;

    const sealedScores = desc.examSummaries
      .filter((e) => e.sealedByExamsOffice)
      .map((e) => e.score);
    const minExamScore =
      sealedScores.length > 0
        ? Math.min(...sealedScores)
        : desc.examSummaries.length > 0
          ? Math.min(...desc.examSummaries.map((e) => e.score))
          : 0;

    let currentStage: AcademicLifecycleStageId = 'coursework_in_progress';
    let lastTriggeredRuleId: StudentLifecycleCardState['lastTriggeredRuleId'];
    let lastTriggerReason = 'بانتظار قفل محضر الدرجات النهائي من قسم الدراسة والامتحانات.';

    const evaluateCustomBucket = (predicate: (r: CustomAcademicRule) => boolean): boolean => {
      for (const custom of activeCustomRules) {
        if (!predicate(custom)) continue;
        if (
          matchesCustomRule(custom, {
            programKey: desc.programKey,
            gpa: numericGpa,
            minExamScore,
            completedCredits: desc.baseCredits,
            researchProgress: desc.researchProgress,
            warningsCount,
            sealedPassedCount,
          })
        ) {
          currentStage = custom.targetStage;
          lastTriggeredRuleId = custom.id;
          lastTriggerReason = `شرط إضافي (${custom.name}): ${formatCustomRuleCondition(custom)}`;
          return true;
        }
      }
      return false;
    };

    const matchedHighPriorityCustom = evaluateCustomBucket((r) => r.priority <= 1);

    if (!matchedHighPriorityCustom) {
      if (maxWarningsExceeded) {
        currentStage = 'academic_review_hold';
        lastTriggeredRuleId = 'RULE_MAX_WARNINGS_HOLD';
        lastTriggerReason = `تجاوز الحد المسموح به للإنذارات الأكاديمية (${warningsCount} من أصل ${maxAllowedWarnings} مسموح بها — عتبة الإنذار GPA < ${warningGpaThreshold.toFixed(2)}).`;
      } else if (
        icFailRule?.enabled &&
        (sealedFailedExams.length > 0 || numericGpa < minGpa || pendingIcCount > 0)
      ) {
        currentStage = icFailRule.targetStage;
        lastTriggeredRuleId = icFailRule.id;
        if (sealedFailedExams.length > 0) {
          const failedList = sealedFailedExams
            .map((e) => `${e.courseCode} (${e.score}%)`)
            .join('، ');
          lastTriggerReason = `رصد درجة مقفلة دون حد النجاح (${minPassScore}%): ${failedList}`;
        } else if (pendingIcCount > 0) {
          lastTriggerReason = 'قيد مراجعة امتحان غير المكمل (IC) في مقرر SE-602 قبل الترقية.';
        } else {
          lastTriggerReason = `المعدل التراكمي (${desc.gpa}) أقل من الحد المطلوب (${minGpa.toFixed(2)}).`;
        }
      } else if (!evaluateCustomBucket((r) => r.priority === 2)) {
        if (
          gradRule?.enabled &&
          pendingExams.length === 0 &&
          sealedFailedExams.length === 0 &&
          (desc.certificateIssued || (desc.clearanceComplete && desc.libraryDeposited))
        ) {
          currentStage = gradRule.targetStage;
          lastTriggeredRuleId = gradRule.id;
          lastTriggerReason = desc.certificateIssued
            ? 'تمت المصادقة النهائية على كافة الدرجات وإصدار شهادة التخرج بختم QR.'
            : 'استيفاء جميع الامتحانات المقفلة + إيداع الرسالة + اكتمال براءة الذمة (4/4).';
        } else if (!evaluateCustomBucket((r) => r.priority === 3)) {
          if (
            defenseRule?.enabled &&
            pendingExams.length === 0 &&
            sealedFailedExams.length === 0 &&
            sealedPassedCount > 0 &&
            (desc.recommendedForDefense || desc.researchProgress >= minThesisForDefense)
          ) {
            currentStage = defenseRule.targetStage;
            lastTriggeredRuleId = defenseRule.id;
            lastTriggerReason = desc.recommendedForDefense
              ? 'اجتياز محاضر الامتحانات المقفلة مع إجازة المشرف العلمي لتشكيل لجنة المناقشة.'
              : `اجتياز كافة محاضر الامتحانات المقفلة + بلوغ الإنجاز البحثي ${desc.researchProgress}% (≥ ${minThesisForDefense}%).`;
          } else if (!evaluateCustomBucket((r) => r.priority === 4)) {
            const requiredProg =
              desc.programKey === 'phd' ? minPhdResearchProgress : minResearchProgress;
            if (
              researchRule?.enabled &&
              sealedPassedCount >= 3 &&
              sealedFailedExams.length === 0 &&
              desc.baseCredits >= minCreditsForResearch &&
              desc.researchProgress >= requiredProg
            ) {
              currentStage = researchRule.targetStage;
              lastTriggeredRuleId = researchRule.id;
              lastTriggerReason =
                pendingExams.length > 0
                  ? `مستوفٍ للانتقال البحثي (${desc.baseCredits} س ≥ ${minCreditsForResearch}، تقدم ${desc.researchProgress}% ≥ ${requiredProg}%) وبانتظار قفل ${pendingExams
                      .map((p) => p.courseCode)
                      .join('، ')}.`
                  : `اجتياز ${desc.baseCredits} ساعة معتمدة (≥ ${minCreditsForResearch}) وتقدم بحثي ${desc.researchProgress}% (≥ ${requiredProg}%).`;
            } else if (!evaluateCustomBucket((r) => r.priority === 5)) {
              const examsPassOk = desc.examSummaries
                .filter((e) => e.sealedByExamsOffice)
                .every((e) => e.score >= examsMinPassScore);
              if (
                examsPassRule?.enabled &&
                pendingExams.length === 0 &&
                sealedFailedExams.length === 0 &&
                examsPassOk &&
                sealedPassedCount > 0
              ) {
                currentStage = examsPassRule.targetStage;
                lastTriggeredRuleId = examsPassRule.id;
                const sealedCodes = desc.examSummaries
                  .filter((e) => e.source === 'sealed_sheet')
                  .map((e) => `${e.courseCode} (${e.score}%)`);
                lastTriggerReason =
                  sealedCodes.length > 0
                    ? `قفل واعتماد محاضر الامتحانات (${sealedCodes.join('، ')}) بنجاح ≥ ${examsMinPassScore}%.`
                    : `اجتياز ${sealedPassedCount} مقررات بمحاضر امتحانية مقفلة (≥ ${examsMinPassScore}%) وبانتظار استكمال خطة البحث.`;
              } else if (!evaluateCustomBucket((r) => r.priority >= 6)) {
                if (pendingExams.length > 0) {
                  const pendingList = pendingExams
                    .map((e) => `${e.courseCode} (${e.score}%)`)
                    .join('، ');
                  lastTriggerReason = `درجات مرصودة بانتظار القفل النهائي في الدراسة والامتحانات: ${pendingList}`;
                }
              }
            }
          }
        }
      }
    }

    return {
      studentId: desc.studentId,
      studentName: desc.studentName,
      programName: desc.programName,
      programKey: desc.programKey,
      currentStage,
      gpa: desc.gpa,
      completedCredits: desc.baseCredits,
      requiredCredits: desc.requiredCredits,
      researchProgress: desc.researchProgress,
      warningsCount,
      maxWarningsExceeded,
      libraryDeposited: desc.libraryDeposited,
      clearanceComplete: desc.clearanceComplete,
      certificateIssued: desc.certificateIssued,
      examSummaries: desc.examSummaries,
      sealedPassedCount,
      sealedFailedCount: sealedFailedExams.length,
      pendingExamCount: pendingExams.length,
      lastTriggeredRuleId,
      lastTriggerReason,
      lastEvaluatedAt: timestampLabel,
      smartCardStatus: smartCard?.status,
      smartCardToken: smartCard?.qrToken,
    };
  });
}

export interface SodGatePairRule {
  gateA: RbacGateId;
  gateB: RbacGateId;
  reason: string;
}

export const SOD_INCOMPATIBLE_GATE_PAIRS: SodGatePairRule[] = [
  {
    gateA: 'grades_entry_submit',
    gateB: 'grades_dept_approve',
    reason: 'تعارض الصانع والمدقق (Maker-Checker): لا يجوز لمن يرصد الدرجات أن يعتمدها على مستوى القسم العلمي.',
  },
  {
    gateA: 'grades_entry_submit',
    gateB: 'grades_exams_seal',
    reason: 'تعارض الصانع والمدقق: لا يجوز لمن يرصد الدرجات أن يختم محاضر الدراسة والامتحانات.',
  },
  {
    gateA: 'grades_dept_approve',
    gateB: 'grades_exams_seal',
    reason: 'فصل المهام الامتحانية: الاعتماد المزدوج يتطلب استقلالية القسم عن مكتب الدراسة والامتحانات.',
  },
  {
    gateA: 'curriculum_propose',
    gateB: 'curriculum_approve',
    reason: 'فصل التوصية عن الاعتماد: لا يجوز لمن يرفع توصيات الخطة والمعادلة أن يعتمدها نهائياً.',
  },
  {
    gateA: 'course_register',
    gateB: 'advisor_review',
    reason: 'فصل الطالب عن المرشد: لا يجوز لمن يسجل المقررات أن يعتمد تسجيله مبدئياً.',
  },
  {
    gateA: 'course_register',
    gateB: 'dept_enrollment_seal',
    reason: 'فصل الطالب عن القسم العلمي: لا يجوز للطالب اعتماد قيده بنفسه.',
  },
  {
    gateA: 'advisor_review',
    gateB: 'dept_enrollment_seal',
    reason: 'فصل التوجيه عن القيد: يجب الفصل بين المراجعة المبدئية للمرشد والاعتماد الرسمي للقسم.',
  },
  {
    gateA: 'finance_assess_collect',
    gateB: 'grades_entry_submit',
    reason: 'فصل الشؤون المالية عن الرصد الأكاديمي للدرجات.',
  },
  {
    gateA: 'finance_assess_collect',
    gateB: 'grades_dept_approve',
    reason: 'فصل الشؤون المالية عن اعتماد كشوف الدرجات.',
  },
  {
    gateA: 'finance_assess_collect',
    gateB: 'grades_exams_seal',
    reason: 'فصل الشؤون المالية عن قفل محاضر الامتحانات.',
  },
  {
    gateA: 'finance_assess_collect',
    gateB: 'admissions_id',
    reason: 'فصل التحصيل المالي عن القبول وإصدار الأرقام الجامعية.',
  },
  {
    gateA: 'finance_assess_collect',
    gateB: 'alumni_qr_issue',
    reason: 'فصل التحصيل المالي عن إصدار شهادات التخرج بختم QR.',
  },
  {
    gateA: 'finance_holds_clearance',
    gateB: 'alumni_qr_issue',
    reason: 'فصل براءة الذمة المالية عن ختم التخرج وإصدار الشهادة.',
  },
  {
    gateA: 'finance_holds_clearance',
    gateB: 'dept_enrollment_seal',
    reason: 'فصل القيود المالية عن الاعتماد الأكاديمي للقيد.',
  },
  {
    gateA: 'admissions_id',
    gateB: 'grades_exams_seal',
    reason: 'فصل المسجل العام (القبول والتخرج) عن قفل محاضر الدرجات (الدراسة والامتحانات).',
  },
  {
    gateA: 'quality_audit_eval',
    gateB: 'grades_entry_submit',
    reason: 'استقلالية مكتب الجودة: لا يجوز لمن يقيّم الأداء ويدقق الجودة أن يرصد درجات الطلبة.',
  },
  {
    gateA: 'quality_audit_eval',
    gateB: 'grades_exams_seal',
    reason: 'استقلالية مكتب الجودة عن قفل محاضر الامتحانات.',
  },
  {
    gateA: 'quality_audit_eval',
    gateB: 'finance_assess_collect',
    reason: 'فصل التدقيق وضمان الجودة عن التحصيل المالي والخزينة.',
  },
  {
    gateA: 'quality_audit_eval',
    gateB: 'admissions_id',
    reason: 'فصل التدقيق وضمان الجودة عن القبول وإصدار الوثائق.',
  },
];

export interface RbacSodConflictResult {
  conflict: boolean;
  reason?: string;
  conflictingGate?: RbacGateId;
}

export interface RbacSodViolation {
  role: PortalRole;
  gateId: RbacGateId;
  reason: string;
}

const FINANCE_ONLY_GATES: RbacGateId[] = ['finance_assess_collect', 'finance_holds_clearance'];

export function checkRbacGateConflict(
  matrix: Record<PortalRole, Record<RbacGateId, boolean>>,
  role: PortalRole,
  gateId: RbacGateId,
  targetValue: boolean,
): RbacSodConflictResult {
  if (!targetValue) {
    return { conflict: false };
  }
  if (role === PortalRole.Admin && gateId !== 'rbac_audit_admin') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): دور مدير النظم مخصص للحوكمة والأمان فقط ولا يمارس بوابات تشغيلية.',
    };
  }
  if (role !== PortalRole.Admin && gateId === 'rbac_audit_admin') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): بوابة الحوكمة وإدارة الصلاحيات محصورة بدور مدير النظم فقط.',
    };
  }
  if (role === PortalRole.Student && gateId !== 'course_register') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): دور الطالب مقصور على بوابة التسجيل الفصلي ولا يُمنح صلاحيات إدارية أو أكاديمية.',
    };
  }
  if (role !== PortalRole.Student && gateId === 'course_register') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): بوابة التسجيل الفصلي مخصصة لحسابات الطلبة فقط.',
    };
  }
  if (role === PortalRole.Finance && !FINANCE_ONLY_GATES.includes(gateId)) {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): موظف المالية مقيد ببوابات الفواتير والحوالات وبراءة الذمة المالية فقط.',
    };
  }
  if (role !== PortalRole.Finance && FINANCE_ONLY_GATES.includes(gateId)) {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): البوابات المالية وبراءة الذمة محصورة بموظف الشؤون المالية منعاً لتضارب الاختصاص.',
    };
  }
  if (role === PortalRole.QualityAssurance && gateId !== 'quality_audit_eval') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): مكتب الجودة وتقييم الأداء مستقل رقابياً ولا يمارس صلاحيات الرصد أو الاعتماد التشغيلي أو التحصيل المالي.',
    };
  }
  if (role !== PortalRole.QualityAssurance && gateId === 'quality_audit_eval') {
    return {
      conflict: true,
      reason: 'فصل المهام (SoD): بوابة التدقيق وضمان الجودة وتقييم الأداء محصورة بمكتب الجودة المستقل منعاً لتضارب المصالح.',
    };
  }

  const roleGates = matrix[role];
  if (roleGates) {
    for (const pair of SOD_INCOMPATIBLE_GATE_PAIRS) {
      if (pair.gateA === gateId && roleGates[pair.gateB]) {
        return { conflict: true, reason: pair.reason, conflictingGate: pair.gateB };
      }
      if (pair.gateB === gateId && roleGates[pair.gateA]) {
        return { conflict: true, reason: pair.reason, conflictingGate: pair.gateA };
      }
    }
  }

  return { conflict: false };
}

export function auditRbacMatrixConflicts(
  matrix: Record<PortalRole, Record<RbacGateId, boolean>>,
): RbacSodViolation[] {
  const violations: RbacSodViolation[] = [];
  const seen = new Set<string>();
  (Object.values(PortalRole) as PortalRole[]).forEach((role) => {
    RBAC_GATES.forEach((gate) => {
      if (!matrix[role]?.[gate.id]) return;
      const res = checkRbacGateConflict(matrix, role, gate.id, true);
      if (res.conflict && res.reason) {
        const key = `${role}:${gate.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          violations.push({ role, gateId: gate.id, reason: res.reason });
        }
      }
    });
  });
  return violations;
}

export function sanitizeRbacMatrix(
  matrix: Record<PortalRole, Record<RbacGateId, boolean>>,
): Record<PortalRole, Record<RbacGateId, boolean>> {
  const clean = {} as Record<PortalRole, Record<RbacGateId, boolean>>;
  (Object.values(PortalRole) as PortalRole[]).forEach((role) => {
    if (role === PortalRole.Admin) {
      clean[role] = { ...INITIAL_RBAC_MATRIX[PortalRole.Admin] };
      return;
    }
    const roleState = { ...INITIAL_RBAC_MATRIX[role] };
    RBAC_GATES.forEach((g) => {
      roleState[g.id] = false;
    });
    RBAC_GATES.forEach((g) => {
      if (!matrix[role]?.[g.id]) return;
      const check = checkRbacGateConflict(cleanWithRole(clean, role, roleState), role, g.id, true);
      if (!check.conflict) {
        roleState[g.id] = true;
      }
    });
    clean[role] = roleState;
  });
  return clean;
}

function cleanWithRole(
  clean: Record<PortalRole, Record<RbacGateId, boolean>>,
  role: PortalRole,
  roleState: Record<RbacGateId, boolean>,
): Record<PortalRole, Record<RbacGateId, boolean>> {
  return { ...clean, [role]: roleState };
}

export interface ParsedScheduleSlot {
  day: string;
  startMinutes: number;
  endMinutes: number;
}

export function parseScheduleSlot(scheduleStr: string): ParsedScheduleSlot | null {
  const normalized = scheduleStr.trim().replace(/\s+/g, ' ');
  if (!normalized) return null;
  const dayMatch = normalized.match(/^(السبت|الأحد|الإثنين|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة)/);
  if (!dayMatch) return null;
  const day = dayMatch[1] === 'الاثنين' ? 'الإثنين' : dayMatch[1];
  const timeMatches = [...normalized.matchAll(/(\d{1,2}):(\d{2})/g)];
  if (timeMatches.length === 0) return null;
  const startMinutes = Number(timeMatches[0][1]) * 60 + Number(timeMatches[0][2]);
  const endMinutes =
    timeMatches.length >= 2
      ? Number(timeMatches[1][1]) * 60 + Number(timeMatches[1][2])
      : startMinutes + 120;
  return {
    day,
    startMinutes,
    endMinutes: endMinutes > startMinutes ? endMinutes : startMinutes + 120,
  };
}

export function schedulesOverlap(scheduleA: string, scheduleB: string): boolean {
  const normA = scheduleA.trim().replace(/\s+/g, ' ');
  const normB = scheduleB.trim().replace(/\s+/g, ' ');
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  const slotA = parseScheduleSlot(normA);
  const slotB = parseScheduleSlot(normB);
  if (!slotA || !slotB) return false;
  if (slotA.day !== slotB.day) return false;
  return slotA.startMinutes < slotB.endMinutes && slotB.startMinutes < slotA.endMinutes;
}


