import { FacultyMemberState } from '../context/PortalContext';
import {
  ACADEMY_SCHOOL_CATALOG,
  normalizeAcademySchoolName,
} from '../data/academyCatalog';
import {
  AcademicActivityLogEntry,
  AcademicEngineConfig,
  AcademicLifecycleStageId,
  AdmissionApplicant,
  AlumniCandidate,
  DepartmentGradeSheet,
  DepartmentStudentFile,
  FinanceStudentAccount,
  InvoiceItem,
  PrintDocKey,
  ProgramCourse,
  SmartCardRecord,
  StudentCourseEnrollmentRequest,
  StudentGradeRow,
  StudentLifecycleCardState,
  SupervisedStudent,
  SupervisionReport,
} from '../types/portal';

export type BiDegreeScope = 'all' | 'msc' | 'phd' | 'diploma';

export interface SchoolBaselineStat {
  schoolName: string;
  shortName: string;
  mscStudents: number;
  phdStudents: number;
  diplomaStudents: number;
  basePassRate: number;
  baseGraduates: number;
  baseTuitionTargetLyd: number;
  baseTuitionCollectedLyd: number;
  avgGpa: number;
  avgResearchProgress: number;
}

export interface ComputedSchoolRow {
  schoolName: string;
  shortName: string;
  mscCount: number;
  phdCount: number;
  diplomaCount: number;
  totalStudents: number;
  passRate: number;
  graduatesCount: number;
  avgGpa: number;
  avgResearchProgress: number;
  facultyCount: number;
  permanentFacultyCount: number;
  collaboratorFacultyCount: number;
  tuitionTargetLyd: number;
  tuitionCollectedLyd: number;
  collectionRate: number;
  holdCount: number;
}

export interface GradeBandStat {
  key: string;
  label: string;
  rangeLabel: string;
  count: number;
  percentage: number;
  tone: 'success' | 'primary' | 'secondary' | 'warning' | 'error';
}

export interface DetailedReportDefinition {
  code: string;
  title: string;
  category: string;
  description: string;
  updatedAt: string;
  printDocKey?: PrintDocKey;
  headers: string[];
  rows: Array<Array<string | number>>;
  summaryMetrics: Array<{ label: string; value: string }>;
}

const SCHOOL_BASELINES: SchoolBaselineStat[] = ACADEMY_SCHOOL_CATALOG.map((sch) => ({
  schoolName: sch.nameAr,
  shortName: sch.shortNameAr,
  mscStudents: sch.baseStudents.msc,
  phdStudents: sch.baseStudents.phd,
  diplomaStudents: sch.baseStudents.diploma,
  basePassRate: sch.basePassRate,
  baseGraduates: sch.baseGraduates,
  baseTuitionTargetLyd: sch.baseTuitionTargetLyd,
  baseTuitionCollectedLyd: sch.baseTuitionCollectedLyd,
  avgGpa: sch.avgGpa,
  avgResearchProgress: sch.avgResearchProgress,
}));

export function inferSchoolFromProgram(programText: string): string {
  const txt = programText.trim();
  if (
    txt.includes('الإدارية') ||
    txt.includes('المالية') ||
    txt.includes('إدارة الأعمال') ||
    txt.includes('المحاسبة') ||
    txt.includes('الاقتصاد') ||
    txt.includes('المصارف') ||
    txt.includes('التسويق')
  ) {
    return 'العلوم الإدارية والمالية';
  }
  if (txt.includes('القانون')) {
    return 'العلوم القانونية';
  }
  if (
    txt.includes('الإستراتيجية') ||
    txt.includes('الدبلوماسية') ||
    txt.includes('السياسية') ||
    txt.includes('الإقليمية') ||
    txt.includes('العلاقات الاقتصادية')
  ) {
    return 'الدراسات الإستراتيجية والدولية';
  }
  if (
    (txt.includes('الطبية') && !txt.includes('الهندسة الطبية')) ||
    txt.includes('الطب الحيوي') ||
    txt.includes('المختبرات') ||
    txt.includes('الأمراض السريرية')
  ) {
    return 'العلوم الطبية';
  }
  if (
    txt.includes('اللغات') ||
    txt.includes('الترجمة') ||
    txt.includes('اللغة العربية') ||
    txt.includes('اللغة الإنجليزية') ||
    txt.includes('اللغة الفرنسية') ||
    txt.includes('اللغة الإيطالية')
  ) {
    return 'اللغات';
  }
  if (
    txt.includes('الإعلام') ||
    txt.includes('الفنون') ||
    txt.includes('الصحافة') ||
    txt.includes('السينما')
  ) {
    return 'الإعلام والفنون';
  }
  if (
    txt.includes('الأساسية') ||
    txt.includes('علوم الحاسوب') ||
    txt.includes('الأمن السيبراني') ||
    txt.includes('الرياضيات') ||
    txt.includes('الفيزياء') ||
    txt.includes('الكيمياء') ||
    txt.includes('علوم الأرض') ||
    txt.includes('علوم الحياة') ||
    txt.includes('البيئية')
  ) {
    return 'العلوم الأساسية';
  }
  if (
    txt.includes('الإنسانية') ||
    txt.includes('التربية') ||
    txt.includes('علم النفس') ||
    txt.includes('التاريخ') ||
    txt.includes('الآثار') ||
    txt.includes('الجغرافيا') ||
    txt.includes('الفلسفة') ||
    txt.includes('الاجتماع') ||
    txt.includes('المعلومات والأرشيف')
  ) {
    return 'العلوم الإنسانية';
  }
  return 'العلوم التطبيقية والهندسية';
}

export function inferDegreeFromText(text: string): 'msc' | 'phd' | 'diploma' {
  if (text.includes('دكتوراه') || text.toLowerCase().includes('phd')) return 'phd';
  if (text.includes('دبلوم') || text.toLowerCase().includes('diploma')) return 'diploma';
  return 'msc';
}

export function inferSchoolFromCourseCode(code: string): string {
  const upper = code.toUpperCase();
  if (
    upper.startsWith('MGT') ||
    upper.startsWith('FIN') ||
    upper.startsWith('ACC') ||
    upper.startsWith('ECO') ||
    upper.startsWith('MKT')
  ) {
    return 'العلوم الإدارية والمالية';
  }
  if (upper.startsWith('LAW') || upper.startsWith('LPB') || upper.startsWith('LPV')) {
    return 'العلوم القانونية';
  }
  if (
    upper.startsWith('STR') ||
    upper.startsWith('POL') ||
    upper.startsWith('DIP') ||
    upper.startsWith('IER')
  ) {
    return 'الدراسات الإستراتيجية والدولية';
  }
  if (upper.startsWith('MED') || upper.startsWith('MLS')) {
    return 'العلوم الطبية';
  }
  if (
    upper.startsWith('LNG') ||
    upper.startsWith('ARB') ||
    upper.startsWith('ENL') ||
    upper.startsWith('FRN') ||
    upper.startsWith('ITL') ||
    upper.startsWith('TRN')
  ) {
    return 'اللغات';
  }
  if (upper.startsWith('MDA') || upper.startsWith('AVF') || upper.startsWith('ART')) {
    return 'الإعلام والفنون';
  }
  if (
    upper.startsWith('CS') ||
    upper.startsWith('CYB') ||
    upper.startsWith('MTH') ||
    upper.startsWith('PHY') ||
    upper.startsWith('CHM') ||
    upper.startsWith('EAR') ||
    upper.startsWith('BIO') ||
    upper.startsWith('ENV')
  ) {
    return 'العلوم الأساسية';
  }
  if (
    upper.startsWith('EDU') ||
    upper.startsWith('HUM') ||
    upper.startsWith('PSY') ||
    upper.startsWith('HIS') ||
    upper.startsWith('ARC') ||
    upper.startsWith('GEO') ||
    upper.startsWith('PHL') ||
    upper.startsWith('SOC') ||
    upper.startsWith('INF')
  ) {
    return 'العلوم الإنسانية';
  }
  return 'العلوم التطبيقية والهندسية';
}

export const STAGE_LABELS_AR: Record<AcademicLifecycleStageId, string> = {
  coursework_in_progress: 'مقررات وامتحانات جارية',
  academic_review_hold: 'تعثر / قيد المراجعة',
  exams_passed_promoted: 'اجتياز معتمد (≥ 70%)',
  research_thesis_stage: 'المرحلة البحثية والرسالة',
  defense_committee_ready: 'جاهز للمناقشة العلمية',
  graduation_cleared: 'متخرج / مستوفي براءة الذمة',
};

export interface BiAnalyticsInput {
  schoolScope: string;
  degreeScope: BiDegreeScope;
  academicTermLabel: string;
  academicEngineConfig: AcademicEngineConfig;
  studentLifecycleCards: StudentLifecycleCardState[];
  departmentStudentFiles: DepartmentStudentFile[];
  deptGradeSheets: DepartmentGradeSheet[];
  gradeRows: StudentGradeRow[];
  programCourses: Record<'msc' | 'phd' | 'diploma', ProgramCourse[]>;
  supervisedStudents: SupervisedStudent[];
  supervisionReports: SupervisionReport[];
  alumniCandidates: AlumniCandidate[];
  admissions: AdmissionApplicant[];
  studentEnrollmentQueue: StudentCourseEnrollmentRequest[];
  financeAccounts: FinanceStudentAccount[];
  invoices: InvoiceItem[];
  facultyMembers: FacultyMemberState[];
  smartCards: SmartCardRecord[];
  academicActivityLogs: AcademicActivityLogEntry[];
}

export function computeBiAnalytics(input: BiAnalyticsInput) {
  const {
    schoolScope,
    degreeScope,
    academicTermLabel,
    academicEngineConfig,
    studentLifecycleCards,
    departmentStudentFiles,
    deptGradeSheets,
    gradeRows,
    programCourses,
    supervisedStudents,
    supervisionReports,
    alumniCandidates,
    admissions,
    studentEnrollmentQueue,
    financeAccounts,
    invoices,
    facultyMembers,
    smartCards,
    academicActivityLogs,
  } = input;

  const normalizedScope =
    schoolScope === 'all' ? 'all' : normalizeAcademySchoolName(schoolScope);
  const matchesSchool = (school: string) =>
    normalizedScope === 'all' || normalizeAcademySchoolName(school) === normalizedScope;
  const matchesDegree = (deg: 'msc' | 'phd' | 'diploma') =>
    degreeScope === 'all' || deg === degreeScope;

  // 1. School Matrix combining baseline institutional cohort + live PortalContext records
  const allSchoolRows: ComputedSchoolRow[] = SCHOOL_BASELINES.map((base) => {
    const schoolCards = studentLifecycleCards.filter(
      (c) => inferSchoolFromProgram(c.programName) === base.schoolName,
    );
    const schoolFiles = departmentStudentFiles.filter(
      (f) => inferSchoolFromProgram(f.programName) === base.schoolName,
    );
    const schoolFaculty = facultyMembers.filter(
      (f) => normalizeAcademySchoolName(f.school) === base.schoolName,
    );
    const schoolFinance = financeAccounts.filter(
      (a) => inferSchoolFromProgram(a.programName) === base.schoolName,
    );

    const liveMsc = schoolCards.filter((c) => c.programKey === 'msc').length;
    const livePhd = schoolCards.filter((c) => c.programKey === 'phd').length;
    const liveDip = schoolCards.filter((c) => c.programKey === 'diploma').length;

    const mscCount = degreeScope === 'all' || degreeScope === 'msc' ? base.mscStudents + liveMsc : 0;
    const phdCount = degreeScope === 'all' || degreeScope === 'phd' ? base.phdStudents + livePhd : 0;
    const diplomaCount =
      degreeScope === 'all' || degreeScope === 'diploma' ? base.diplomaStudents + liveDip : 0;

    const totalStudents = mscCount + phdCount + diplomaCount;
    const totalBase = base.mscStudents + base.phdStudents + base.diplomaStudents;
    const scopeRatio = totalBase > 0 ? totalStudents / totalBase : 1;

    const livePaidLyd = schoolFinance.reduce((s, a) => s + a.amountPaid, 0);
    const liveDueLyd = schoolFinance.reduce((s, a) => s + a.amountDue, 0);
    const tuitionCollectedLyd = Math.round(base.baseTuitionCollectedLyd * scopeRatio + livePaidLyd);
    const tuitionTargetLyd = Math.round(
      base.baseTuitionTargetLyd * scopeRatio + livePaidLyd + liveDueLyd,
    );
    const collectionRate =
      tuitionTargetLyd > 0 ? Math.round((tuitionCollectedLyd / tuitionTargetLyd) * 1000) / 10 : 0;

    const filteredFiles = schoolFiles.filter((f) => matchesDegree(f.programKey));
    const filteredCards = schoolCards.filter((c) => matchesDegree(c.programKey));
    const liveAvgGpa =
      filteredFiles.length > 0
        ? filteredFiles.reduce((s, f) => s + (parseFloat(f.gpa) || 0), 0) / filteredFiles.length
        : base.avgGpa;
    const avgGpa = Math.round((base.avgGpa * 0.8 + liveAvgGpa * 0.2) * 100) / 100;

    const liveResAvg =
      filteredFiles.length > 0
        ? filteredFiles.reduce((s, f) => s + f.researchProgress, 0) / filteredFiles.length
        : base.avgResearchProgress;
    const avgResearchProgress = Math.round(base.avgResearchProgress * 0.75 + liveResAvg * 0.25);

    const holdCount =
      filteredCards.filter((c) => c.currentStage === 'academic_review_hold' || c.maxWarningsExceeded)
        .length + schoolFinance.filter((a) => a.holdActive && matchesDegree(inferDegreeFromText(a.programName))).length;

    const graduatesCount = Math.round(
      base.baseGraduates * scopeRatio +
        filteredCards.filter((c) => c.currentStage === 'graduation_cleared').length,
    );

    const permanentFacultyCount = schoolFaculty.filter((f) => f.typeKey === 'permanent').length;
    const collaboratorFacultyCount = schoolFaculty.filter((f) => f.typeKey === 'collaborator').length;

    return {
      schoolName: base.schoolName,
      shortName: base.shortName,
      mscCount,
      phdCount,
      diplomaCount,
      totalStudents,
      passRate: base.basePassRate,
      graduatesCount,
      avgGpa,
      avgResearchProgress,
      facultyCount: schoolFaculty.length,
      permanentFacultyCount,
      collaboratorFacultyCount,
      tuitionTargetLyd,
      tuitionCollectedLyd,
      collectionRate,
      holdCount,
    };
  });

  const filteredSchoolRows = allSchoolRows.filter((row) => matchesSchool(row.schoolName));

  // 2. Executive KPIs
  const totalEnrolled = filteredSchoolRows.reduce((s, r) => s + r.totalStudents, 0);
  const totalGraduates = filteredSchoolRows.reduce((s, r) => s + r.graduatesCount, 0);
  const avgPassRate =
    filteredSchoolRows.length > 0
      ? Math.round(
          (filteredSchoolRows.reduce((s, r) => s + r.passRate, 0) / filteredSchoolRows.length) * 10,
        ) / 10
      : 0;
  const totalCollectedLyd = filteredSchoolRows.reduce((s, r) => s + r.tuitionCollectedLyd, 0);
  const totalTargetLyd = filteredSchoolRows.reduce((s, r) => s + r.tuitionTargetLyd, 0);
  const collectionEfficiency =
    totalTargetLyd > 0 ? Math.round((totalCollectedLyd / totalTargetLyd) * 1000) / 10 : 0;
  const weightedAvgGpa =
    filteredSchoolRows.length > 0
      ? Math.round(
          (filteredSchoolRows.reduce((s, r) => s + r.avgGpa, 0) / filteredSchoolRows.length) * 100,
        ) / 100
      : 0;

  // 3. Filtered live student lifecycle cards & files
  const filteredCards = studentLifecycleCards.filter((c) => {
    return matchesSchool(inferSchoolFromProgram(c.programName)) && matchesDegree(c.programKey);
  });

  const filteredStudentFiles = departmentStudentFiles.filter((f) => {
    return matchesSchool(inferSchoolFromProgram(f.programName)) && matchesDegree(f.programKey);
  });

  // 4. Academic & Exams statistics (Reg 501)
  const filteredGradeSheets = deptGradeSheets.filter((sheet) => {
    const school = inferSchoolFromCourseCode(sheet.code);
    const deg = sheet.code.includes('-7')
      ? 'phd'
      : sheet.code.includes('-5')
        ? 'diploma'
        : 'msc';
    return matchesSchool(school) && matchesDegree(deg);
  });

  const sealedSheetsCount = filteredGradeSheets.filter((s) => s.examsOfficeApproved).length;
  const deptApprovedOnlyCount = filteredGradeSheets.filter(
    (s) => s.approved && !s.examsOfficeApproved,
  ).length;
  const pendingDeptSheetsCount = filteredGradeSheets.filter((s) => !s.approved).length;

  // Collect all live transcript/exam scores + active gradeRows
  const liveScores: number[] = [];
  filteredStudentFiles.forEach((f) => {
    f.transcript.forEach((t) => {
      if (Number.isFinite(t.score)) liveScores.push(t.score);
    });
  });
  if (matchesSchool('العلوم التطبيقية والهندسية') && (degreeScope === 'all' || degreeScope === 'msc')) {
    gradeRows.forEach((row) => {
      liveScores.push(Math.min(100, Math.max(0, row.coursework + row.finalExam)));
    });
  }

  const totalScoreCount = liveScores.length;
  const passThreshold = academicEngineConfig.minPassScore;
  const bandDefs: Array<{
    key: string;
    label: string;
    rangeLabel: string;
    tone: GradeBandStat['tone'];
    test: (score: number) => boolean;
  }> = [
    { key: 'excellent', label: 'ممتاز (A)', rangeLabel: '85 – 100', tone: 'success', test: (s) => s >= 85 },
    {
      key: 'very_good',
      label: 'جيد جداً (B+ / A-)',
      rangeLabel: '75 – 84',
      tone: 'primary',
      test: (s) => s >= 75 && s < 85,
    },
    {
      key: 'good',
      label: 'جيد (C+ / B)',
      rangeLabel: `${passThreshold} – 74`,
      tone: 'secondary',
      test: (s) => s >= passThreshold && s < 75,
    },
    {
      key: 'marginal',
      label: 'متعثر / دون الحد',
      rangeLabel: `50 – ${Math.max(50, passThreshold - 1)}`,
      tone: 'warning',
      test: (s) => s >= 50 && s < passThreshold,
    },
    {
      key: 'fail_ic',
      label: 'راسب / غير مكمل (IC)',
      rangeLabel: '< 50',
      tone: 'error',
      test: (s) => s < 50,
    },
  ];

  const gradeBands: GradeBandStat[] = bandDefs.map((b) => {
    const count = liveScores.filter(b.test).length;
    return {
      key: b.key,
      label: b.label,
      rangeLabel: b.rangeLabel,
      count,
      percentage: totalScoreCount > 0 ? Math.round((count / totalScoreCount) * 1000) / 10 : 0,
      tone: b.tone,
    };
  });

  const activeWarningsTotal = filteredCards.reduce((s, c) => s + c.warningsCount, 0);
  const studentsWithWarnings = filteredCards.filter((c) => c.warningsCount > 0).length;
  const maxWarningsExceededCount = filteredCards.filter((c) => c.maxWarningsExceeded).length;

  const allProgramCoursesList = (['msc', 'phd', 'diploma'] as const)
    .filter((deg) => matchesDegree(deg))
    .flatMap((deg) =>
      (programCourses[deg] || []).map((course) => ({
        ...course,
        programKey: deg,
        school: inferSchoolFromCourseCode(course.code),
      })),
    )
    .filter((c) => matchesSchool(c.school));

  // 5. Research, Theses & Alumni
  const filteredSupervised = supervisedStudents.filter((st) => {
    return matchesSchool('العلوم التطبيقية والهندسية') && matchesDegree(st.track);
  });

  const filteredAlumni = alumniCandidates.filter((a) => {
    return (
      matchesSchool(inferSchoolFromProgram(a.program)) &&
      matchesDegree(inferDegreeFromText(a.program))
    );
  });

  const avgResearchProgressLive =
    filteredStudentFiles.length > 0
      ? Math.round(
          filteredStudentFiles.reduce((s, f) => s + f.researchProgress, 0) /
            filteredStudentFiles.length,
        )
      : 0;
  const avgPlagiarismRateLive =
    filteredStudentFiles.length > 0
      ? Math.round(
          (filteredStudentFiles.reduce((s, f) => s + f.plagiarismRate, 0) /
            filteredStudentFiles.length) *
            10,
        ) / 10
      : 0;
  const libraryDepositedCount = filteredStudentFiles.filter((f) => f.libraryDeposited).length;
  const clearedAlumniCount = filteredAlumni.filter((a) => a.clearanceComplete).length;
  const issuedCertificatesCount = filteredAlumni.filter((a) => a.certificateIssued).length;

  // 6. Finance & Admissions / Enrollment
  const filteredFinanceAccounts = financeAccounts.filter((acc) => {
    return (
      matchesSchool(inferSchoolFromProgram(acc.programName)) &&
      matchesDegree(inferDegreeFromText(acc.programName))
    );
  });

  const liveFinancePaidLyd = filteredFinanceAccounts.reduce((s, a) => s + a.amountPaid, 0);
  const liveFinanceDueLyd = filteredFinanceAccounts.reduce((s, a) => s + a.amountDue, 0);
  const activeFinancialHoldsCount = filteredFinanceAccounts.filter((a) => a.holdActive).length;
  const pendingTransfersCount = filteredFinanceAccounts.filter(
    (a) => a.paymentStatus === 'pending_transfer',
  ).length;
  const installmentPlansCount = filteredFinanceAccounts.filter(
    (a) => a.paymentStatus === 'installment_plan',
  ).length;
  const paidAccountsCount = filteredFinanceAccounts.filter((a) => a.paymentStatus === 'paid').length;

  const filteredAdmissions = admissions.filter((adm) => {
    return (
      matchesSchool(inferSchoolFromProgram(adm.program)) &&
      matchesDegree(inferDegreeFromText(adm.program))
    );
  });

  const filteredEnrollments = studentEnrollmentQueue.filter((req) => {
    return (
      matchesSchool(inferSchoolFromProgram(req.programName)) &&
      matchesDegree(req.programKey || inferDegreeFromText(req.programName))
    );
  });

  // 7. Faculty Affairs
  const filteredFaculty = facultyMembers.filter((f) => matchesSchool(f.school));
  const permanentFaculty = filteredFaculty.filter((f) => f.typeKey === 'permanent').length;
  const collaboratorFaculty = filteredFaculty.filter((f) => f.typeKey === 'collaborator').length;
  const adminAssignedFaculty = filteredFaculty.filter(
    (f) => f.adminRoleCategory !== 'none',
  ).length;
  const professorRankCount = filteredFaculty.filter((f) => f.rank === 'أستاذ').length;
  const assocProfRankCount = filteredFaculty.filter((f) => f.rank === 'أستاذ مشارك').length;
  const assistProfRankCount = filteredFaculty.filter((f) => f.rank === 'أستاذ مساعد').length;

  // 8. Smart Cards & Governance Logs
  const filteredSmartCards = smartCards.filter((card) => {
    if (normalizedScope === 'all') return true;
    const inferred = inferSchoolFromProgram(card.department + ' ' + card.programOrRank);
    return matchesSchool(inferred);
  });

  // 9. Lifecycle stage counts for live cards
  const lifecycleStageDistribution = (
    [
      'coursework_in_progress',
      'academic_review_hold',
      'exams_passed_promoted',
      'research_thesis_stage',
      'defense_committee_ready',
      'graduation_cleared',
    ] as AcademicLifecycleStageId[]
  ).map((stageId) => {
    const count = filteredCards.filter((c) => c.currentStage === stageId).length;
    return {
      stageId,
      label: STAGE_LABELS_AR[stageId],
      count,
      percentage: filteredCards.length > 0 ? Math.round((count / filteredCards.length) * 100) : 0,
    };
  });

  // 10. Detailed Reports Catalog (8 domain-grounded live reports)
  const reportsCatalog: DetailedReportDefinition[] = [
    {
      code: 'RPT-SCH-01',
      title: 'التقرير الإحصائي المقارن عبر المدارس العلمية والدرجات',
      category: 'الإحصاء المؤسسي',
      description:
        'مقارنة أعداد المقيدين (ماجستير / دكتوراه / دبلوم)، نسب النجاح، متوسط المعدلات، وأعضاء هيئة التدريس والتحصيل المالي.',
      updatedAt: 'مباشر · محدث الآن',
      headers: [
        'المدرسة العلمية',
        'ماجستير',
        'دكتوراه',
        'دبلوم عالي',
        'إجمالي الطلبة',
        'نسبة النجاح %',
        'متوسط GPA',
        'هيئة التدريس',
        'كفاءة التحصيل %',
      ],
      rows: filteredSchoolRows.map((r) => [
        r.schoolName,
        r.mscCount,
        r.phdCount,
        r.diplomaCount,
        r.totalStudents,
        `${r.passRate}%`,
        r.avgGpa.toFixed(2),
        r.facultyCount,
        `${r.collectionRate}%`,
      ]),
      summaryMetrics: [
        { label: 'المدارس المشمولة', value: `${filteredSchoolRows.length}` },
        { label: 'إجمالي المقيدين', value: totalEnrolled.toLocaleString('en-US') },
        { label: 'متوسط النجاح', value: `${avgPassRate}%` },
        { label: 'الفصل / العام', value: academicTermLabel },
      ],
    },
    {
      code: 'RPT-EXM-02',
      title: 'تقرير كشوف الدرجات ومؤشرات الامتحانات (اللائحة 501)',
      category: 'الدراسة والامتحانات',
      description:
        'متابعة حالة اعتماد كشوف الدرجات على مستوى الأستاذ والقسم ومكتب الدراسة والامتحانات، ونسب النجاح والتعثر.',
      updatedAt: 'مباشر · محدث الآن',
      printDocKey: 'progress',
      headers: [
        'رمز المقرر',
        'اسم المقرر',
        'أستاذ المقرر',
        'عدد الطلبة',
        'نسبة النجاح',
        'اعتماد القسم',
        'الختم النهائي (الامتحانات)',
      ],
      rows: filteredGradeSheets.map((s) => [
        s.code,
        s.title,
        s.instructor,
        s.studentCount,
        s.passRate,
        s.approved ? 'معتمد' : 'قيد المراجعة',
        s.examsOfficeApproved ? 'مقفل ومختوم' : 'غير مختوم',
      ]),
      summaryMetrics: [
        { label: 'إجمالي الكشوف', value: `${filteredGradeSheets.length}` },
        { label: 'مختومة نهائياً', value: `${sealedSheetsCount}` },
        { label: 'عتبة النجاح المعتمدة', value: `${academicEngineConfig.minPassScore}%` },
        { label: 'الحد الأقصى للإنذارات', value: `${academicEngineConfig.maxAllowedWarnings}` },
      ],
    },
    {
      code: 'RPT-RES-03',
      title: 'تقرير مسار الرسائل العلمية ونسب الاستلال والإشراف',
      category: 'البحث العلمي والرسائل',
      description:
        'حصر ملفات الباحثين، تقدم الفصول البحثية، نسب الاستلال مقارنة بالحد النظامي، وحالة الإيداع في المكتبة.',
      updatedAt: 'مباشر · محدث الآن',
      printDocKey: 'progress',
      headers: [
        'الرقم الجامعي',
        'اسم الباحث',
        'البرنامج',
        'المشرف العلمي',
        'نسبة التقدم %',
        'نسبة الاستلال %',
        'التقارير الدورية',
        'إيداع المكتبة',
      ],
      rows: filteredStudentFiles.map((f) => [
        f.studentId,
        f.studentName,
        f.programName,
        f.supervisorName,
        `${f.researchProgress}%`,
        `${f.plagiarismRate}%`,
        f.reportsCompleted,
        f.libraryDeposited ? 'مُودَعة' : 'غير مُودَعة',
      ]),
      summaryMetrics: [
        { label: 'ملفات الباحثين', value: `${filteredStudentFiles.length}` },
        { label: 'متوسط التقدم البحثي', value: `${avgResearchProgressLive}%` },
        { label: 'متوسط الاستلال', value: `${avgPlagiarismRateLive}%` },
        { label: 'رسائل مودعة', value: `${libraryDepositedCount}` },
      ],
    },
    {
      code: 'RPT-FIN-04',
      title: 'تقرير التحصيل المالي والرسوم والالتماسات والإيقاف المالي',
      category: 'الشؤون المالية',
      description:
        'تفصيل الفواتير الدراسية، المبالغ المسددة والمتبقية بالدينار الليبي، الحوالات قيد المطابقة، وقيود الإيقاف المالي.',
      updatedAt: 'مباشر · محدث الآن',
      printDocKey: 'receipt',
      headers: [
        'الرقم الجامعي',
        'اسم الطالب',
        'البرنامج',
        'الفاتورة',
        'المسدد (د.ل)',
        'المتبقي (د.ل)',
        'حالة السداد',
        'الإيقاف المالي',
      ],
      rows: filteredFinanceAccounts.map((a) => [
        a.studentId,
        a.studentName,
        a.programName,
        a.invoiceId,
        a.amountPaid.toLocaleString('en-US'),
        a.amountDue.toLocaleString('en-US'),
        a.paymentStatus === 'paid'
          ? 'مسدد بالكامل'
          : a.paymentStatus === 'pending_transfer'
            ? 'حوالة قيد المطابقة'
            : a.paymentStatus === 'installment_plan'
              ? 'خطة تقسيط'
              : 'غير مسدد',
        a.holdActive ? 'إيقاف نشط' : 'مُفرَج عنه',
      ]),
      summaryMetrics: [
        { label: 'الحسابات المرصودة', value: `${filteredFinanceAccounts.length}` },
        { label: 'المحصّل الحي (د.ل)', value: liveFinancePaidLyd.toLocaleString('en-US') },
        { label: 'المستحق (د.ل)', value: liveFinanceDueLyd.toLocaleString('en-US') },
        { label: 'إيقافات نشطة', value: `${activeFinancialHoldsCount}` },
      ],
    },
    {
      code: 'RPT-FAC-05',
      title: 'تقرير الكادر التدريسي والتكليفات الإدارية والأعباء',
      category: 'شؤون أعضاء التدريس',
      description:
        'بيان توزيع أعضاء هيئة التدريس القارّين والمتعاونين حسب الدرجة العلمية والمدرسة والتكليفات الإدارية والأعباء.',
      updatedAt: 'مباشر · محدث الآن',
      headers: [
        'الرمز الأكاديمي',
        'الاسم',
        'الصفة',
        'الدرجة العلمية',
        'المدرسة العلمية',
        'القسم',
        'العبء التدريسي',
        'العبء الإشرافي',
        'الحالة',
      ],
      rows: filteredFaculty.map((f) => [
        f.academicId,
        f.name,
        f.type,
        f.rank,
        f.school,
        f.department,
        f.teachingLoad,
        f.supervisionLoad,
        f.status,
      ]),
      summaryMetrics: [
        { label: 'إجمالي الكادر', value: `${filteredFaculty.length}` },
        { label: 'أعضاء قارّون', value: `${permanentFaculty}` },
        { label: 'متعاونون', value: `${collaboratorFaculty}` },
        { label: 'مكلفون إدارياً', value: `${adminAssignedFaculty}` },
      ],
    },
    {
      code: 'RPT-REG-06',
      title: 'تقرير القبول والتسجيل الفصلي وتعارضات الجداول',
      category: 'التسجيل والقيد',
      description:
        'متابعة طلبات تسجيل المواد الفصلية، اعتماد المشرفين، تعارضات الجداول الزمنية، وحالة اعتماد رؤساء الأقسام.',
      updatedAt: 'مباشر · محدث الآن',
      printDocKey: 'registration',
      headers: [
        'الرقم الجامعي',
        'اسم الطالب',
        'البرنامج',
        'المعدل',
        'المقررات المختارة',
        'توصية المشرف',
        'سلامة الجدول',
        'حالة القسم',
      ],
      rows: filteredEnrollments.map((e) => [
        e.studentId,
        e.studentName,
        e.programName,
        e.gpa,
        e.courses.map((c) => c.code).join('، '),
        e.advisorStatus,
        e.hasScheduleConflict ? 'يوجد تعارض' : 'سليم',
        e.deptStatus === 'approved'
          ? 'معتمد'
          : e.deptStatus === 'returned'
            ? 'مُرجع'
            : 'قيد الانتظار',
      ]),
      summaryMetrics: [
        { label: 'طلبات التسجيل', value: `${filteredEnrollments.length}` },
        { label: 'متقدمو القبول', value: `${filteredAdmissions.length}` },
        {
          label: 'تعارضات مرصودة',
          value: `${filteredEnrollments.filter((e) => e.hasScheduleConflict).length}`,
        },
        {
          label: 'قيد معتمد',
          value: `${filteredEnrollments.filter((e) => e.deptStatus === 'approved').length}`,
        },
      ],
    },
    {
      code: 'RPT-ALU-07',
      title: 'تقرير الخريجين وبراءة الذمة الرباعية وإصدار الإفادات',
      category: 'الخريجون والشهادات',
      description:
        'رصد استيفاء براءة الذمة الرباعية (القسم، المكتبة، المالية، المسجل)، المعدل التراكمي، وإصدار الشهادات الموثقة.',
      updatedAt: 'مباشر · محدث الآن',
      printDocKey: 'certificate',
      headers: [
        'الرقم الجامعي',
        'اسم الخريج',
        'البرنامج',
        'المعدل التراكمي',
        'حالة براءة الذمة',
        'الشهادة / الإفادة',
        'رمز التحقق',
      ],
      rows: filteredAlumni.map((a) => [
        a.studentId,
        a.name,
        a.program,
        a.gpa,
        a.clearanceLabel,
        a.certificateIssued ? 'مُصدَرة وموثقة' : 'قيد الإعداد',
        a.qrCode || '—',
      ]),
      summaryMetrics: [
        { label: 'المرشحون للتخرج', value: `${filteredAlumni.length}` },
        { label: 'مستوفو 4/4', value: `${clearedAlumniCount}` },
        { label: 'شهادات مصدرة', value: `${issuedCertificatesCount}` },
        { label: 'التقارير الإشرافية', value: `${supervisionReports.length}` },
      ],
    },
    {
      code: 'RPT-GOV-08',
      title: 'تقرير حوكمة دورة الحياة وسجل التعديلات الإدارية',
      category: 'الحوكمة والأمن',
      description:
        'سجل البطاقات الذكية، مراحل دورة الحياة الأكاديمية الحية، وآخر التعديلات الإدارية على العتبات واللوائح.',
      updatedAt: 'مباشر · محدث الآن',
      headers: [
        'الرقم الجامعي',
        'الطالب',
        'المرحلة الحالية',
        'المعدل',
        'الساعات المنجزة',
        'الإنذارات',
        'حالة البطاقة الذكية',
        'آخر سبب انتقال',
      ],
      rows: filteredCards.map((c) => [
        c.studentId,
        c.studentName,
        STAGE_LABELS_AR[c.currentStage],
        c.gpa,
        `${c.completedCredits}/${c.requiredCredits}`,
        c.warningsCount,
        c.smartCardStatus === 'active'
          ? 'سارية'
          : c.smartCardStatus === 'suspended'
            ? 'معلقة'
            : c.smartCardStatus === 'expired'
              ? 'منتهية'
              : 'غير مصدرة',
        c.lastTriggerReason,
      ]),
      summaryMetrics: [
        { label: 'البطاقات المتتبعة', value: `${filteredCards.length}` },
        { label: 'إنذارات نشطة', value: `${activeWarningsTotal}` },
        { label: 'البطاقات الذكية', value: `${filteredSmartCards.length}` },
        { label: 'سجل الحوكمة', value: `${academicActivityLogs.length}` },
      ],
    },
    {
      code: 'RPT-ACC-09',
      title: 'تقرير الاعتماد الأكاديمي والامتثال المؤسسي الشامل (وكيل الشؤون العلمية)',
      category: 'الحوكمة والأمن',
      description:
        'تقرير قيادي شامل لمعايير الاعتماد البرامجي، كفاءة هيئة التدريس، ختم المحاضر، التزام الحضور (75%)، النزاهة البحثية، والفصل بين المهام.',
      updatedAt: 'مباشر · جاهز للتصدير PDF',
      printDocKey: 'accreditation_compliance',
      headers: [
        'المدرسة العلمية',
        'إجمالي المقيدين',
        'نسبة النجاح',
        'متوسط المعدل',
        'أعضاء التدريس (قارّ)',
        'التحصيل المالي',
      ],
      rows: filteredSchoolRows.map((row) => [
        row.schoolName,
        row.totalStudents,
        `${row.passRate}%`,
        row.avgGpa.toFixed(2),
        `${row.facultyCount} (${row.permanentFacultyCount})`,
        `${row.collectionRate}%`,
      ]),
      summaryMetrics: [
        { label: 'نطاق المدارس', value: `${filteredSchoolRows.length}` },
        { label: 'إجمالي المقيدين', value: `${totalEnrolled}` },
        { label: 'نسبة النجاح', value: `${avgPassRate}%` },
        { label: 'كشوف مختومة', value: `${sealedSheetsCount}/${filteredGradeSheets.length}` },
      ],
    },
  ];

  return {
    allSchoolRows,
    filteredSchoolRows,
    kpis: {
      totalEnrolled,
      avgPassRate,
      totalGraduates,
      collectionEfficiency,
      totalCollectedLyd,
      totalTargetLyd,
      weightedAvgGpa,
    },
    filteredCards,
    filteredStudentFiles,
    filteredGradeSheets,
    sealedSheetsCount,
    deptApprovedOnlyCount,
    pendingDeptSheetsCount,
    gradeBands,
    totalScoreCount,
    activeWarningsTotal,
    studentsWithWarnings,
    maxWarningsExceededCount,
    allProgramCoursesList,
    filteredSupervised,
    supervisionReportsCount: supervisionReports.length,
    avgResearchProgressLive,
    avgPlagiarismRateLive,
    libraryDepositedCount,
    filteredAlumni,
    clearedAlumniCount,
    issuedCertificatesCount,
    filteredFinanceAccounts,
    liveFinancePaidLyd,
    liveFinanceDueLyd,
    activeFinancialHoldsCount,
    pendingTransfersCount,
    installmentPlansCount,
    paidAccountsCount,
    invoicesCount: invoices.length,
    filteredAdmissions,
    filteredEnrollments,
    filteredFaculty,
    permanentFaculty,
    collaboratorFaculty,
    adminAssignedFaculty,
    professorRankCount,
    assocProfRankCount,
    assistProfRankCount,
    filteredSmartCards,
    lifecycleStageDistribution,
    reportsCatalog,
  };
}
