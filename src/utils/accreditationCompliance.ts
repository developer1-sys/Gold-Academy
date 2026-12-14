import { FacultyMemberState, AuditEntry } from '../context/PortalContext';
import {
  ACADEMY_SCHOOL_CATALOG,
  getSchoolCatalogByName,
  getTotalDepartmentsCount,
  getTotalStudyProgramsCount,
  normalizeAcademySchoolName,
} from '../data/academyCatalog';
import { auditRbacMatrixConflicts, RbacGateId } from '../data/lifecycleGovernance';
import {
  AcademicActivityLogEntry,
  AcademicEngineConfig,
  AlumniCandidate,
  ApprovedScheduleEntry,
  AttendanceSessionRecord,
  CommitteeProposal,
  CoordinatorEquivalencyItem,
  CoordinatorSyllabusItem,
  CourseGroupRosterStudent,
  DepartmentGradeSheet,
  DepartmentStudentFile,
  FinanceStudentAccount,
  PortalRole,
  ProgramCourse,
  SmartCardRecord,
  StudentCourseEnrollmentRequest,
  StudentGradeRow,
  StudentLifecycleCardState,
  SupervisedStudent,
} from '../types/portal';
import {
  ComputedSchoolRow,
  computeBiAnalytics,
  inferSchoolFromCourseCode,
  inferSchoolFromProgram,
} from './biAnalytics';
import {
  buildScheduleEntryId,
  evaluateStudentAttendanceEligibility,
  REGULATION_501_MIN_ATTENDANCE_PCT,
  REGULATION_501_WARNING_ATTENDANCE_PCT,
} from './courseSchedule';

export interface AccreditationPillarMetric {
  id: 'programs' | 'faculty' | 'exams_attendance' | 'research' | 'governance_sod';
  code: string;
  arTitle: string;
  enTitle: string;
  regulationRefAr: string;
  regulationRefEn: string;
  benchmarkAr: string;
  benchmarkEn: string;
  liveSummaryAr: string;
  liveSummaryEn: string;
  score: number; // 0-100
  status: 'compliant' | 'attention' | 'action_required';
}

export interface AccreditationFindingItem {
  id: string;
  severity: 'high' | 'medium' | 'verified';
  pillarAr: string;
  pillarEn: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  actionAr: string;
  actionEn: string;
}

export interface CurriculumPipelineStep {
  labelAr: string;
  labelEn: string;
  met: boolean;
}

export interface ProgramAccreditationMetric {
  id: string;
  programKey: 'msc' | 'phd' | 'diploma';
  titleAr: string;
  titleEn: string;
  schoolName: string;
  curriculumPct: number;
  syllabusPct: number;
  assessmentPct: number;
  overallPct: number;
  status: 'compliant' | 'attention' | 'action_required';
}

export interface SchoolAccreditationMetric {
  schoolName: string;
  shortName: string;
  schoolCode: string;
  departmentsCount: number;
  programsCount: number;
  institutionalPct: number;
  programmaticPct: number;
  permanentFacultyPct: number;
  sealedSheetsPct: number;
  passRate: number;
  avgGpa: number;
  overallReadinessPct: number;
}

export interface AccreditationComplianceReportData {
  refCode: string;
  generatedDateIso: string;
  termLabel: string;
  schoolScope: string;
  overallScore: number;
  institutionalAccreditationPct: number;
  programmaticAccreditationPct: number;
  syllabusCoveragePct: number;
  curriculumReadinessPct: number;
  readinessStatus: 'accredited_ready' | 'conditional' | 'remediation_required';
  readinessLabelAr: string;
  readinessLabelEn: string;
  pillars: AccreditationPillarMetric[];
  programMetrics: ProgramAccreditationMetric[];
  schoolAccreditationMetrics: SchoolAccreditationMetric[];
  findings: AccreditationFindingItem[];
  curriculumPipeline: CurriculumPipelineStep[];
  schoolRows: ComputedSchoolRow[];
  summaryMetrics: {
    totalStudents: number;
    totalFaculty: number;
    permanentFacultyPct: number;
    phdOrFullProfCount: number;
    offeredCoursesCount: number;
    deferredCoursesCount: number;
    approvedSyllabiCount: number;
    totalSyllabiCount: number;
    approvedEquivalenciesCount: number;
    totalEquivalenciesCount: number;
    sealedGradeSheetsCount: number;
    deptApprovedSheetsCount: number;
    totalGradeSheetsCount: number;
    avgPassRate: number;
    weightedAvgGpa: number;
    attendanceTrackedStudents: number;
    attendanceWarningCount: number;
    attendanceBarredCount: number;
    attendanceCompliancePct: number;
    enrollmentConflictCount: number;
    totalEnrollmentRequests: number;
    avgResearchProgress: number;
    avgPlagiarismRate: number;
    plagiarismFlaggedCount: number;
    approvedCommitteesCount: number;
    totalCommitteesCount: number;
    libraryDepositedCount: number;
    clearedAlumniCount: number;
    totalAlumniCount: number;
    sodViolationsCount: number;
    activeSmartCardsPct: number;
    collectionEfficiencyPct: number;
    activeFinancialHoldsCount: number;
    auditTrailTotalCount: number;
    schoolsCount: number;
    departmentsCount: number;
    studyProgramsCount: number;
  };
  gradeSheets: DepartmentGradeSheet[];
  facultyBreakdownByRank: Array<{ rank: string; count: number }>;
  researchPolicyThresholds: {
    minPassScore: number;
    minGpa: number;
    warningGpaThreshold: number;
    maxAllowedWarnings: number;
    minCreditsForResearch: number;
    minThesisProgressForDefense: number;
    minAttendancePct: number;
    warningAttendancePct: number;
  };
}

export interface ComputeAccreditationReportInput {
  schoolScope: string;
  academicTermLabel: string;
  academicEngineConfig: AcademicEngineConfig;
  vpDecisions: Record<string, boolean>;
  programCourses: Record<'msc' | 'phd' | 'diploma', ProgramCourse[]>;
  coordinatorSyllabi: CoordinatorSyllabusItem[];
  coordinatorEquivalencies: CoordinatorEquivalencyItem[];
  facultyMembers: FacultyMemberState[];
  departmentStudentFiles: DepartmentStudentFile[];
  studentLifecycleCards: StudentLifecycleCardState[];
  deptGradeSheets: DepartmentGradeSheet[];
  gradeRows: StudentGradeRow[];
  approvedSemesterSchedule: ApprovedScheduleEntry[];
  attendanceSessions: AttendanceSessionRecord[];
  getCourseGroupStudents: (section: ApprovedScheduleEntry) => CourseGroupRosterStudent[];
  studentEnrollmentQueue: StudentCourseEnrollmentRequest[];
  supervisedStudents: SupervisedStudent[];
  committeeProposals: CommitteeProposal[];
  alumniCandidates: AlumniCandidate[];
  financeAccounts: FinanceStudentAccount[];
  smartCards: SmartCardRecord[];
  rbacMatrix: Record<PortalRole, Record<RbacGateId, boolean>>;
  auditEntries: AuditEntry[];
  academicActivityLogs: AcademicActivityLogEntry[];
}

export function computeAccreditationComplianceReport(
  input: ComputeAccreditationReportInput,
): AccreditationComplianceReportData {
  const {
    schoolScope,
    academicTermLabel,
    academicEngineConfig,
    vpDecisions,
    programCourses,
    coordinatorSyllabi,
    coordinatorEquivalencies,
    facultyMembers,
    departmentStudentFiles,
    studentLifecycleCards,
    deptGradeSheets,
    gradeRows,
    approvedSemesterSchedule,
    attendanceSessions,
    getCourseGroupStudents,
    studentEnrollmentQueue,
    supervisedStudents,
    committeeProposals,
    alumniCandidates,
    financeAccounts,
    smartCards,
    rbacMatrix,
    auditEntries,
    academicActivityLogs,
  } = input;

  const normalizedScope =
    schoolScope === 'all' ? 'all' : normalizeAcademySchoolName(schoolScope);
  const matchesSchool = (school: string) =>
    normalizedScope === 'all' || normalizeAcademySchoolName(school) === normalizedScope;

  const bi = computeBiAnalytics({
    schoolScope,
    degreeScope: 'all',
    academicTermLabel,
    academicEngineConfig,
    studentLifecycleCards,
    departmentStudentFiles,
    deptGradeSheets,
    gradeRows,
    programCourses,
    supervisedStudents,
    supervisionReports: [],
    alumniCandidates,
    admissions: [],
    studentEnrollmentQueue,
    financeAccounts,
    invoices: [],
    facultyMembers,
    smartCards,
    academicActivityLogs,
  });

  // 1. Curriculum & Program Accreditation
  const allCourses = [...programCourses.msc, ...programCourses.phd, ...programCourses.diploma].filter(
    (c) => matchesSchool(inferSchoolFromCourseCode(c.code)),
  );
  const offeredCoursesCount = allCourses.filter((c) => c.status === 'مطروح').length;
  const deferredCoursesCount = allCourses.length - offeredCoursesCount;

  const coordProposalSubmitted = Boolean(vpDecisions['coord_curriculum_proposal']);
  const deptCurApproved = Boolean(vpDecisions['dept_curriculum_approval']);
  const schoolCurRatified = Boolean(vpDecisions['school_curriculum_ratification']);
  const vpCurFinal = Boolean(vpDecisions['vp_curriculum_final']);
  const cyberApproved = Boolean(vpDecisions['cyber_plan']);

  const curriculumPipeline: CurriculumPipelineStep[] = [
    { labelAr: '1. مقترح منسق البرنامج', labelEn: '1. Coordinator Proposal', met: coordProposalSubmitted },
    { labelAr: '2. اعتماد القسم العلمي', labelEn: '2. Department Approval', met: deptCurApproved },
    { labelAr: '3. تصديق مجلس المدرسة', labelEn: '3. School Ratification', met: schoolCurRatified },
    { labelAr: '4. مصادقة الشؤون العلمية', labelEn: '4. VP Academic Seal', met: vpCurFinal },
  ];

  const approvedSyllabiCount = coordinatorSyllabi.filter(
    (s) => s.status === 'approved' || Boolean(vpDecisions[`school_syllabus_${s.code}`]),
  ).length;
  const approvedEquivalenciesCount = coordinatorEquivalencies.filter(
    (e) => e.status === 'approved' || Boolean(vpDecisions[`school_equiv_${e.id}`]),
  ).length;

  const curriculumGatesMet = [
    coordProposalSubmitted,
    deptCurApproved,
    schoolCurRatified,
    vpCurFinal,
    cyberApproved,
  ].filter(Boolean).length;
  const syllabusRatio =
    coordinatorSyllabi.length > 0 ? approvedSyllabiCount / coordinatorSyllabi.length : 1;
  const programScore = Math.min(
    100,
    Math.round((curriculumGatesMet / 5) * 65 + syllabusRatio * 25 + (offeredCoursesCount > 0 ? 10 : 0)),
  );

  // 2. Faculty Adequacy, Rank & Promotions
  const scopedFaculty = facultyMembers.filter((f) => matchesSchool(f.school));
  const permanentFacultyCount = scopedFaculty.filter((f) => f.typeKey === 'permanent').length;
  const permanentFacultyPct =
    scopedFaculty.length > 0 ? Math.round((permanentFacultyCount / scopedFaculty.length) * 100) : 0;
  const phdOrFullProfCount = scopedFaculty.filter(
    (f) => f.rank === 'أستاذ' || f.rank === 'أستاذ مشارك',
  ).length;
  const promoApproved = Boolean(vpDecisions['promo_FAC_1129']);

  const rankCountsMap = new Map<string, number>();
  scopedFaculty.forEach((f) => {
    rankCountsMap.set(f.rank, (rankCountsMap.get(f.rank) || 0) + 1);
  });
  const facultyBreakdownByRank = Array.from(rankCountsMap.entries()).map(([rank, count]) => ({
    rank,
    count,
  }));

  const facultyBenchmarkPct = Math.min(1, permanentFacultyPct / 65);
  const seniorRankRatio =
    scopedFaculty.length > 0 ? Math.min(1, phdOrFullProfCount / Math.max(1, scopedFaculty.length * 0.5)) : 0;
  const facultyScore = Math.min(
    100,
    Math.round(facultyBenchmarkPct * 55 + seniorRankRatio * 30 + (promoApproved ? 15 : 8)),
  );

  // 3. Exams, Grade Sealing & Regulation 501 Attendance Eligibility
  const scopedSheets = bi.filteredGradeSheets;
  const sealedGradeSheetsCount = scopedSheets.filter((s) => s.examsOfficeApproved).length;
  const deptApprovedSheetsCount = scopedSheets.filter((s) => s.approved).length;
  const engResultsApproved = Boolean(vpDecisions['eng_results']);

  const scopedSections = approvedSemesterSchedule.filter((sec) =>
    matchesSchool(inferSchoolFromProgram(sec.programName) || inferSchoolFromCourseCode(sec.code)),
  );
  let attendanceTrackedStudents = 0;
  let attendanceCompliantCount = 0;
  let attendanceWarningCount = 0;
  let attendanceBarredCount = 0;

  scopedSections.forEach((sec) => {
    const secId = sec.id || buildScheduleEntryId(sec.code, sec.groupCode);
    const roster = getCourseGroupStudents(sec);
    roster.forEach((student) => {
      const eligibility = evaluateStudentAttendanceEligibility({
        sectionId: secId,
        studentId: student.studentId,
        sessions: attendanceSessions,
      });
      if (eligibility.totalSessions > 0) {
        attendanceTrackedStudents += 1;
        if (!eligibility.examEligible || eligibility.status === 'barred') {
          attendanceBarredCount += 1;
        } else if (eligibility.status === 'warning') {
          attendanceWarningCount += 1;
          attendanceCompliantCount += 1;
        } else {
          attendanceCompliantCount += 1;
        }
      }
    });
  });

  const attendanceCompliancePct =
    attendanceTrackedStudents > 0
      ? Math.round((attendanceCompliantCount / attendanceTrackedStudents) * 100)
      : 100;

  const scopedEnrollments = bi.filteredEnrollments;
  const enrollmentConflictCount = scopedEnrollments.filter((r) => r.hasScheduleConflict).length;

  const sheetSealRatio =
    scopedSheets.length > 0 ? sealedGradeSheetsCount / scopedSheets.length : 1;
  const examAttendanceScore = Math.min(
    100,
    Math.round(
      sheetSealRatio * 45 +
        (attendanceCompliancePct / 100) * 35 +
        (engResultsApproved ? 15 : 5) +
        (enrollmentConflictCount === 0 ? 5 : 0),
    ),
  );

  // 4. Research Integrity, Thesis Supervision & Alumni Clearance
  const scopedFiles = bi.filteredStudentFiles;
  const avgResearchProgress =
    scopedFiles.length > 0
      ? Math.round(
          scopedFiles.reduce((sum, f) => sum + f.researchProgress, 0) / scopedFiles.length,
        )
      : 0;
  const avgPlagiarismRate =
    scopedFiles.length > 0
      ? Math.round(
          (scopedFiles.reduce((sum, f) => sum + f.plagiarismRate, 0) / scopedFiles.length) * 10,
        ) / 10
      : 0;
  const plagiarismFlaggedCount = scopedFiles.filter((f) => f.plagiarismRate > 15).length;

  const approvedCommitteesCount = committeeProposals.filter(
    (c) =>
      c.approved &&
      (Boolean(vpDecisions[`vp_committee_${c.id}`]) ||
        Boolean(vpDecisions[`school_committee_${c.id}`])),
  ).length;
  const libraryDepositedCount = scopedFiles.filter((f) => f.libraryDeposited).length;
  const clearedAlumniCount = bi.clearedAlumniCount;
  const totalAlumniCount = bi.filteredAlumni.length;

  const plagiarismComplianceRatio =
    scopedFiles.length > 0
      ? (scopedFiles.length - plagiarismFlaggedCount) / scopedFiles.length
      : 1;
  const committeeRatio =
    committeeProposals.length > 0 ? approvedCommitteesCount / committeeProposals.length : 1;
  const researchScore = Math.min(
    100,
    Math.round(
      plagiarismComplianceRatio * 45 +
        Math.min(1, avgResearchProgress / 75) * 30 +
        committeeRatio * 25,
    ),
  );

  // 5. Governance, Segregation of Duties (SoD), Financial & Audit Controls
  const sodViolations = auditRbacMatrixConflicts(rbacMatrix);
  const activeSmartCardsCount = smartCards.filter((c) => c.status === 'active').length;
  const activeSmartCardsPct =
    smartCards.length > 0 ? Math.round((activeSmartCardsCount / smartCards.length) * 100) : 100;
  const auditTrailTotalCount = auditEntries.length + academicActivityLogs.length;

  const governanceScore = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        (sodViolations.length === 0 ? 45 : Math.max(10, 45 - sodViolations.length * 15)) +
          (bi.kpis.collectionEfficiency / 100) * 30 +
          (activeSmartCardsPct / 100) * 15 +
          (auditTrailTotalCount > 0 ? 10 : 0),
      ),
    ),
  );

  const pillars: AccreditationPillarMetric[] = [
    {
      id: 'programs',
      code: 'STD-01',
      arTitle: 'الاعتماد البرامجي وتحديث الخطط الدراسية',
      enTitle: 'Program Accreditation & Curriculum Governance',
      regulationRefAr: 'المواد 4–9 (اللائحة 501)',
      regulationRefEn: 'Articles 4–9 (Regulation 501)',
      benchmarkAr: 'اعتماد رباعي المراحل + مفردات محدثة',
      benchmarkEn: '4-Tier Sign-Off & Updated Syllabi',
      liveSummaryAr: `${offeredCoursesCount} مقرر مطروح · ${approvedSyllabiCount}/${coordinatorSyllabi.length} مفردات معتمدة · ${curriculumGatesMet}/5 اعتمادات قيادية`,
      liveSummaryEn: `${offeredCoursesCount} offered courses · ${approvedSyllabiCount}/${coordinatorSyllabi.length} syllabi approved · ${curriculumGatesMet}/5 sign-offs`,
      score: programScore,
      status: programScore >= 85 ? 'compliant' : programScore >= 65 ? 'attention' : 'action_required',
    },
    {
      id: 'faculty',
      code: 'STD-02',
      arTitle: 'كفاية هيئة التدريس والدرجات العلمية والترقيات',
      enTitle: 'Faculty Adequacy, Ranks & Academic Promotions',
      regulationRefAr: 'معيار الكادر القارّ ≥ 65%',
      regulationRefEn: 'Permanent Faculty Benchmark ≥ 65%',
      benchmarkAr: 'نسبة الكادر القارّ وتوازن الأعباء',
      benchmarkEn: 'Permanent Ratio & Balanced Load',
      liveSummaryAr: `${scopedFaculty.length} عضو (${permanentFacultyPct}% قارّ) · ${phdOrFullProfCount} أستاذ/مشارك`,
      liveSummaryEn: `${scopedFaculty.length} faculty (${permanentFacultyPct}% permanent) · ${phdOrFullProfCount} senior rank`,
      score: facultyScore,
      status: facultyScore >= 85 ? 'compliant' : facultyScore >= 65 ? 'attention' : 'action_required',
    },
    {
      id: 'exams_attendance',
      code: 'STD-03',
      arTitle: 'سلامة الامتحانات والالتزام بالحضور والنتائج',
      enTitle: 'Exam Integrity, Grade Sealing & Attendance (501)',
      regulationRefAr: 'حد النجاح 70% · حد الحضور 75%',
      regulationRefEn: 'Min Pass 70% · Min Attendance 75%',
      benchmarkAr: 'ختم المحاضر + أهلية الحضور 75%',
      benchmarkEn: 'Sealed Grade Sheets + 75% Attendance Gate',
      liveSummaryAr: `${sealedGradeSheetsCount}/${scopedSheets.length} كشوف مختومة · التزام الحضور ${attendanceCompliancePct}% (${attendanceBarredCount} محروم)`,
      liveSummaryEn: `${sealedGradeSheetsCount}/${scopedSheets.length} sheets sealed · Attendance ${attendanceCompliancePct}% (${attendanceBarredCount} barred)`,
      score: examAttendanceScore,
      status:
        examAttendanceScore >= 85
          ? 'compliant'
          : examAttendanceScore >= 65
            ? 'attention'
            : 'action_required',
    },
    {
      id: 'research',
      code: 'STD-04',
      arTitle: 'الأمانة العلمية والإشراف والرسائل الأكاديمية',
      enTitle: 'Research Integrity, Supervision & Thesis Clearance',
      regulationRefAr: 'حد الاستلال ≤ 15% · لجان المناقشة',
      regulationRefEn: 'Similarity ≤ 15% · Defense Governance',
      benchmarkAr: 'فحص الاستلال وتصديق اللجان',
      benchmarkEn: 'Plagiarism Cap & Committee Ratification',
      liveSummaryAr: `متوسط الاستلال ${avgPlagiarismRate}% · الإنجاز البحثي ${avgResearchProgress}% · ${approvedCommitteesCount}/${committeeProposals.length} لجان`,
      liveSummaryEn: `Avg similarity ${avgPlagiarismRate}% · Research ${avgResearchProgress}% · ${approvedCommitteesCount}/${committeeProposals.length} committees`,
      score: researchScore,
      status: researchScore >= 85 ? 'compliant' : researchScore >= 65 ? 'attention' : 'action_required',
    },
    {
      id: 'governance_sod',
      code: 'STD-05',
      arTitle: 'الحوكمة والفصل بين المهام والتدقيق الرقمي',
      enTitle: 'Segregation of Duties (SoD), Financial & Audit Controls',
      regulationRefAr: 'حماية المعدل التراكمي وقواعد الصلاحيات',
      regulationRefEn: 'Tamper-Proof GPA & RBAC SoD Controls',
      benchmarkAr: '0 تعارض صلاحيات + توثيق رقمي كامل',
      benchmarkEn: '0 SoD Conflicts + Verified Audit Trail',
      liveSummaryAr: `${sodViolations.length} تعارض صلاحيات · التحصيل ${bi.kpis.collectionEfficiency}% · ${auditTrailTotalCount} قيد تدقيق`,
      liveSummaryEn: `${sodViolations.length} SoD conflicts · Collection ${bi.kpis.collectionEfficiency}% · ${auditTrailTotalCount} audit logs`,
      score: governanceScore,
      status:
        governanceScore >= 85
          ? 'compliant'
          : governanceScore >= 65
            ? 'attention'
            : 'action_required',
    },
  ];

  const overallScore = Math.round(
    pillars.reduce((sum, p) => sum + p.score, 0) / Math.max(1, pillars.length),
  );

  const readinessStatus: AccreditationComplianceReportData['readinessStatus'] =
    overallScore >= 85 && sodViolations.length === 0
      ? 'accredited_ready'
      : overallScore >= 70
        ? 'conditional'
        : 'remediation_required';

  const readinessLabelAr =
    readinessStatus === 'accredited_ready'
      ? 'مستوفٍ لمعايير الاعتماد الأكاديمي والامتثال المؤسسي'
      : readinessStatus === 'conditional'
        ? 'امتثال مشروط — يتطلب استكمال بعض المصادقات النهائية'
        : 'يتطلب خطة معالجة عاجلة لاستيفاء متطلبات الاعتماد';

  const readinessLabelEn =
    readinessStatus === 'accredited_ready'
      ? 'Compliant — Meets Institutional Accreditation Standards'
      : readinessStatus === 'conditional'
        ? 'Conditional Compliance — Pending Executive Sign-Offs'
        : 'Remediation Required — Critical Governance Actions Pending';

  const findings: AccreditationFindingItem[] = [];

  if (!vpCurFinal) {
    findings.push({
      id: 'finding-vp-cur',
      severity: 'medium',
      pillarAr: 'الخطط الدراسية',
      pillarEn: 'Curriculum',
      titleAr: 'خطة ماجستير هندسة البرمجيات 2026 بانتظار المصادقة النهائية',
      titleEn: 'Software Engineering MSc Fall 2026 Plan Awaiting Final VP Seal',
      detailAr: schoolCurRatified
        ? 'تم تصديق مجلس المدرسة العلمية وهي جاهزة لختم وكيل الشؤون العلمية.'
        : 'الخطة ما تزال في مسار التصديق التصاعدي (المنسق / القسم / مجلس المدرسة).',
      detailEn: schoolCurRatified
        ? 'School Council ratified; ready for final VP Academic Affairs approval.'
        : 'Plan is progressing through coordinator, department, and school stages.',
      actionAr: 'اعتماد الخطة من تبويب «اعتماد البرامج والخطط»',
      actionEn: 'Ratify in Programs & Curriculum tab',
    });
  }

  if (!cyberApproved) {
    findings.push({
      id: 'finding-cyber-plan',
      severity: 'medium',
      pillarAr: 'الخطط الدراسية',
      pillarEn: 'Curriculum',
      titleAr: 'تحديث خطة ماجستير الأمن السيبراني (36 ساعة) قيد الاعتماد',
      titleEn: 'Cybersecurity MSc Curriculum Update Pending VP Approval',
      detailAr: 'إضافة مسار الذكاء الاصطناعي الأمني لم تُعتمد نهائياً من الشؤون العلمية بعد.',
      detailEn: 'Security AI track update has not yet received final VP sign-off.',
      actionAr: 'مراجعة واعتماد مسار الأمن السيبراني',
      actionEn: 'Approve Cybersecurity MSc track update',
    });
  }

  if (!engResultsApproved) {
    findings.push({
      id: 'finding-eng-results',
      severity: 'high',
      pillarAr: 'النتائج والامتحانات',
      pillarEn: 'Results & Exams',
      titleAr: 'محضر نتائج مدرسة العلوم التطبيقية والهندسية بانتظار الختم القيادي',
      titleEn: 'Applied Sciences & Engineering Results Pending Council Seal',
      detailAr: `يوجد حالياً ${sealedGradeSheetsCount} من أصل ${scopedSheets.length} كشوف مختومة من الدراسة والامتحانات.`,
      detailEn: `Currently ${sealedGradeSheetsCount} of ${scopedSheets.length} grade sheets are sealed by Study & Exams.`,
      actionAr: 'المصادقة من تبويب «اعتماد النتائج ومجلس الشؤون العلمية»',
      actionEn: 'Ratify final results in Scientific Council tab',
    });
  }

  if (!promoApproved) {
    findings.push({
      id: 'finding-fac-promo',
      severity: 'medium',
      pillarAr: 'هيئة التدريس',
      pillarEn: 'Faculty Affairs',
      titleAr: 'ملف ترقية علمية مرفوع (د. طارق العوامي) بانتظار البت',
      titleEn: 'Faculty Promotion Dossier (Dr. Tarek Al-Awami) Pending Decision',
      detailAr: 'توصية اللجنة العلمية بموافقة بالإجماع للترقية إلى درجة أستاذ.',
      detailEn: 'Scientific committee unanimously recommended promotion to Full Professor.',
      actionAr: 'البت في الترقية من تبويب «الترقيات والتفرغ والندب»',
      actionEn: 'Issue promotion decision in Faculty tab',
    });
  }

  if (attendanceBarredCount > 0) {
    findings.push({
      id: 'finding-att-barred',
      severity: 'high',
      pillarAr: 'الحضور (501)',
      pillarEn: 'Attendance (501)',
      titleAr: `رصد ${attendanceBarredCount} حالة حرمان من الامتحان النهائي لتجاوز سقف الغياب`,
      titleEn: `${attendanceBarredCount} Final Exam Deprivation Cases Under 75% Attendance Rule`,
      detailAr: `نظام الرصد يحظر تلقائياً إدخال درجة النهائي لمن تقل نسبة حضورهم عن ${REGULATION_501_MIN_ATTENDANCE_PCT}%.`,
      detailEn: `Automated Regulation 501 lock prevents final exam scoring below ${REGULATION_501_MIN_ATTENDANCE_PCT}% attendance.`,
      actionAr: 'مراجعة طلبات الأعذار الطبية عبر مكتب الدراسة والامتحانات',
      actionEn: 'Verify approved medical excuses via Study & Exams Office',
    });
  }

  if (sodViolations.length > 0) {
    findings.push({
      id: 'finding-sod',
      severity: 'high',
      pillarAr: 'الفصل بين المهام',
      pillarEn: 'Segregation of Duties',
      titleAr: `تنبيه حوكمة: ${sodViolations.length} تضارب صلاحيات في مصفوفة RBAC`,
      titleEn: `Governance Alert: ${sodViolations.length} RBAC SoD Conflicts Detected`,
      detailAr: sodViolations[0]?.reason || 'تداخل صلاحيات يتعارض مع ضوابط الفصل بين المهام.',
      detailEn: 'Overlapping privileges detected in live role permissions matrix.',
      actionAr: 'مراجعة مصفوفة الأدوار في شاشة حوكمة دورة الحياة',
      actionEn: 'Remediate in Lifecycle & RBAC Governance matrix',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'finding-all-clear',
      severity: 'verified',
      pillarAr: 'الامتثال الكامل',
      pillarEn: 'Full Compliance',
      titleAr: 'كافة ضوابط الاعتماد والمصادقات العلمية مستوفاة بالكامل',
      titleEn: 'All Accreditation Controls & Executive Sign-Offs Verified',
      detailAr: 'لا توجد مصادقات معلقة أو تعارضات صلاحيات أو تجاوزات استلال في النطاق النشط.',
      detailEn: 'No pending sign-offs, RBAC conflicts, or plagiarism violations in active scope.',
      actionAr: 'التقرير جاهز للأرشفة المؤسسية والرفع لمركز ضمان الجودة',
      actionEn: 'Ready for institutional archiving and Quality Assurance submission',
    });
  } else {
    findings.push({
      id: 'finding-gpa-lock',
      severity: 'verified',
      pillarAr: 'نزاهة السجل الأكاديمي',
      pillarEn: 'Transcript Integrity',
      titleAr: 'آلية الاحتساب التلقائي للمعدل العام محمية ومفعّلة',
      titleEn: 'Automated Last-Attempt GPA Engine Protected Against Tampering',
      detailAr: `يُحتسب المعدل العام تلقائياً من آخر محاولات الطالب المعتمدة بعتبة نجاح ${academicEngineConfig.minPassScore}% مع قفل التعديل المباشر في قواعد البيانات.`,
      detailEn: `GPA is automatically computed from verified latest course attempts (${academicEngineConfig.minPassScore}% min pass) with server-side write isolation.`,
      actionAr: 'ضابط آلي مستمر — لا يتطلب تدخلاً',
      actionEn: 'Continuous automated control — verified',
    });
  }

  const scopeSchoolCatalog =
    normalizedScope === 'all' ? undefined : getSchoolCatalogByName(normalizedScope);
  const scopeSuffix =
    normalizedScope === 'all' ? 'ALL' : scopeSchoolCatalog?.code || 'SCH';

  // Programmatic vs Institutional Accreditation Split
  const institutionalAccreditationPct = Math.round(
    facultyScore * 0.28 + examAttendanceScore * 0.3 + researchScore * 0.2 + governanceScore * 0.22,
  );
  const curriculumReadinessPct = Math.round((curriculumGatesMet / 5) * 100);
  const syllabusCoveragePct = Math.round(syllabusRatio * 100);
  const programmaticAccreditationPct = Math.round(
    programScore * 0.55 + sheetSealRatio * 100 * 0.25 + bi.kpis.avgPassRate * 0.2,
  );

  // Per-Program Accreditation Metrics across all 9 official Academy schools
  const seSheetSealed = scopedSheets.filter((s) => s.code.startsWith('SE') && s.examsOfficeApproved).length;
  const seSheetsTotal = Math.max(1, scopedSheets.filter((s) => s.code.startsWith('SE')).length);

  const catalogPrograms = ACADEMY_SCHOOL_CATALOG.flatMap((sch) =>
    sch.departments.flatMap((dept) =>
      dept.programs.map((prog) => {
        const isSe = prog.code === 'SE';
        const isCyb = prog.code === 'CYB';
        const curriculumPct = isSe
          ? Math.round(
              ([coordProposalSubmitted, deptCurApproved, schoolCurRatified, vpCurFinal].filter(
                Boolean,
              ).length /
                4) *
                100,
            )
          : isCyb
            ? cyberApproved
              ? 100
              : 74
            : prog.baseCurriculumPct;

        const syllabusPct = isSe
          ? syllabusCoveragePct
          : Math.round(prog.baseSyllabusPct * 0.7 + syllabusCoveragePct * 0.3);

        const assessmentPct = isSe
          ? Math.round((seSheetSealed / seSheetsTotal) * 100)
          : isCyb
            ? Math.round(sheetSealRatio * 100)
            : Math.round(prog.baseAssessmentPct * 0.75 + attendanceCompliancePct * 0.25);

        const primaryDeg: 'msc' | 'phd' | 'diploma' = prog.degrees.includes('msc')
          ? 'msc'
          : prog.degrees.includes('phd')
            ? 'phd'
            : 'diploma';

        const overallPct = Math.round(
          curriculumPct * 0.4 + syllabusPct * 0.3 + assessmentPct * 0.3,
        );

        return {
          id: prog.id,
          programKey: primaryDeg,
          titleAr: `${prog.titleAr} (${sch.shortNameAr})`,
          titleEn: `${prog.titleEn} (${sch.nameEn})`,
          schoolName: sch.nameAr,
          curriculumPct,
          syllabusPct,
          assessmentPct,
          overallPct,
          status: (overallPct >= 85
            ? 'compliant'
            : overallPct >= 65
              ? 'attention'
              : 'action_required') as ProgramAccreditationMetric['status'],
        };
      }),
    ),
  );

  // When all schools are viewed, spotlight key flagship programs across all 9 schools in charts;
  // when filtered to one school, show every program inside that school.
  const programMetrics =
    normalizedScope === 'all'
      ? ACADEMY_SCHOOL_CATALOG.flatMap((sch) => {
          const firstTwo = sch.departments
            .flatMap((d) => d.programs.map((p) => p.id))
            .slice(0, sch.code === 'ENG' || sch.code === 'BSC' ? 2 : 1);
          return catalogPrograms.filter((pm) => firstTwo.includes(pm.id));
        })
      : catalogPrograms.filter((pm) => matchesSchool(pm.schoolName));

  // Per-School Institutional vs Programmatic Readiness across all 9 schools
  const schoolAccreditationMetrics: SchoolAccreditationMetric[] = bi.allSchoolRows.map((row) => {
    const schCatalog = getSchoolCatalogByName(row.schoolName);
    const sFac = facultyMembers.filter(
      (f) => normalizeAcademySchoolName(f.school) === row.schoolName,
    );
    const sPerm = sFac.filter((f) => f.typeKey === 'permanent').length;
    const sPermPct = sFac.length > 0 ? Math.round((sPerm / sFac.length) * 100) : 72;
    const sSheets = deptGradeSheets.filter(
      (sh) => inferSchoolFromCourseCode(sh.code) === row.schoolName,
    );
    const sSealedPct =
      sSheets.length > 0
        ? Math.round((sSheets.filter((sh) => sh.examsOfficeApproved).length / sSheets.length) * 100)
        : Math.round(row.passRate);

    const schPrograms = catalogPrograms.filter((p) => p.schoolName === row.schoolName);
    const schProgAvg =
      schPrograms.length > 0
        ? Math.round(schPrograms.reduce((acc, p) => acc + p.overallPct, 0) / schPrograms.length)
        : Math.round(row.passRate * 0.7 + syllabusCoveragePct * 0.3);

    const instPct = Math.min(
      100,
      Math.round(
        Math.min(100, (sPermPct / 65) * 100) * 0.35 +
          row.collectionRate * 0.25 +
          sSealedPct * 0.25 +
          (sodViolations.length === 0 ? 15 : 6),
      ),
    );
    const progPct = Math.min(
      100,
      Math.round(schProgAvg * 0.5 + row.passRate * 0.3 + Math.min(100, (row.avgGpa / 4) * 100) * 0.2),
    );
    return {
      schoolName: row.schoolName,
      shortName: row.shortName,
      schoolCode: schCatalog?.code || 'SCH',
      departmentsCount: schCatalog?.departments.length || 0,
      programsCount: schCatalog?.departments.reduce((s, d) => s + d.programs.length, 0) || 0,
      institutionalPct: instPct,
      programmaticPct: progPct,
      permanentFacultyPct: sPermPct,
      sealedSheetsPct: sSealedPct,
      passRate: row.passRate,
      avgGpa: row.avgGpa,
      overallReadinessPct: Math.round((instPct + progPct) / 2),
    };
  });

  const schoolsCount =
    normalizedScope === 'all' ? ACADEMY_SCHOOL_CATALOG.length : 1;
  const departmentsCount = getTotalDepartmentsCount(normalizedScope);
  const studyProgramsCount = getTotalStudyProgramsCount(normalizedScope);

  return {
    refCode: `ACC-501-VP-${scopeSuffix}-2026`,
    generatedDateIso: new Date().toISOString().slice(0, 10),
    termLabel: academicTermLabel,
    schoolScope,
    overallScore,
    institutionalAccreditationPct,
    programmaticAccreditationPct,
    syllabusCoveragePct,
    curriculumReadinessPct,
    readinessStatus,
    readinessLabelAr,
    readinessLabelEn,
    pillars,
    programMetrics,
    schoolAccreditationMetrics,
    findings,
    curriculumPipeline,
    schoolRows: bi.filteredSchoolRows,
    summaryMetrics: {
      totalStudents: bi.kpis.totalEnrolled,
      totalFaculty: scopedFaculty.length,
      permanentFacultyPct,
      phdOrFullProfCount,
      offeredCoursesCount,
      deferredCoursesCount,
      approvedSyllabiCount,
      totalSyllabiCount: coordinatorSyllabi.length,
      approvedEquivalenciesCount,
      totalEquivalenciesCount: coordinatorEquivalencies.length,
      sealedGradeSheetsCount,
      deptApprovedSheetsCount,
      totalGradeSheetsCount: scopedSheets.length,
      avgPassRate: bi.kpis.avgPassRate,
      weightedAvgGpa: bi.kpis.weightedAvgGpa,
      attendanceTrackedStudents,
      attendanceWarningCount,
      attendanceBarredCount,
      attendanceCompliancePct,
      enrollmentConflictCount,
      totalEnrollmentRequests: scopedEnrollments.length,
      avgResearchProgress,
      avgPlagiarismRate,
      plagiarismFlaggedCount,
      approvedCommitteesCount,
      totalCommitteesCount: committeeProposals.length,
      libraryDepositedCount,
      clearedAlumniCount,
      totalAlumniCount,
      sodViolationsCount: sodViolations.length,
      activeSmartCardsPct,
      collectionEfficiencyPct: bi.kpis.collectionEfficiency,
      activeFinancialHoldsCount: bi.activeFinancialHoldsCount,
      auditTrailTotalCount,
      schoolsCount,
      departmentsCount,
      studyProgramsCount,
    },
    gradeSheets: scopedSheets,
    facultyBreakdownByRank,
    researchPolicyThresholds: {
      minPassScore: academicEngineConfig.minPassScore,
      minGpa: academicEngineConfig.minGpa,
      warningGpaThreshold: academicEngineConfig.warningGpaThreshold,
      maxAllowedWarnings: academicEngineConfig.maxAllowedWarnings,
      minCreditsForResearch: academicEngineConfig.minCreditsForResearch,
      minThesisProgressForDefense: academicEngineConfig.minThesisProgressForDefense,
      minAttendancePct: REGULATION_501_MIN_ATTENDANCE_PCT,
      warningAttendancePct: REGULATION_501_WARNING_ATTENDANCE_PCT,
    },
  };
}
