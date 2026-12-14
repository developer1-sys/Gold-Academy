export enum ScreenId {
  UnifiedLogin = 'unified-login',
  StudentDashboard = 'student-dashboard',
  CourseRegistration = 'course-registration',
  ExamsAndGrades = 'exams-and-grades',
  ThesisAndGraduation = 'thesis-and-graduation',
  FinanceTuitionFees = 'finance-tuition-fees',
  FinanceOfficePortal = 'finance-office-portal',
  ProfessorDashboard = 'professor-dashboard',
  SupervisorPortal = 'supervisor-portal',
  ThesisSupervisionStages = 'thesis-supervision-stages',
  DepartmentSchoolDashboard = 'department-school-dashboard',
  SchoolDashboard = 'school-dashboard',
  DepartmentCourseEnrollment = 'department-course-enrollment',
  ProgramCurriculumManagement = 'program-curriculum-management',
  RegistrarAlumniPortal = 'registrar-alumni-portal',
  AcademicCalendarTerms = 'academic-calendar-terms',
  TranscriptProgressAlumni = 'transcript-progress-alumni',
  PrintingPdfViewer = 'printing-pdf-viewer',
  FacultyAffairsManagement = 'faculty-affairs-management',
  AcademyFacultyAffairs = 'academy-faculty-affairs',
  AlumniManagement = 'alumni-management',
  EnrollmentRenewalPayment = 'enrollment-renewal-payment',
  SmartIdCards = 'smart-id-cards',
  CourseDetails = 'course-details',
  UsersPermissionsAudit = 'users-permissions-audit',
  StudyExamsOffice = 'study-exams-office',
  AcademicActionsNotifications = 'academic-actions-notifications',
  ProgramCoordinatorPortal = 'program-coordinator-portal',
  VicePresidentResearch = 'vice-president-research',
  VicePresidentAcademic = 'vice-president-academic',
  TechnicalSupport = 'technical-support',
  ReportsAnalyticsBI = 'reports-analytics-bi',
  VpLifecycleAnalytics = 'vp-lifecycle-analytics',
  FacultyAssignmentsWorkload = 'faculty-assignments-workload',
  FacultyAffairsPortal = 'faculty-affairs-portal',
  SystemLifecycleGovernance = 'system-lifecycle-governance',
  AttendanceTracking = 'attendance-tracking',
  QualityAssuranceOffice = 'quality-assurance-office',
}

export enum PortalRole {
  Student = 'student',
  Professor = 'professor',
  Supervisor = 'supervisor',
  Coordinator = 'coordinator',
  Department = 'department',
  School = 'school',
  Registrar = 'registrar',
  StudyExams = 'study_exams',
  Finance = 'finance',
  FacultyAffairs = 'faculty_affairs',
  QualityAssurance = 'quality_assurance',
  Leadership = 'leadership',
  Admin = 'admin',
}

export type PrintDocKey =
  | 'transcript'
  | 'certificate'
  | 'receipt'
  | 'registration'
  | 'progress'
  | 'accreditation_compliance';

export interface ElectronicRequest {
  id: string;
  title: string;
  department: string;
  status: 'pending' | 'ready' | 'approved';
  statusLabel: string;
}

export interface CourseInstructorAssignment {
  instructorName: string;
  facultyId?: string;
  evaluationWeight: number;
  roleLabel?: string;
}

export interface OfferedCourse {
  id?: string;
  code: string;
  groupCode?: string;
  name: string;
  credits: number;
  instructor: string;
  instructors?: CourseInstructorAssignment[];
  schedule: string;
  room: string;
  prereqMet: boolean;
  prereqNote: string;
  selected: boolean;
}

export interface TranscriptRecord {
  term: string;
  code: string;
  name: string;
  credits: number;
  score: number;
  letter: string;
  status: string;
}

export interface ExamScheduleItem {
  code: string;
  name: string;
  date: string;
  timeAndRoom: string;
  seatNumber: string;
}

export interface InvoiceFeeLineItem {
  label: string;
  amount: number;
  note?: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  amount: number;
  status: 'unpaid' | 'pending_transfer' | 'paid';
  receiptId?: string;
  term?: string;
  issuedDate?: string;
  dueDate?: string;
  paidDate?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  breakdown?: InvoiceFeeLineItem[];
}

export interface FinancialHold {
  id: string;
  code: string;
  title: string;
  category: 'تجديد قيد' | 'رسوم دراسية' | 'براءة ذمة';
  impact: string;
  amountRequired: number;
  active: boolean;
  clearedAt?: string;
  relatedInvoiceId: string;
}

export interface FinancialLedgerEntry {
  id: string;
  date: string;
  term: string;
  referenceCode: string;
  entryType: 'debit' | 'credit';
  categoryLabel: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface RegistrationApprovalRow {
  studentId: string;
  studentName: string;
  creditsInfo: string;
  gpa: string;
  status: 'pending' | 'approved' | 'returned';
}

export interface StudentGradeRow {
  studentId: string;
  studentName: string;
  coursework: number;
  finalExam: number;
}

export interface SupervisedStudent {
  id: string;
  name: string;
  degree: 'ماجستير' | 'دكتوراه';
  thesisTitle: string;
  progress: number;
  plagiarismRate: number;
  status: string;
  statusVariant: 'warning' | 'success';
  recommendedForDefense: boolean;
  track: 'msc' | 'phd';
}

export interface SupervisionReport {
  id: string;
  title: string;
  date: string;
  progress: number;
  status: string;
  notes?: string;
}

export interface CommitteeProposal {
  id: string;
  studentName: string;
  studentId: string;
  requestType: string;
  committeeDetails: string;
  statusLabel: string;
  approved: boolean;
  actionLabel: string;
}

export interface DepartmentGradeSheet {
  code: string;
  title: string;
  instructor: string;
  studentCount: number;
  passRate: string;
  submittedByProfessor: boolean;
  approved: boolean;
  examsOfficeApproved: boolean;
}

export interface ProgramCourse {
  code: string;
  name: string;
  credits: number;
  type: 'إجباري' | 'اختياري' | 'استدراكي';
  prereq: string;
  instructor: string;
  status: 'مطروح' | 'مؤجل للربيع';
}

export interface AlumniCandidate {
  studentId: string;
  name: string;
  program: string;
  gpa: string;
  clearanceComplete: boolean;
  clearanceLabel: string;
  certificateIssued: boolean;
  qrCode?: string;
}

export interface AdmissionApplicant {
  nationalId: string;
  name: string;
  program: string;
  eligible: boolean;
  eligibilityLabel: string;
  assignedUniversityId?: string;
}

export interface SemesterPhase {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  state: 'closed' | 'open' | 'scheduled';
}

export interface AcademicTermOption {
  id: string;
  year: string;
  label: string;
  statusLabel: string;
}

export interface PortalNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  targetScreen?: ScreenId;
}

export interface ProgramCoordinatorAssignment {
  programKey: 'msc' | 'phd' | 'diploma';
  programName: string;
  coordinatorId: string;
  coordinatorName: string;
  studentCount: number;
  activeCourses: number;
}

export interface CoordinatorSyllabusItem {
  code: string;
  title: string;
  programName: string;
  courseCoordinator: string;
  updatedAt: string;
  status: 'pending' | 'recommended' | 'approved';
}

export interface CoordinatorEquivalencyItem {
  id: string;
  studentId: string;
  studentName: string;
  transferSource: string;
  details: string;
  programName: string;
  status: 'pending' | 'recommended' | 'approved';
}

export interface DepartmentStudentFile {
  studentId: string;
  studentName: string;
  programName: string;
  programKey: 'msc' | 'phd' | 'diploma';
  academicStatus: string;
  completedCredits: number;
  requiredCredits: number;
  gpa: string;
  researchStage: string;
  thesisTitle: string;
  supervisorName: string;
  researchProgress: number;
  plagiarismRate: number;
  reportsCompleted: number;
  libraryDeposited: boolean;
  transcript: TranscriptRecord[];
}

export interface ScheduledCourseSlot {
  code: string;
  groupCode?: string;
  name: string;
  credits: number;
  schedule: string;
  room: string;
  instructor: string;
  instructors?: CourseInstructorAssignment[];
}

export interface ApprovedScheduleEntry {
  id?: string;
  code: string;
  groupCode?: string;
  name: string;
  programKey: 'msc' | 'phd' | 'diploma';
  programName: string;
  credits: number;
  daySlot: string;
  timeRange: string;
  scheduleLabel: string;
  room: string;
  instructor: string;
  instructors?: CourseInstructorAssignment[];
  isMedicalOrFieldTraining?: boolean;
  maxSeats: number;
  baseEnrolled: number;
}

export interface StudentCourseEnrollmentRequest {
  studentId: string;
  studentName: string;
  programKey?: 'msc' | 'phd' | 'diploma';
  programName: string;
  gpa: string;
  advisorStatus: 'معتمد من المشرف' | 'قيد المراجعة';
  courses: ScheduledCourseSlot[];
  hasScheduleConflict: boolean;
  conflictNote: string;
  deptStatus: 'pending' | 'approved' | 'returned';
}

export interface EnrollmentGateStatusItem {
  key: 'calendar' | 'conflict' | 'credits' | 'prereq' | 'finance';
  label: string;
  passed: boolean;
  provisional?: boolean;
  detail: string;
}

export interface EnrollmentGateCheckResult {
  studentId: string;
  passedCount: number;
  totalGates: number;
  academicGatesPassed: boolean;
  fastTrackEligible: boolean;
  strictCompliant: boolean;
  totalCredits: number;
  blockingReasons: string[];
  gates: EnrollmentGateStatusItem[];
}

export interface CoordinatorEnrollmentAlert {
  id: string;
  targetKey: string;
  studentId: string;
  studentName: string;
  programKey: 'msc' | 'phd' | 'diploma';
  programName: string;
  coordinatorId: string;
  coordinatorName: string;
  decision: 'approved' | 'returned';
  coursesSummary: string;
  note?: string;
  timestamp: string;
  acknowledged: boolean;
}

export type AcademicActionSubType =
  | 'partial_withdrawal'
  | 'total_withdrawal'
  | 'file_withdrawal'
  | 'incomplete_ic'
  | 'freeze'
  | 'assignment';

export type AcademicActionStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'submitted';

export interface AcademicActionState {
  id: string;
  category: 'withdrawal' | 'freeze' | 'ic_exam' | 'assignment';
  subType?: AcademicActionSubType;
  studentId?: string;
  studentName?: string;
  programName?: string;
  courseCode?: string;
  title: string;
  date: string;
  attachmentName?: string;
  notes?: string;
  status: AcademicActionStatus;
  statusLabel: string;
  decisionNote?: string;
  reviewedBy?: string;
  lastNotificationMessage?: string;
  lastNotifiedAt?: string;
}

export interface StudentInboxMessage {
  id: string;
  sender: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  actionId?: string;
  studentId?: string;
  statusTag?: string;
}

export interface FinanceStudentAccount {
  studentId: string;
  studentName: string;
  programName: string;
  term: string;
  invoiceId: string;
  credits: number;
  amountDue: number;
  amountPaid: number;
  paymentStatus: 'paid' | 'pending_transfer' | 'unpaid' | 'installment_plan';
  paymentMethod?: string;
  bankReference?: string;
  receiptId?: string;
  holdActive: boolean;
  defermentApproved?: boolean;
  updatedAt: string;
}

export interface SystemUserRecord {
  id: string;
  name: string;
  role: PortalRole;
  department: string;
  email: string;
  active: boolean;
  lastLogin: string;
}

export interface SmartCardRecord {
  cardId: string;
  cardType: 'student' | 'faculty';
  holderId: string;
  holderName: string;
  department: string;
  programOrRank: string;
  status: 'active' | 'suspended' | 'expired';
  qrVersion: number;
  qrToken: string;
  validUntil: string;
  statusReason?: string;
  linkedRecordRef?: string;
  updatedAt?: string;
}

export type AcademicLifecycleStageId =
  | 'coursework_in_progress'
  | 'academic_review_hold'
  | 'exams_passed_promoted'
  | 'research_thesis_stage'
  | 'defense_committee_ready'
  | 'graduation_cleared';

export interface AcademicLifecycleStageDefinition {
  id: AcademicLifecycleStageId;
  order: number;
  title: string;
  shortLabel: string;
  description: string;
  regulationRef: string;
  badgeVariant: 'secondary' | 'warning' | 'success' | 'error';
  icon: string;
}

export type LifecycleTriggerRuleId =
  | 'RULE_IC_FAIL_HOLD'
  | 'RULE_GRADUATION_CLEARED'
  | 'RULE_DEFENSE_ELIGIBLE'
  | 'RULE_RESEARCH_PROMOTE'
  | 'RULE_EXAMS_SEALED_PASS';

export interface AcademicEngineConfig {
  maxAllowedWarnings: number;
  warningGpaThreshold: number;
  minPassScore: number;
  minGpa: number;
  minCreditsForResearch: number;
  minResearchProgressForResearch: number;
  minPhdResearchProgress: number;
  minThesisProgressForDefense: number;
}

export type CustomAcademicRuleMetric =
  | 'gpa'
  | 'min_exam_score'
  | 'completed_credits'
  | 'research_progress'
  | 'warnings_count'
  | 'sealed_passed_count';

export type CustomAcademicRuleOperator = '>=' | '>' | '<=' | '<' | '==';

export interface CustomAcademicRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  metric: CustomAcademicRuleMetric;
  operator: CustomAcademicRuleOperator;
  threshold: number;
  programScope: 'all' | 'msc' | 'phd' | 'diploma';
  targetStage: AcademicLifecycleStageId;
  regulationRef: string;
  description?: string;
}

export interface LifecycleTriggerRule {
  id: LifecycleTriggerRuleId;
  priority: number;
  name: string;
  conditionSummary: string;
  regulationRef: string;
  targetStage: AcademicLifecycleStageId;
  enabled: boolean;
  minPassScore: number;
  minGpa: number;
  minCreditsForResearch: number;
  minResearchProgressForResearch: number;
  minThesisProgressForDefense: number;
}

export interface StudentExamGradeSummary {
  courseCode: string;
  courseName: string;
  score: number;
  letter: string;
  passed: boolean;
  sealedByExamsOffice: boolean;
  source: 'sealed_sheet' | 'pending_sheet' | 'transcript' | 'ic_pending';
}

export interface StudentLifecycleTransitionEvent {
  id: string;
  studentId: string;
  studentName: string;
  fromStage: AcademicLifecycleStageId;
  toStage: AcademicLifecycleStageId;
  ruleId: LifecycleTriggerRuleId | 'RULE_MAX_WARNINGS_HOLD' | 'MANUAL_RECHECK' | string;
  ruleName: string;
  triggerReason: string;
  triggeringCourses: string[];
  timestamp: string;
  automated: boolean;
}

export interface StudentLifecycleCardState {
  studentId: string;
  studentName: string;
  programName: string;
  programKey: 'msc' | 'phd' | 'diploma';
  currentStage: AcademicLifecycleStageId;
  previousStage?: AcademicLifecycleStageId;
  gpa: string;
  completedCredits: number;
  requiredCredits: number;
  researchProgress: number;
  warningsCount: number;
  maxWarningsExceeded: boolean;
  libraryDeposited: boolean;
  clearanceComplete: boolean;
  certificateIssued: boolean;
  examSummaries: StudentExamGradeSummary[];
  sealedPassedCount: number;
  sealedFailedCount: number;
  pendingExamCount: number;
  lastTriggeredRuleId?: LifecycleTriggerRuleId | 'RULE_MAX_WARNINGS_HOLD' | string;
  lastTriggerReason: string;
  lastEvaluatedAt: string;
  smartCardStatus?: 'active' | 'suspended' | 'expired';
  smartCardToken?: string;
}

export type AcademicActivityCategory =
  | 'warnings_thresholds'
  | 'engine_parameters'
  | 'custom_rules'
  | 'grades_exams'
  | 'lifecycle_scan'
  | 'rbac_policy';

export interface AcademicActivityLogEntry {
  id: string;
  timestamp: string;
  category: AcademicActivityCategory;
  settingKey: string;
  settingLabel: string;
  targetLabel: string;
  previousValue: string;
  newValue: string;
  summary: string;
  actorName: string;
  actorRole: PortalRole;
  sourceScreen: string;
}

export type FeePolicyCategory =
  | 'ساعات دراسية'
  | 'تجديد قيد'
  | 'خدمات ومكتبة'
  | 'مناقشة وتخرج'
  | 'غرامات وإجراءات';

export type FeeImpositionScope = 'single' | 'program' | 'all';

export interface FeePolicyItem {
  id: string;
  code: string;
  title: string;
  category: FeePolicyCategory;
  programScope: 'all' | 'msc' | 'phd' | 'diploma';
  programLabel: string;
  basis: string;
  amount: number;
  regulationRef: string;
  autoApplyOnEnrollment: boolean;
  active: boolean;
  updatedAt: string;
}

export interface CourseGroupRosterStudent {
  studentId: string;
  studentName: string;
  programName: string;
  enrollmentSource: 'live_registration' | 'enrollment_queue' | 'section_roster';
  enrollmentStatusLabel: string;
}

export interface AttendanceSessionRecord {
  id: string;
  sessionKey: string;
  sectionId: string;
  courseCode: string;
  groupCode?: string;
  courseName: string;
  sessionDate: string;
  topic: string;
  recordedBy: string;
  presentStudentIds: string[];
  excusedStudentIds: string[];
  rosterStudentIds: string[];
  studentNotes: Record<string, string>;
  totalStudents: number;
  presentCount: number;
  updatedAt: string;
}

export interface QualityEvaluationRecord {
  id: string;
  facultyId: string;
  facultyName: string;
  school: string;
  department: string;
  courseCode: string;
  courseTitle: string;
  term: string;
  syllabusCompliancePct: number;
  attendanceCompliancePct: number;
  gradingPunctualityPct: number;
  studentFeedbackScore: number;
  overallScorePct: number;
  ratingLabel: 'ممتاز' | 'جيد جداً' | 'جيد' | 'يتطلب تحسين';
  evaluatorName: string;
  evaluatedAt: string;
  notes?: string;
}

export interface QualityAuditFinding {
  id: string;
  code: string;
  school: string;
  programName: string;
  standardCode: string;
  standardTitle: string;
  severity: 'عالية' | 'متوسطة' | 'منخفضة';
  findingText: string;
  correctiveAction: string;
  ownerRoleLabel: string;
  dueDate: string;
  status: 'open' | 'in_progress' | 'closed';
  updatedAt: string;
}

