import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ACADEMY_SCHOOL_NAMES,
  normalizeAcademySchoolName,
} from '../data/academyCatalog';
import {
  COURSE_GROUP_BASELINE_ROSTERS,
  INITIAL_ADMISSIONS,
  INITIAL_ALUMNI,
  INITIAL_APPROVED_SCHEDULE,
  INITIAL_ATTENDANCE_SESSIONS,
  INITIAL_COMMITTEE_PROPOSALS,
  INITIAL_COORDINATOR_ALERTS,
  INITIAL_COORDINATOR_ASSIGNMENTS,
  INITIAL_COORDINATOR_EQUIVALENCIES,
  INITIAL_COORDINATOR_SYLLABI,
  INITIAL_DEPT_GRADE_SHEETS,
  INITIAL_DEPT_STUDENT_FILES,
  INITIAL_EXAMS,
  INITIAL_FEE_CATALOG,
  INITIAL_FINANCE_STUDENT_ACCOUNTS,
  INITIAL_GRADE_ROWS,
  INITIAL_GRADUATE_STUDENT_FILES,
  INITIAL_INVOICES,
  INITIAL_NOTIFICATIONS,
  INITIAL_OFFERED_COURSES,
  INITIAL_PHASES,
  INITIAL_PROFESSOR_APPROVALS,
  INITIAL_PROGRAM_COURSES,
  INITIAL_REQUESTS,
  INITIAL_STUDENT_ENROLLMENT_QUEUE,
  INITIAL_STUDENT_INVOICES,
  INITIAL_SUPERVISED_STUDENTS,
  INITIAL_SUPERVISION_REPORTS,
  INITIAL_TERMS,
  INITIAL_TRANSCRIPT,
} from '../data/initialData';
import {
  ACADEMIC_ENGINE_FIELD_META,
  INITIAL_ACADEMIC_ENGINE_CONFIG,
  INITIAL_LIFECYCLE_TRIGGER_RULES,
  INITIAL_RBAC_MATRIX,
  LIFECYCLE_STAGES,
  RBAC_GATES,
  RbacGateId,
  SYSTEM_PLAYERS,
  auditRbacMatrixConflicts,
  checkRbacGateConflict,
  evaluateStudentLifecycleCards,
  sanitizeRbacMatrix,
  schedulesOverlap,
} from '../data/lifecycleGovernance';
import {
  INITIAL_QUALITY_EVALUATIONS,
  INITIAL_QUALITY_FINDINGS,
} from '../data/qualityAssuranceData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AcademicActionState,
  AcademicActionStatus,
  AcademicActionSubType,
  AcademicActivityCategory,
  AcademicActivityLogEntry,
  AcademicEngineConfig,
  AcademicLifecycleStageId,
  AcademicTermOption,
  AdmissionApplicant,
  AlumniCandidate,
  ApprovedScheduleEntry,
  AttendanceSessionRecord,
  CommitteeProposal,
  CoordinatorEnrollmentAlert,
  CoordinatorEquivalencyItem,
  CoordinatorSyllabusItem,
  CourseGroupRosterStudent,
  CourseInstructorAssignment,
  CustomAcademicRule,
  DepartmentGradeSheet,
  DepartmentStudentFile,
  ElectronicRequest,
  EnrollmentGateCheckResult,
  EnrollmentGateStatusItem,
  ExamScheduleItem,
  FeeImpositionScope,
  FeePolicyItem,
  FinanceStudentAccount,
  InvoiceItem,
  LifecycleTriggerRule,
  LifecycleTriggerRuleId,
  OfferedCourse,
  PortalNotification,
  PortalRole,
  PrintDocKey,
  ProgramCoordinatorAssignment,
  ProgramCourse,
  QualityAuditFinding,
  QualityEvaluationRecord,
  RegistrationApprovalRow,
  ScreenId,
  SemesterPhase,
  SmartCardRecord,
  StudentCourseEnrollmentRequest,
  StudentGradeRow,
  StudentInboxMessage,
  StudentLifecycleCardState,
  StudentLifecycleTransitionEvent,
  SupervisedStudent,
  SupervisionReport,
  SystemUserRecord,
  TranscriptRecord,
} from '../types/portal';
import {
  buildDefaultStudentNotification,
  classifyAcademicAction,
} from '../services/studyExamsActionsApi';
import {
  calculateOfficialGpa,
  getLatestAttemptTranscriptRecords,
} from '../utils/gpaCalculator';
import { evaluateGraduateDocumentEligibility } from '../utils/graduationEligibility';
import {
  buildScheduleEntryId,
  calculateWeightedEvaluationScore,
  evaluateStudentAttendanceEligibility,
  formatInstructorsSummary,
  getEffectiveInstructors,
  resolveCourseGroupRoster,
  StudentAttendanceEligibility,
  validateInstructorAssignments,
} from '../utils/courseSchedule';

export const BOOTSTRAP_ADMIN_EMAILS = new Set([
  'class7@academy.edu.ly',
  'faneer.musa@gmail.com',
  'developer1@academy.edu.ly',
]);

export interface SmartCardLinkedBundle {
  card: SmartCardRecord;
  isLiveEligible: boolean;
  eligibilitySummary: string;
  academicStatus: string;
  gpaOrRank: string;
  creditsOrLoad: string;
  financialSummary: string;
  financialHoldActive: boolean;
  pendingBalance: number;
  enrollmentSummary: string;
  examSummary: string;
  thesisOrSupervisionSummary: string;
  alumniSummary: string;
  badges: Array<{ label: string; variant: 'success' | 'warning' | 'error' }>;
}

export interface SmartCardVerificationResult {
  valid: boolean;
  kind: 'smart_card' | 'alumni_certificate' | 'unknown';
  title: string;
  subtitle: string;
  statusLabel: string;
  detail: string;
  holderId?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  type: 'تعديل' | 'اعتماد' | 'صلاحية';
  detail: string;
}

export type AdminRoleCategory =
  | 'none'
  | 'admin_director'
  | 'office_director'
  | 'dept_head'
  | 'center_director'
  | 'vice_dean_academic';

export const ADMIN_ROLE_CATEGORY_LABELS: Record<AdminRoleCategory, string> = {
  none: 'بدون تكليف إداري قيادي',
  vice_dean_academic: 'وكيل شؤون علمية',
  dept_head: 'رئيس قسم علمي',
  admin_director: 'مدير إدارة',
  office_director: 'مدير مكتب',
  center_director: 'مدير مركز',
};

export interface FacultyMemberState {
  id: string;
  academicId: string;
  name: string;
  type: 'قارّ' | 'متعاون';
  typeKey: 'permanent' | 'collaborator';
  rank: 'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد';
  school: string;
  department: string;
  specialization: string;
  qualification: string;
  graduatedFrom: string;
  graduationYear: string;
  researchInterests: string;
  appointmentDate: string;
  decreeNumber: string;
  email: string;
  phone: string;
  status: string;
  teachingLoad: string;
  supervisionLoad: string;
  adminRoleCategory: AdminRoleCategory;
  adminPositionTitle: string;
  adminAssignmentDecree: string;
  adminAssignmentStartDate: string;
  adminAssignments: string;
  adminNotes: string;
  lastUpdatedAt: string;
}

export interface SupportTicketState {
  id: string;
  subject: string;
  requester: string;
  priority: 'عالية' | 'متوسطة';
  status: 'open' | 'closed';
  statusLabel: string;
}

export type { AcademicActionState, AcademicActionStatus, AcademicActionSubType, StudentInboxMessage };

export const ACTIVE_SCHOOL_NAME = 'العلوم التطبيقية والهندسية';

export const ACADEMY_SCHOOLS: readonly string[] = ACADEMY_SCHOOL_NAMES;

const INITIAL_FACULTY_MEMBERS: FacultyMemberState[] = [
  {
    id: 'FAC-1084',
    academicId: 'ACA-2016-1084',
    name: 'أ.د. خالد محمد المنصوري',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ',
    school: 'العلوم التطبيقية والهندسية',
    department: 'هندسة البرمجيات',
    specialization: 'هندسة المتطلبات والأنظمة الموزعة',
    qualification: 'دكتوراه الفلسفة في هندسة البرمجيات (Ph.D)',
    graduatedFrom: 'جامعة مانشستر — المملكة المتحدة',
    graduationYear: '2014',
    researchInterests: 'هندسة المتطلبات، جودة النظم الموزعة، المعمارية السحابية',
    appointmentDate: '2016-09-15',
    decreeNumber: 'قرار تعيين 118 / 2016',
    email: 'k.mansouri@academy.edu.ly',
    phone: '091-4128801',
    status: 'على رأس العمل',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '6 / 8 رسائل',
    adminRoleCategory: 'vice_dean_academic',
    adminPositionTitle: 'وكيل الشؤون العلمية بمدرسة العلوم التطبيقية والهندسية',
    adminAssignmentDecree: 'قرار تكليف إداري 14 / 2024',
    adminAssignmentStartDate: '2024-03-01',
    adminAssignments: 'وكيل الشؤون العلمية بالمدرسة · عضو لجنة الدراسات العليا',
    adminNotes: 'ملف أكاديمي وإداري مكتمل ومطابق لضوابط اللائحة 501.',
    lastUpdatedAt: '2026-11-28',
  },
  {
    id: 'FAC-1129',
    academicId: 'ACA-2019-1129',
    name: 'د. طارق فرج العوامي',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مشارك',
    school: 'العلوم التطبيقية والهندسية',
    department: 'الأمن السيبراني',
    specialization: 'أمن الشبكات والتشفير التطبيقي',
    qualification: 'دكتوراه في أمن المعلومات والشبكات (Ph.D)',
    graduatedFrom: 'جامعة ساوثهامبتون — المملكة المتحدة',
    graduationYear: '2018',
    researchInterests: 'التشفير التطبيقي، أمن الشبكات، كشف التسلل والاختراق',
    appointmentDate: '2019-02-10',
    decreeNumber: 'قرار تعيين 44 / 2019',
    email: 't.awami@academy.edu.ly',
    phone: '092-5143320',
    status: 'مرشح للترقية وإجازة تفرغ',
    teachingLoad: '9 / 9 ساعات',
    supervisionLoad: '4 / 8 رسائل',
    adminRoleCategory: 'dept_head',
    adminPositionTitle: 'رئيس قسم الأمن السيبراني',
    adminAssignmentDecree: 'قرار تكليف إداري 41 / 2025',
    adminAssignmentStartDate: '2025-02-15',
    adminAssignments: 'رئيس قسم الأمن السيبراني · منسق برنامج الماجستير (COORD-MSC-01)',
    adminNotes: 'ملف الترقية إلى درجة أستاذ محال للتحكيم العلمي المعتمد.',
    lastUpdatedAt: '2026-11-28',
  },
  {
    id: 'FAC-1138',
    academicId: 'ACA-2017-1138',
    name: 'د. إسماعيل عبدالله سويسي',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مشارك',
    school: 'العلوم الإدارية والمالية',
    department: 'الإدارة العامة',
    specialization: 'الحوكمة المؤسسية وإدارة الموارد البشرية',
    qualification: 'دكتوراه في الإدارة العامة والسياسات التنظيمية (Ph.D)',
    graduatedFrom: 'الأكاديمية الليبية للدراسات العليا',
    graduationYear: '2016',
    researchInterests: 'تطوير الأداء المؤسسي، التحول الرقمي الإداري، التشريعات الجامعية',
    appointmentDate: '2017-05-12',
    decreeNumber: 'قرار تعيين 73 / 2017',
    email: 'i.suwaisi@academy.edu.ly',
    phone: '091-8124400',
    status: 'على رأس العمل',
    teachingLoad: '3 / 9 ساعات',
    supervisionLoad: '4 / 8 رسائل',
    adminRoleCategory: 'admin_director',
    adminPositionTitle: 'مدير إدارة شؤون أعضاء هيئة التدريس بالأكاديمية',
    adminAssignmentDecree: 'قرار تكليف إداري 07 / 2025',
    adminAssignmentStartDate: '2025-01-12',
    adminAssignments: 'مدير إدارة شؤون أعضاء هيئة التدريس · عضو اللجنة العليا لتطوير المنظومة',
    adminNotes: 'مكلف بإدارة شؤون أعضاء هيئة التدريس مع تخفيض النصاب التدريسي وفق اللائحة.',
    lastUpdatedAt: '2026-12-06',
  },
  {
    id: 'COL-2088',
    academicId: 'ACA-2023-2088',
    name: 'د. مفتاح المبروك القذافي',
    type: 'متعاون',
    typeKey: 'collaborator',
    rank: 'أستاذ مساعد',
    school: 'العلوم التطبيقية والهندسية',
    department: 'علوم الحاسوب',
    specialization: 'الذكاء الاصطناعي وتعلم الآلة',
    qualification: 'دكتوراه في علوم الحاسوب والذكاء الاصطناعي (Ph.D)',
    graduatedFrom: 'جامعة بوترا ماليزيا — ماليزيا',
    graduationYear: '2021',
    researchInterests: 'التعلم العميق، معالجة اللغات الطبيعية، الرؤية الحاسوبية',
    appointmentDate: '2023-10-01',
    decreeNumber: 'عقد تعاون فصلي 219 / 2023',
    email: 'm.gaddafi@academy.edu.ly',
    phone: '091-7804412',
    status: 'عقد فصلي ساري',
    teachingLoad: '6 / 6 ساعات',
    supervisionLoad: '1 / 3 رسائل',
    adminRoleCategory: 'none',
    adminPositionTitle: '',
    adminAssignmentDecree: '',
    adminAssignmentStartDate: '',
    adminAssignments: 'تدريس مقررات الخريف 2026',
    adminNotes: 'مستوفٍ لسقف التكليف الفصلي المقرر للمتعاونين وفق اللائحة 501.',
    lastUpdatedAt: '2026-11-25',
  },
  {
    id: 'COL-2041',
    academicId: 'ACA-2024-2041',
    name: 'د. نجلاء مصطفى الترهوني',
    type: 'متعاون',
    typeKey: 'collaborator',
    rank: 'أستاذ مساعد',
    school: 'العلوم الإدارية والمالية',
    department: 'إدارة الأعمال',
    specialization: 'الإدارة الاستراتيجية والقيادة',
    qualification: 'دكتوراه في إدارة الأعمال (DBA / Ph.D)',
    graduatedFrom: 'جامعة القاهرة — مصر',
    graduationYear: '2020',
    researchInterests: 'التخطيط الاستراتيجي، الحوكمة المؤسسية، إدارة التغيير',
    appointmentDate: '2024-03-01',
    decreeNumber: 'عقد تعاون فصلي 88 / 2024',
    email: 'n.tarhouni@academy.edu.ly',
    phone: '092-6319905',
    status: 'عقد فصلي ساري',
    teachingLoad: '6 / 6 ساعات',
    supervisionLoad: '2 / 3 رسائل',
    adminRoleCategory: 'none',
    adminPositionTitle: '',
    adminAssignmentDecree: '',
    adminAssignmentStartDate: '',
    adminAssignments: '— (متعاون تدريس وإشراف)',
    adminNotes: 'تقييم الأداء التدريسي للفصل السابق: ممتاز.',
    lastUpdatedAt: '2026-11-24',
  },
  {
    id: 'FAC-1102',
    academicId: 'ACA-2014-1102',
    name: 'أ.د. عبد السلام رجب الفيتوري',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ',
    school: 'العلوم الإدارية والمالية',
    department: 'المالية والمصارف',
    specialization: 'التمويل والمصارف الإسلامية',
    qualification: 'دكتوراه في الاقتصاد والمصارف الإسلامية (Ph.D)',
    graduatedFrom: 'جامعة درم — المملكة المتحدة',
    graduationYear: '2011',
    researchInterests: 'الصكوك والتمويل الإسلامي، إدارة المخاطر المصرفية، السياسات النقدية',
    appointmentDate: '2014-01-20',
    decreeNumber: 'قرار تعيين 19 / 2014',
    email: 'a.fitouri@academy.edu.ly',
    phone: '091-3195540',
    status: 'طلب تفرغ علمي (الأكاديمية)',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '5 / 8 رسائل',
    adminRoleCategory: 'center_director',
    adminPositionTitle: 'مدير مركز البحوث والاستشارات المالية والمصرفية',
    adminAssignmentDecree: 'قرار تكليف إداري 09 / 2024',
    adminAssignmentStartDate: '2024-01-10',
    adminAssignments: 'مدير مركز البحوث والاستشارات · رئيس لجنة مناهج التمويل الإسلامي',
    adminNotes: 'توصية المدرسة بإجازة التفرغ العلمي مرفوعة للبت المركزي.',
    lastUpdatedAt: '2026-11-28',
  },
  {
    id: 'FAC-1091',
    academicId: 'ACA-2020-1091',
    name: 'د. عائشة بشير الورفلي',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مساعد',
    school: 'العلوم الإنسانية',
    department: 'التربية وعلم النفس',
    specialization: 'القياس والتقويم التربوي',
    qualification: 'دكتوراه في العلوم التربوية والقياس النفسي (Ph.D)',
    graduatedFrom: 'جامعة عين شمس — مصر',
    graduationYear: '2019',
    researchInterests: 'القياس والتقويم التربوي، جودة التعليم العالي، المناهج وطرق التدريس',
    appointmentDate: '2020-11-05',
    decreeNumber: 'قرار تعيين 176 / 2020',
    email: 'a.warfali@academy.edu.ly',
    phone: '092-4401822',
    status: 'ملف ترقية قيد التحكيم',
    teachingLoad: '9 / 9 ساعات',
    supervisionLoad: '3 / 8 رسائل',
    adminRoleCategory: 'office_director',
    adminPositionTitle: 'مدير مكتب ضمان الجودة وتقييم الأداء بالمدرسة',
    adminAssignmentDecree: 'قرار تكليف إداري 63 / 2025',
    adminAssignmentStartDate: '2025-05-01',
    adminAssignments: 'مدير مكتب ضمان الجودة · مقررة اللجنة العلمية بالقسم',
    adminNotes: 'مستوفاة سنوات الخبرة والمنشورات المحكمة للترقية إلى أستاذ مشارك.',
    lastUpdatedAt: '2026-11-27',
  },
  {
    id: 'FAC-1114',
    academicId: 'ACA-2009-1114',
    name: 'أ.د. السنوسي محمد الهوني',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ',
    school: 'العلوم القانونية',
    department: 'القانون العام',
    specialization: 'القانون الدستوري والإداري',
    qualification: 'دكتوراه الدولة في القانون العام (Ph.D)',
    graduatedFrom: 'جامعة تونس المنار — تونس',
    graduationYear: '2006',
    researchInterests: 'القانون الدستوري، القضاء الإداري، تشريعات التعليم العالي',
    appointmentDate: '2009-09-01',
    decreeNumber: 'قرار تعيين 62 / 2009',
    email: 's.houni@academy.edu.ly',
    phone: '091-2189930',
    status: 'ملف تقاعد مركزي',
    teachingLoad: '3 / 9 ساعات',
    supervisionLoad: '2 / 8 رسائل',
    adminRoleCategory: 'none',
    adminPositionTitle: '',
    adminAssignmentDecree: '',
    adminAssignmentStartDate: '',
    adminAssignments: 'عضو مجلس الدراسات القانونية',
    adminNotes: 'مقترح استمرار عضوية لجان المناقشة بصفته أستاذاً متمرساً.',
    lastUpdatedAt: '2026-11-26',
  },
  {
    id: 'FAC-1152',
    academicId: 'ACA-2018-1152',
    name: 'د. نوري فتحي الترهوني',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مشارك',
    school: 'الدراسات الإستراتيجية والدولية',
    department: 'الدراسات الدبلوماسية',
    specialization: 'العلاقات الدولية والأمن الإقليمي',
    qualification: 'دكتوراه في العلوم السياسية والدراسات الدولية (Ph.D)',
    graduatedFrom: 'جامعة إكستر — المملكة المتحدة',
    graduationYear: '2017',
    researchInterests: 'الأمن المتوسطي، الدبلوماسية متعددة الأطراف، السياسة الخارجية',
    appointmentDate: '2018-09-10',
    decreeNumber: 'قرار تعيين 84 / 2018',
    email: 'n.tarhouni@academy.edu.ly',
    phone: '091-4552108',
    status: 'على رأس العمل',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '5 / 8 رسائل',
    adminRoleCategory: 'dept_head',
    adminPositionTitle: 'رئيس قسم الدراسات الدبلوماسية',
    adminAssignmentDecree: 'قرار تكليف إداري 22 / 2025',
    adminAssignmentStartDate: '2025-03-01',
    adminAssignments: 'رئيس قسم الدراسات الدبلوماسية · عضو اللجنة العلمية بالمدرسة',
    adminNotes: 'ملف مكتمل ومطابق لضوابط اللائحة 501.',
    lastUpdatedAt: '2026-11-25',
  },
  {
    id: 'FAC-1164',
    academicId: 'ACA-2016-1164',
    name: 'أ.د. سالمة علي القماطي',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ',
    school: 'العلوم الأساسية',
    department: 'علوم الحاسوب',
    specialization: 'الرياضيات الحاسوبية ونظم المعلومات',
    qualification: 'دكتوراه في علوم الحاسوب والرياضيات التطبيقية (Ph.D)',
    graduatedFrom: 'جامعة غلاسكو — المملكة المتحدة',
    graduationYear: '2013',
    researchInterests: 'النظرية الحسابية، التشفير الرياضي، تحليل البيانات العلمية',
    appointmentDate: '2016-02-01',
    decreeNumber: 'قرار تعيين 31 / 2016',
    email: 's.gumati@academy.edu.ly',
    phone: '092-5018842',
    status: 'على رأس العمل',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '6 / 8 رسائل',
    adminRoleCategory: 'vice_dean_academic',
    adminPositionTitle: 'وكيل الشؤون العلمية بمدرسة العلوم الأساسية',
    adminAssignmentDecree: 'قرار تكليف إداري 18 / 2024',
    adminAssignmentStartDate: '2024-04-01',
    adminAssignments: 'وكيل الشؤون العلمية بمدرسة العلوم الأساسية',
    adminNotes: 'تشارك في تقييم خطط الدراسات العليا للعلوم الأساسية.',
    lastUpdatedAt: '2026-11-26',
  },
  {
    id: 'FAC-1178',
    academicId: 'ACA-2019-1178',
    name: 'أ.د. هدى مفتاح البوسني',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ',
    school: 'العلوم الطبية',
    department: 'الطب الحيوي والمختبرات الطبية',
    specialization: 'الكيمياء الحيوية السريرية والمناعة',
    qualification: 'دكتوراه في الطب الحيوي والمختبرات السريرية (Ph.D)',
    graduatedFrom: 'جامعة ليدز — المملكة المتحدة',
    graduationYear: '2015',
    researchInterests: 'المناعة الجزيئية، تشخيص الأمراض الوراثية، معايير المختبرات الطبية',
    appointmentDate: '2019-10-01',
    decreeNumber: 'قرار تعيين 145 / 2019',
    email: 'h.bousni@academy.edu.ly',
    phone: '091-6193340',
    status: 'على رأس العمل',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '5 / 8 رسائل',
    adminRoleCategory: 'dept_head',
    adminPositionTitle: 'رئيس قسم الطب الحيوي والمختبرات الطبية',
    adminAssignmentDecree: 'قرار تكليف إداري 33 / 2025',
    adminAssignmentStartDate: '2025-02-01',
    adminAssignments: 'رئيس قسم الطب الحيوي · رئيسة لجنة الأخلاقيات البحثية',
    adminNotes: 'مستوفية لجميع ضوابط الاعتماد البرامجي الطبي.',
    lastUpdatedAt: '2026-11-27',
  },
  {
    id: 'FAC-1185',
    academicId: 'ACA-2020-1185',
    name: 'د. فاتن صالح الزرقاني',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مشارك',
    school: 'اللغات',
    department: 'الترجمة',
    specialization: 'الترجمة الفورية واللسانيات التطبيقية',
    qualification: 'دكتوراه في دراسات الترجمة واللسانيات (Ph.D)',
    graduatedFrom: 'جامعة هيريوت وات — المملكة المتحدة',
    graduationYear: '2018',
    researchInterests: 'الترجمة القانونية والدبلوماسية، تقنيات الترجمة الحاسوبية',
    appointmentDate: '2020-01-15',
    decreeNumber: 'قرار تعيين 12 / 2020',
    email: 'f.zarqani@academy.edu.ly',
    phone: '092-7104920',
    status: 'على رأس العمل',
    teachingLoad: '9 / 9 ساعات',
    supervisionLoad: '4 / 8 رسائل',
    adminRoleCategory: 'dept_head',
    adminPositionTitle: 'رئيس قسم الترجمة',
    adminAssignmentDecree: 'قرار تكليف إداري 49 / 2025',
    adminAssignmentStartDate: '2025-04-10',
    adminAssignments: 'رئيس قسم الترجمة · منسقة برامج الدراسات اللغوية',
    adminNotes: 'ملف أكاديمي معتمد.',
    lastUpdatedAt: '2026-11-25',
  },
  {
    id: 'FAC-1193',
    academicId: 'ACA-2021-1193',
    name: 'د. عبد الرزاق المبروك الشريف',
    type: 'قارّ',
    typeKey: 'permanent',
    rank: 'أستاذ مساعد',
    school: 'الإعلام والفنون',
    department: 'الإعلام',
    specialization: 'الإعلام الرقمي والاتصال الجماهيري',
    qualification: 'دكتوراه في علوم الإعلام والاتصال (Ph.D)',
    graduatedFrom: 'جامعة القاهرة — مصر',
    graduationYear: '2020',
    researchInterests: 'الصحافة الرقمية، أخلاقيات النشر الإعلامي، تحليل الخطاب البصري',
    appointmentDate: '2021-03-01',
    decreeNumber: 'قرار تعيين 57 / 2021',
    email: 'a.sharif@academy.edu.ly',
    phone: '091-8891204',
    status: 'على رأس العمل',
    teachingLoad: '6 / 9 ساعات',
    supervisionLoad: '3 / 8 رسائل',
    adminRoleCategory: 'dept_head',
    adminPositionTitle: 'رئيس قسم الإعلام',
    adminAssignmentDecree: 'قرار تكليف إداري 58 / 2025',
    adminAssignmentStartDate: '2025-06-01',
    adminAssignments: 'رئيس قسم الإعلام · مشرف استوديو الإنتاج السمعي والبصري',
    adminNotes: 'ملف مكتمل ومطابق لضوابط اللائحة 501.',
    lastUpdatedAt: '2026-11-24',
  },
];

const INITIAL_SUPPORT_TICKETS: SupportTicketState[] = [
  {
    id: 'TCK-8421',
    subject: 'تعذر تحديث رمز التحقق QR في البطاقة الذكية',
    requester: 'أحمد محمد السنوسي (LA-2025-1042)',
    priority: 'عالية',
    status: 'open',
    statusLabel: 'مفتوحة',
  },
  {
    id: 'TCK-8419',
    subject: 'تفعيل صلاحية رصد الدرجات لمقرر SE-602',
    requester: 'أ.د. خالد المنصوري (FAC-1084)',
    priority: 'متوسطة',
    status: 'open',
    statusLabel: 'قيد المعالجة',
  },
  {
    id: 'TCK-8410',
    subject: 'إعادة ضبط المصادقة الثنائية OTP لحساب مسجل فرعي',
    requester: 'أ. سالمة الورفلي (USR-0345)',
    priority: 'عالية',
    status: 'closed',
    statusLabel: 'مغلقة ومحلولة',
  },
];

const INITIAL_AUDIT_ENTRIES: AuditEntry[] = [
  {
    id: 'AUD-901',
    timestamp: '2026/12/01 11:48:12',
    actor: 'أ. مروان القماطي (USR-0218)',
    type: 'اعتماد',
    detail: 'اعتماد إصدار إفادة تخرج رقم VER-LA-2026-88412 للخريجة مريم الفيتوري',
  },
  {
    id: 'AUD-900',
    timestamp: '2026/12/01 10:15:04',
    actor: 'م. طارق الغرياني (SYS-ADM-01)',
    type: 'صلاحية',
    detail: 'تحديث مصفوفة صلاحيات رصد الدرجات لفصل الخريف 2026',
  },
  {
    id: 'AUD-899',
    timestamp: '2026/12/01 09:20:33',
    actor: 'د. علي الترهوني (DEPT-SE-01)',
    type: 'تعديل',
    detail: 'تحديث الحد الأعلى للمقاعد في مقرر SE-602 إلى 30 طالباً',
  },
];

const INITIAL_ACADEMIC_ACTIVITY_LOGS: AcademicActivityLogEntry[] = [
  {
    id: 'ACT-LOG-104',
    timestamp: '2026/12/04 09:42:18',
    category: 'warnings_thresholds',
    settingKey: 'maxAllowedWarnings',
    settingLabel: 'عدد الإنذارات المسموح بها',
    targetLabel: 'سياسة المحرك الأكاديمي (501)',
    previousValue: '3 إنذار',
    newValue: '2 إنذار',
    summary: 'ضبط الحد الأقصى للإنذارات الأكاديمية المسموح بها إلى إنذارين وفق المادة 24 من اللائحة 501',
    actorName: 'م. طارق الغرياني (SYS-ADM-01)',
    actorRole: PortalRole.Admin,
    sourceScreen: 'حوكمة دورة الحياة والمحرك',
  },
  {
    id: 'ACT-LOG-103',
    timestamp: '2026/12/04 09:38:05',
    category: 'warnings_thresholds',
    settingKey: 'warningGpaThreshold',
    settingLabel: 'عتبة معدل الإنذار الأكاديمي (GPA)',
    targetLabel: 'المادة 24 — اللائحة 501',
    previousValue: '2.40 GPA',
    newValue: '2.50 GPA',
    summary: 'اعتماد عتبة معدل الإنذار التراكمي عند 2.50 لرصد حالات التعثر مبكراً',
    actorName: 'م. طارق الغرياني (SYS-ADM-01)',
    actorRole: PortalRole.Admin,
    sourceScreen: 'حوكمة دورة الحياة والمحرك',
  },
  {
    id: 'ACT-LOG-102',
    timestamp: '2026/12/03 14:15:40',
    category: 'engine_parameters',
    settingKey: 'minThesisProgressForDefense',
    settingLabel: 'عتبة إنجاز الرسالة للمناقشة',
    targetLabel: 'RULE_DEFENSE_ELIGIBLE',
    previousValue: '80%',
    newValue: '85%',
    summary: 'تحديث نسبة الإنجاز البحثي اللازمة للتأهيل التلقائي لتشكيل لجنة المناقشة',
    actorName: 'د. سالمة المصراتي (VP-ACAD-01)',
    actorRole: PortalRole.Leadership,
    sourceScreen: 'حوكمة دورة الحياة والمحرك',
  },
  {
    id: 'ACT-LOG-101',
    timestamp: '2026/12/02 11:22:09',
    category: 'grades_exams',
    settingKey: 'exams_sheet_seal',
    settingLabel: 'اعتماد وقفل محضر درجات نهائي',
    targetLabel: 'SE-602 — ضمان الجودة والاختبار',
    previousValue: 'معتمد من القسم (مفتوح)',
    newValue: 'مقفل نهائياً (نسبة النجاح 91%)',
    summary: 'قفل محضر درجات مقرر SE-602 نهائياً وتحديث سجل المحاولات المعتمدة للطلبة',
    actorName: 'أ. سالمة فرج الورفلي (EXM-OFF-01)',
    actorRole: PortalRole.StudyExams,
    sourceScreen: 'مكتب الدراسة والامتحانات',
  },
];

const INITIAL_ACADEMIC_ACTIONS: AcademicActionState[] = [
  {
    id: 'WDR-2026-108',
    category: 'withdrawal',
    subType: 'partial_withdrawal',
    studentId: 'LA-2025-1180',
    studentName: 'سالم فتحي الغرياني',
    programName: 'ماجستير إدارة الأعمال',
    courseCode: 'MGT-610',
    title: 'انسحاب جزئي من مقرر MGT-610 (القيادة والسلوك التنظيمي)',
    date: '2026/12/01',
    attachmentName: 'Advisor_Endorsement_MGT610.pdf',
    notes: 'تخفيف العبء الفصلي إلى 6 ساعات معتمدة بناءً على توصية المرشد الأكاديمي.',
    status: 'pending',
    statusLabel: 'بانتظار البت',
  },
  {
    id: 'WDR-2026-111',
    category: 'withdrawal',
    subType: 'total_withdrawal',
    studentId: 'LA-2024-0932',
    studentName: 'أمل علي الشيباني',
    programName: 'ماجستير هندسة البرمجيات',
    courseCode: 'ALL',
    title: 'طلب انسحاب كلي من الفصل الدراسي (خريف 2026)',
    date: '2026/12/02',
    attachmentName: 'Medical_Committee_Report_0932.pdf',
    notes: 'ظروف صحية طارئة تستدعي الانسحاب الكلي من مقررات الفصل مع إرفاق تقرير طبي مصدق.',
    status: 'under_review',
    statusLabel: 'قيد المراجعة والتدقيق',
    reviewedBy: 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
  },
  {
    id: 'ICE-2026-112',
    category: 'ic_exam',
    subType: 'incomplete_ic',
    studentId: 'LA-2025-1114',
    studentName: 'مريم عبد السلام الفيتوري',
    programName: 'ماجستير هندسة البرمجيات',
    courseCode: 'SE-602',
    title: 'طلب امتحان غير المكمل (IC) — مقرر SE-602',
    date: '2026/12/02',
    attachmentName: 'IC_Excuse_Verification_SE602.pdf',
    notes: 'تغيب بعذر قهري عن الامتحان النهائي مع استيفاء أعمال الفصل بنسبة 36/40.',
    status: 'pending',
    statusLabel: 'قيد المراجعة',
  },
  {
    id: 'WDR-2026-092',
    category: 'withdrawal',
    subType: 'partial_withdrawal',
    studentId: 'LA-2025-1042',
    studentName: 'أحمد محمد السنوسي',
    programName: 'ماجستير هندسة البرمجيات',
    courseCode: 'SE-609',
    title: 'انسحاب جزئي من مقرر SE-609',
    date: '2026/10/28',
    notes: 'تعارض ساعات البحث المخبري مع متطلبات العمل الميداني.',
    status: 'approved',
    statusLabel: 'معتمد إلكترونياً',
    decisionNote: 'تم اعتماد الانسحاب الجزئي قبل انتهاء المدة المحددة في التقويم وفق المادة 15.',
    reviewedBy: 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
  },
  {
    id: 'FRZ-2025-041',
    category: 'freeze',
    subType: 'freeze',
    studentId: 'LA-2025-1042',
    studentName: 'أحمد محمد السنوسي',
    programName: 'ماجستير هندسة البرمجيات',
    title: 'تجديد قيد منتظم — ربيع 2026',
    date: '2026/02/12',
    status: 'approved',
    statusLabel: 'مجدد ومفعّل',
  },
];

const INITIAL_STUDENT_INBOX_MESSAGES: StudentInboxMessage[] = [
  {
    id: 'MSG-1',
    sender: 'مكتب المسجل العام',
    title: 'تذكير بموعد سداد رسوم وتجديد قيد الخريف 2026',
    body: 'يرجى استكمال إجراءات تجديد القيد قبل الموعد النهائي 2026/10/15 لتفادي الغرامة الإدارية.',
    time: 'منذ ساعتين',
    unread: true,
  },
  {
    id: 'MSG-2',
    sender: 'أ.د. خالد محمد المنصوري',
    title: 'ملاحظات على مسودة الفصل الثاني من الرسالة',
    body: 'تمت إضافة تعليقات المراجعة العلمية في بوابة الإشراف، يرجى الاطلاع عليها قبل اللقاء الأسبوعي.',
    time: 'أمس',
    unread: true,
  },
  {
    id: 'MSG-3',
    sender: 'مكتب الدراسة والامتحانات',
    title: 'إتاحة جدول الامتحانات التكميلية وامتحان غير المكمل',
    body: 'يمكن للطلبة المستوفين للضوابط التقدم بطلب امتحان غير المكمل إلكترونياً.',
    time: 'منذ 3 أيام',
    unread: true,
  },
];

function clampStr(value: string, maxLen: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function formatDateTimeStamp(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd} ${hh}:${mi}:${ss}`;
}

function formatDateOnly(d: Date = new Date(), sep: '/' | '-' = '-'): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${sep}${mm}${sep}${dd}`;
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

function safeParsePlainObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const clean = Object.create(null) as Record<string, unknown>;
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = v;
    }
    return clean;
  } catch {
    return null;
  }
}

const VALID_RBAC_GATE_IDS = new Set<RbacGateId>(RBAC_GATES.map((g) => g.id));

function generateSecureHex(length = 8): string {
  const byteCount = Math.max(4, Math.ceil(length / 2));
  const bytes = new Uint8Array(byteCount);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure cryptographic randomness is unavailable in this browser context.');
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .slice(0, length);
}

function generateSecureDigits(digits = 4): string {
  const bytes = new Uint32Array(1);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure cryptographic randomness is unavailable in this browser context.');
  }
  const mod = Math.pow(10, Math.min(8, Math.max(2, digits)));
  const minVal = Math.pow(10, Math.min(8, Math.max(2, digits)) - 1);
  const num = minVal + (bytes[0] % (mod - minVal));
  return String(num);
}

function buildSeededQrToken(cardType: 'student' | 'faculty', holderId: string, version: number): string {
  const cleanHolder = holderId.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  const prefix = cardType === 'student' ? 'LA-STU' : 'LA-FAC';
  const sum = cleanHolder
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1) + version * 17, 100);
  return `${prefix}-${cleanHolder}-V${version}-${String(sum % 9973).padStart(4, '0')}`;
}

function buildQrToken(cardType: 'student' | 'faculty', holderId: string, version: number): string {
  const cleanHolder = holderId.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  const prefix = cardType === 'student' ? 'LA-STU' : 'LA-FAC';
  return `${prefix}-${cleanHolder}-V${version}-${generateSecureHex(8)}`;
}

const INITIAL_SYSTEM_USERS: SystemUserRecord[] = [
  {
    id: 'SYS-ADM-01',
    name: 'م. طارق محمود الغرياني',
    role: PortalRole.Admin,
    department: 'إدارة النظم والأمن السيبراني',
    email: 't.gharyani@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 10:15',
  },
  {
    id: 'REG-ADMIN-02',
    name: 'أ. مروان عبد السلام القماطي',
    role: PortalRole.Registrar,
    department: 'مكتب المسجل العام والخريجين',
    email: 'm.gamati@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 09:42',
  },
  {
    id: 'EXM-OFF-01',
    name: 'أ. سالمة فرج الورفلي',
    role: PortalRole.StudyExams,
    department: 'قسم الدراسة والامتحانات ولوائح 501',
    email: 's.werfalli@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 09:50',
  },
  {
    id: 'FIN-OFF-01',
    name: 'أ. سعاد فرج الفيتوري',
    role: PortalRole.Finance,
    department: 'مكتب الشؤون المالية والخزينة',
    email: 's.fitouri@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 09:30',
  },
  {
    id: 'DEPT-SE-01',
    name: 'د. علي المبروك الترهوني',
    role: PortalRole.Department,
    department: 'رئاسة قسم هندسة البرمجيات',
    email: 'a.tarhouni@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 08:55',
  },
  {
    id: 'SCH-ENG-01',
    name: 'أ.د. عبد السلام محمد الفيتوري',
    role: PortalRole.School,
    department: 'عمادة مدرسة العلوم التطبيقية والهندسية',
    email: 'dean.eng@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 08:30',
  },
  {
    id: 'COORD-MSC-01',
    name: 'د. طارق فرج العوامي',
    role: PortalRole.Coordinator,
    department: 'منسق برنامج الماجستير — مرجع هيئة التدريس (FAC-1129)',
    email: 't.awami@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 08:15',
  },
  {
    id: 'FAC-1084',
    name: 'أ.د. خالد محمد المنصوري',
    role: PortalRole.Professor,
    department: 'أستاذ مقرر — هندسة البرمجيات',
    email: 'k.mansouri@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 08:05',
  },
  {
    id: 'SUP-1084',
    name: 'أ.د. سالمة فرج العجيلي',
    role: PortalRole.Supervisor,
    department: 'الإشراف العلمي والأبحاث',
    email: 's.ajaili@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/03 19:20',
  },
  {
    id: 'FAC-AFF-01',
    name: 'أ. نجوى عبد السلام الزروق',
    role: PortalRole.FacultyAffairs,
    department: 'إدارة شؤون أعضاء هيئة التدريس بالأكاديمية',
    email: 'faculty.affairs@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 10:20',
  },
  {
    id: 'QA-EVAL-01',
    name: 'د. عائشة بشير الورفلي',
    role: PortalRole.QualityAssurance,
    department: 'مكتب الجودة وتقييم الأداء والاعتماد البرامجي',
    email: 'qa.office@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 10:25',
  },
  {
    id: 'VP-ACAD-RES',
    name: 'أ.د. نوري عمر العماري',
    role: PortalRole.Leadership,
    department: 'وكيل الشؤون العلمية والبحث العلمي',
    email: 'vp.academic@academy.edu.ly',
    active: true,
    lastLogin: '2026/12/03 16:45',
  },
  {
    id: 'LA-2025-1042',
    name: 'أحمد محمد السنوسي',
    role: PortalRole.Student,
    department: 'طالب دراسات عليا — ماجستير هندسة البرمجيات',
    email: 'a.senussi@student.academy.edu.ly',
    active: true,
    lastLogin: '2026/12/04 10:05',
  },
];

const INITIAL_SMART_CARDS: SmartCardRecord[] = [
  {
    cardId: 'LA-2025-1042',
    cardType: 'student',
    holderId: 'LA-2025-1042',
    holderName: 'أحمد محمد السنوسي',
    department: 'هندسة البرمجيات',
    programOrRank: 'ماجستير هندسة البرمجيات',
    status: 'active',
    qrVersion: 3,
    qrToken: buildSeededQrToken('student', 'LA-2025-1042', 3),
    validUntil: '2027/08/31',
    linkedRecordRef: 'REG-2026-1042',
  },
  {
    cardId: 'LA-2025-1114',
    cardType: 'student',
    holderId: 'LA-2025-1114',
    holderName: 'مريم عبد السلام الفيتوري',
    department: 'هندسة البرمجيات',
    programOrRank: 'ماجستير هندسة البرمجيات',
    status: 'active',
    qrVersion: 2,
    qrToken: buildSeededQrToken('student', 'LA-2025-1114', 2),
    validUntil: '2027/08/31',
    linkedRecordRef: 'REG-2026-1114',
  },
  {
    cardId: 'LA-2024-0932',
    cardType: 'student',
    holderId: 'LA-2024-0932',
    holderName: 'أمل علي الشيباني',
    department: 'الأمن السيبراني',
    programOrRank: 'ماجستير الأمن السيبراني',
    status: 'active',
    qrVersion: 1,
    qrToken: buildSeededQrToken('student', 'LA-2024-0932', 1),
    validUntil: '2027/08/31',
    linkedRecordRef: 'REG-2026-0932',
  },
  {
    cardId: 'LA-2025-1180',
    cardType: 'student',
    holderId: 'LA-2025-1180',
    holderName: 'سالم فتحي الغرياني',
    department: 'إدارة الأعمال',
    programOrRank: 'ماجستير إدارة الأعمال',
    status: 'active',
    qrVersion: 1,
    qrToken: buildSeededQrToken('student', 'LA-2025-1180', 1),
    validUntil: '2027/08/31',
    linkedRecordRef: 'REG-2026-1180',
  },
  {
    cardId: 'FAC-1084',
    cardType: 'faculty',
    holderId: 'FAC-1084',
    holderName: 'أ.د. خالد محمد المنصوري',
    department: 'هندسة البرمجيات',
    programOrRank: 'أستاذ — عضو هيئة تدريس قارّ',
    status: 'active',
    qrVersion: 2,
    qrToken: buildSeededQrToken('faculty', 'FAC-1084', 2),
    validUntil: '2028/12/31',
    linkedRecordRef: 'HR-FAC-1084',
  },
  {
    cardId: 'FAC-1129',
    cardType: 'faculty',
    holderId: 'FAC-1129',
    holderName: 'د. طارق فرج العوامي',
    department: 'الأمن السيبراني',
    programOrRank: 'أستاذ مشارك — عضو هيئة تدريس قارّ',
    status: 'active',
    qrVersion: 1,
    qrToken: buildSeededQrToken('faculty', 'FAC-1129', 1),
    validUntil: '2028/12/31',
    linkedRecordRef: 'HR-FAC-1129 · COORD-MSC-01',
  },
  {
    cardId: 'COL-2088',
    cardType: 'faculty',
    holderId: 'COL-2088',
    holderName: 'د. مفتاح المبروك القذافي',
    department: 'علوم الحاسوب',
    programOrRank: 'أستاذ مساعد — عضو هيئة تدريس متعاون',
    status: 'active',
    qrVersion: 1,
    qrToken: buildSeededQrToken('faculty', 'COL-2088', 1),
    validUntil: '2027/06/30',
    linkedRecordRef: 'HR-COL-2088',
  },
];

export interface UserProfileState {
  displayName: string;
  portalRole: PortalRole;
  universityCode: string;
  active?: boolean;
}

const SCREEN_ALLOWED_ROLES: Partial<Record<ScreenId, PortalRole[]>> = {
  [ScreenId.StudentDashboard]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.CourseDetails]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.CourseRegistration]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.EnrollmentRenewalPayment]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.ExamsAndGrades]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.AcademicActionsNotifications]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.FinanceTuitionFees]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.FinanceOfficePortal]: [PortalRole.Finance, PortalRole.Admin],
  [ScreenId.ThesisAndGraduation]: [PortalRole.Student, PortalRole.Admin],
  [ScreenId.SmartIdCards]: [
    PortalRole.Student,
    PortalRole.Professor,
    PortalRole.Supervisor,
    PortalRole.Registrar,
    PortalRole.StudyExams,
    PortalRole.Department,
    PortalRole.FacultyAffairs,
    PortalRole.Admin,
  ],
  [ScreenId.ProfessorDashboard]: [PortalRole.Professor, PortalRole.Admin],
  [ScreenId.AttendanceTracking]: [PortalRole.Professor, PortalRole.Department, PortalRole.Admin],
  [ScreenId.SupervisorPortal]: [PortalRole.Supervisor, PortalRole.Admin],
  [ScreenId.ThesisSupervisionStages]: [PortalRole.Supervisor, PortalRole.Admin],
  [ScreenId.FacultyAssignmentsWorkload]: [
    PortalRole.Professor,
    PortalRole.Supervisor,
    PortalRole.Department,
    PortalRole.FacultyAffairs,
    PortalRole.Admin,
  ],
  [ScreenId.DepartmentSchoolDashboard]: [PortalRole.Department, PortalRole.Admin],
  [ScreenId.SchoolDashboard]: [PortalRole.School, PortalRole.Admin],
  [ScreenId.DepartmentCourseEnrollment]: [PortalRole.Department, PortalRole.Admin],
  [ScreenId.ProgramCoordinatorPortal]: [PortalRole.Coordinator, PortalRole.Admin],
  [ScreenId.ProgramCurriculumManagement]: [
    PortalRole.Coordinator,
    PortalRole.Department,
    PortalRole.School,
    PortalRole.Admin,
  ],
  [ScreenId.FacultyAffairsPortal]: [
    PortalRole.FacultyAffairs,
    PortalRole.Leadership,
    PortalRole.Admin,
  ],
  [ScreenId.FacultyAffairsManagement]: [
    PortalRole.Department,
    PortalRole.School,
    PortalRole.FacultyAffairs,
    PortalRole.Admin,
  ],
  [ScreenId.AcademyFacultyAffairs]: [
    PortalRole.FacultyAffairs,
    PortalRole.Leadership,
    PortalRole.Admin,
  ],
  [ScreenId.RegistrarAlumniPortal]: [PortalRole.Registrar, PortalRole.Admin],
  [ScreenId.AlumniManagement]: [PortalRole.Registrar, PortalRole.Admin],
  [ScreenId.StudyExamsOffice]: [PortalRole.StudyExams, PortalRole.Admin],
  [ScreenId.TranscriptProgressAlumni]: [
    PortalRole.Student,
    PortalRole.Professor,
    PortalRole.Supervisor,
    PortalRole.Coordinator,
    PortalRole.Department,
    PortalRole.School,
    PortalRole.Registrar,
    PortalRole.StudyExams,
    PortalRole.Finance,
    PortalRole.FacultyAffairs,
    PortalRole.QualityAssurance,
    PortalRole.Leadership,
    PortalRole.Admin,
  ],
  [ScreenId.PrintingPdfViewer]: [
    PortalRole.Student,
    PortalRole.Professor,
    PortalRole.Supervisor,
    PortalRole.Coordinator,
    PortalRole.Department,
    PortalRole.School,
    PortalRole.Registrar,
    PortalRole.StudyExams,
    PortalRole.Finance,
    PortalRole.FacultyAffairs,
    PortalRole.QualityAssurance,
    PortalRole.Leadership,
    PortalRole.Admin,
  ],
  [ScreenId.AcademicCalendarTerms]: [PortalRole.Registrar, PortalRole.Admin],
  [ScreenId.VicePresidentAcademic]: [
    PortalRole.Leadership,
    PortalRole.QualityAssurance,
    PortalRole.Admin,
  ],
  [ScreenId.VicePresidentResearch]: [PortalRole.Leadership, PortalRole.Admin],
  [ScreenId.ReportsAnalyticsBI]: [
    PortalRole.School,
    PortalRole.Finance,
    PortalRole.FacultyAffairs,
    PortalRole.QualityAssurance,
    PortalRole.Leadership,
    PortalRole.Admin,
  ],
  [ScreenId.VpLifecycleAnalytics]: [
    PortalRole.Leadership,
    PortalRole.QualityAssurance,
    PortalRole.Admin,
  ],
  [ScreenId.QualityAssuranceOffice]: [
    PortalRole.QualityAssurance,
    PortalRole.Leadership,
    PortalRole.School,
    PortalRole.Admin,
  ],
  [ScreenId.SystemLifecycleGovernance]: [PortalRole.Leadership, PortalRole.Admin],
  [ScreenId.UsersPermissionsAudit]: [PortalRole.Admin],
  [ScreenId.TechnicalSupport]: [PortalRole.Admin],
};

interface PortalContextValue {
  activeScreen: ScreenId;
  navigate: (screen: ScreenId, preferredRole?: PortalRole) => void;
  canGoBack: boolean;
  goBack: () => void;
  printDocKey: PrintDocKey;
  setPrintDocKey: (key: PrintDocKey) => void;
  printStudentId: string;
  setPrintStudentId: (studentId: string) => void;
  selectedStudentFileId: string;
  setSelectedStudentFileId: (studentId: string) => void;
  studentFileReturnScreen: ScreenId | null;
  studentFileInitialTab: 'overview' | 'transcript' | 'progress' | 'clearance' | 'certificate';
  openStudentFilePage: (
    studentId: string,
    returnTo?: ScreenId,
    initialTab?: 'overview' | 'transcript' | 'progress' | 'clearance' | 'certificate',
    preferredRole?: PortalRole,
  ) => void;
  clearStudentFileReturn: () => void;
  toastMessage: string | null;
  showToast: (message: string) => void;
  dismissToast: () => void;

  // Theme State
  darkMode: boolean;
  toggleDarkMode: () => void;

  // Auth & RBAC State
  firebaseUser: User | null;
  userProfile: UserProfileState | null;
  sessionRole: PortalRole | null;
  isDemoSession: boolean;
  isPortalAdmin: boolean;
  canAccessRole: (targetRole: PortalRole) => boolean;
  authLoading: boolean;
  enterDemoPortal: (targetScreen: ScreenId, role: PortalRole) => void;
  signInWithGoogle: (targetScreen?: ScreenId, preferredRole?: PortalRole) => Promise<void>;
  signOutUser: () => Promise<void>;

  // Student Portal State
  requests: ElectronicRequest[];
  addRequest: (title: string, department: string) => void;
  processElectronicRequest: (
    requestId: string,
    status: 'ready' | 'approved',
    statusLabel: string,
    actorLabel?: string,
  ) => void;
  offeredCourses: OfferedCourse[];
  toggleCourseSelection: (code: string) => void;
  switchCourseGroup: (courseKey: string) => void;
  registrationConfirmed: boolean;
  confirmRegistration: (isDraft: boolean) => void;
  transcript: TranscriptRecord[];
  exams: ExamScheduleItem[];

  // Thesis Student State
  thesisTitle: string;
  updateThesisTitle: (newTitle: string) => void;
  thesisProgress: number;
  uploadThesisDraft: (chapterName: string) => void;
  libraryDeposited: boolean;

  // Finance & Renewal State
  invoices: InvoiceItem[];
  studentInvoicesById: Record<string, InvoiceItem[]>;
  financeAccounts: FinanceStudentAccount[];
  tuitionPaid: boolean;
  renewalStatus: 'pending' | 'renewed' | 'frozen';
  selectedReceiptId: string;
  setSelectedReceiptId: (receiptId: string) => void;
  payCurrentInvoice: (
    method: string,
    options?: { invoiceId?: string; referenceNumber?: string },
  ) => void;
  requestFinancialDeferment: (reason: string, installmentPlan: string) => void;
  verifyFinancePayment: (studentId: string, receiptCode?: string) => void;
  issueStudentFeeInvoice: (studentId: string, description: string, amount: number) => void;
  feeCatalog: FeePolicyItem[];
  upsertFeePolicyItem: (item: FeePolicyItem) => boolean;
  toggleFeePolicyActive: (feeId: string) => void;
  imposeFeeAssessment: (params: {
    feeCode?: string;
    description: string;
    amount: number;
    scope: FeeImpositionScope;
    studentId?: string;
    programFilter?: string;
    dueDate?: string;
    activateHold?: boolean;
  }) => boolean;
  toggleFinancialHold: (studentId: string, reason?: string) => void;
  reviewFinancialDefermentRequest: (requestId: string, decision: 'approved' | 'rejected') => void;
  completeEnrollmentRenewal: (
    requestType: 'renewal' | 'freeze',
    methodLabel: string,
  ) => void;

  // Professor & Supervisor State
  professorApprovals: RegistrationApprovalRow[];
  handleProfessorApproval: (studentId: string, action: 'approved' | 'returned') => void;
  gradeRows: StudentGradeRow[];
  updateGradeRow: (studentId: string, field: 'coursework' | 'finalExam', value: number) => void;
  gradesSubmittedToDept: boolean;
  submitGradesToDepartment: () => void;
  coTaughtScores: Record<string, Record<string, number[]>>;
  submittedCoTaughtKeys: Record<string, boolean>;
  getStudentCoTaughtScores: (
    sectionId: string,
    studentId: string,
    instructorCount: number,
    rowIdx: number,
  ) => number[];
  updateCoTaughtGradeScore: (
    section: ApprovedScheduleEntry,
    studentId: string,
    studentName: string,
    instructorIdx: number,
    instructorCount: number,
    rowIdx: number,
    nextVal: number,
  ) => void;
  submitCoTaughtGradeSheet: (
    section: ApprovedScheduleEntry,
    roster: Array<{ studentId: string; studentName: string }>,
  ) => void;
  getStudentSectionAttendanceEligibility: (
    sectionId: string,
    studentId: string,
  ) => StudentAttendanceEligibility;
  attendanceSessions: AttendanceSessionRecord[];
  getCourseGroupStudents: (section: ApprovedScheduleEntry) => CourseGroupRosterStudent[];
  saveCourseGroupAttendanceSession: (params: {
    sectionId: string;
    courseCode: string;
    groupCode?: string;
    courseName: string;
    instructorName?: string;
    sessionDate: string;
    topic: string;
    presentStudentIds: string[];
    excusedStudentIds: string[];
    rosterStudentIds: string[];
    studentNotes: Record<string, string>;
  }) => AttendanceSessionRecord | null;
  supervisedStudents: SupervisedStudent[];
  recommendStudentForDefense: (studentId: string) => void;
  supervisionTrack: 'msc' | 'phd';
  setSupervisionTrack: (track: 'msc' | 'phd') => void;
  supervisionReports: SupervisionReport[];
  addSupervisionReport: (title: string, progress: number, notes: string) => void;

  // Department, Coordinators, Student Files, Curriculum & Faculty State
  committeeProposals: CommitteeProposal[];
  approveCommitteeProposal: (id: string) => void;
  deptGradeSheets: DepartmentGradeSheet[];
  approveDeptGradeSheet: (code: string) => void;
  approveExamsOfficeGradeSheet: (code: string) => void;
  batchSealReadyGradeSheets: () => number;
  coordinatorAssignments: ProgramCoordinatorAssignment[];
  assignProgramCoordinator: (programKey: 'msc' | 'phd' | 'diploma', coordinatorName: string) => void;
  coordinatorSyllabi: CoordinatorSyllabusItem[];
  recommendSyllabusToDept: (code: string) => void;
  approveSyllabusByDept: (code: string) => void;
  coordinatorEquivalencies: CoordinatorEquivalencyItem[];
  recommendEquivalencyToDept: (id: string) => void;
  approveEquivalencyByDept: (id: string) => void;
  departmentStudentFiles: DepartmentStudentFile[];
  approvedSemesterSchedule: ApprovedScheduleEntry[];
  upsertScheduleSection: (entry: ApprovedScheduleEntry) => boolean;
  updateScheduleSectionInstructors: (
    sectionKey: string,
    groupCode: string | undefined,
    instructors: CourseInstructorAssignment[],
  ) => boolean;
  studentEnrollmentQueue: StudentCourseEnrollmentRequest[];
  isEnrollmentCalendarWindowOpen: boolean;
  getEnrollmentEligibility: (req: StudentCourseEnrollmentRequest) => EnrollmentGateCheckResult;
  approveStudentCourseEnrollment: (
    studentId: string,
    action: 'approved' | 'returned',
    reasonNote?: string,
  ) => void;
  approveAllEligibleEnrollments: () => void;
  coordinatorAlerts: CoordinatorEnrollmentAlert[];
  autoNotifyCoordinators: boolean;
  setAutoNotifyCoordinators: (enabled: boolean) => void;
  notifyCoordinatorForEnrollment: (studentId: string, customNote?: string) => void;
  acknowledgeCoordinatorAlert: (alertId: string) => void;
  acknowledgeAllCoordinatorAlerts: () => void;
  programCourses: Record<'msc' | 'phd' | 'diploma', ProgramCourse[]>;
  addProgramCourse: (program: 'msc' | 'phd' | 'diploma', course: ProgramCourse) => boolean;
  facultyMembers: FacultyMemberState[];
  addFacultyMember: (
    member: Omit<
      FacultyMemberState,
      | 'id'
      | 'academicId'
      | 'teachingLoad'
      | 'supervisionLoad'
      | 'adminRoleCategory'
      | 'adminPositionTitle'
      | 'adminAssignmentDecree'
      | 'adminAssignmentStartDate'
      | 'adminAssignments'
      | 'specialization'
      | 'qualification'
      | 'graduatedFrom'
      | 'graduationYear'
      | 'researchInterests'
      | 'appointmentDate'
      | 'decreeNumber'
      | 'email'
      | 'phone'
      | 'adminNotes'
      | 'lastUpdatedAt'
    > & {
      academicId?: string;
      teachingLoad?: string;
      supervisionLoad?: string;
      adminRoleCategory?: AdminRoleCategory;
      adminPositionTitle?: string;
      adminAssignmentDecree?: string;
      adminAssignmentStartDate?: string;
      adminAssignments?: string;
      specialization?: string;
      qualification?: string;
      graduatedFrom?: string;
      graduationYear?: string;
      researchInterests?: string;
      appointmentDate?: string;
      decreeNumber?: string;
      email?: string;
      phone?: string;
      adminNotes?: string;
    },
  ) => FacultyMemberState;
  updateFacultyMemberProfile: (
    facultyId: string,
    updates: Partial<Omit<FacultyMemberState, 'id' | 'typeKey'>>,
  ) => boolean;
  addFacultyAssignment: (facultyId: string, assignmentLabel: string) => boolean;
  promoteFacultyMember: (facultyId: string, newRank: FacultyMemberState['rank']) => void;
  transferFacultySchool: (facultyId: string, targetSchool: string, targetDepartment: string) => void;
  updateFacultyStatus: (facultyId: string, nextStatus: string) => void;
  renewCollaboratorContract: (facultyId: string, termLabel: string) => void;

  // Registrar, Alumni & Calendar State
  alumniCandidates: AlumniCandidate[];
  issueAlumniCertificate: (studentId: string) => void;
  admissions: AdmissionApplicant[];
  issueAdmissionUniversityId: (nationalId: string) => void;
  semesterPhases: SemesterPhase[];
  toggleSemesterPhase: (id: number) => void;
  academicTerms: AcademicTermOption[];
  addAcademicTerm: (year: string, label: string) => void;

  // Executive Leadership Decisions & Live RBAC Governance Matrix + System Users
  vpDecisions: Record<string, boolean>;
  approveVpDecision: (decisionKey: string, actorLabel: string, detail: string) => void;
  rbacMatrix: Record<PortalRole, Record<RbacGateId, boolean>>;
  toggleRbacGate: (role: PortalRole, gateId: RbacGateId) => void;
  resetRbacMatrix: () => void;
  saveRbacMatrix: () => Promise<void>;
  systemUsers: SystemUserRecord[];
  addSystemUser: (user: Omit<SystemUserRecord, 'id' | 'active' | 'lastLogin'>) => SystemUserRecord | null;
  toggleSystemUserActive: (userId: string) => void;
  updateSystemUserRole: (userId: string, nextRole: PortalRole) => void;

  // Automated Grade-Driven Academic Lifecycle Trigger Engine
  lifecycleTriggerRules: LifecycleTriggerRule[];
  academicEngineConfig: AcademicEngineConfig;
  customAcademicRules: CustomAcademicRule[];
  autoLifecycleTriggersEnabled: boolean;
  setAutoLifecycleTriggersEnabled: (enabled: boolean) => void;
  toggleLifecycleTriggerRule: (ruleId: LifecycleTriggerRuleId) => void;
  updateLifecycleRuleThreshold: (
    ruleId: LifecycleTriggerRuleId,
    updates: Partial<
      Pick<
        LifecycleTriggerRule,
        | 'minPassScore'
        | 'minGpa'
        | 'minCreditsForResearch'
        | 'minResearchProgressForResearch'
        | 'minThesisProgressForDefense'
      >
    >,
  ) => void;
  updateAcademicEngineConfig: (updates: Partial<AcademicEngineConfig>) => void;
  addCustomAcademicRule: (rule: Omit<CustomAcademicRule, 'id'>) => CustomAcademicRule | null;
  updateCustomAcademicRule: (
    ruleId: string,
    updates: Partial<Omit<CustomAcademicRule, 'id'>>,
  ) => void;
  toggleCustomAcademicRule: (ruleId: string) => void;
  deleteCustomAcademicRule: (ruleId: string) => void;
  resetLifecycleTriggerRules: () => void;
  studentLifecycleCards: StudentLifecycleCardState[];
  lifecycleTransitionHistory: StudentLifecycleTransitionEvent[];
  lifecycleLastRunAt: string;
  runLifecycleTriggerScan: (manualTriggerLabel?: string) => number;
  recordSnapshotExport: (params: {
    scope: 'config' | 'full';
    fileName: string;
    checksumPrefix: string;
  }) => void;

  // Smart ID Cards & Record Linkage
  smartCards: SmartCardRecord[];
  smartCardBundles: SmartCardLinkedBundle[];
  getSmartCardBundle: (holderId: string) => SmartCardLinkedBundle | undefined;
  rotateSmartCardQr: (holderId: string) => void;
  toggleSmartCardStatus: (
    holderId: string,
    nextStatus: 'active' | 'suspended' | 'expired',
    reason?: string,
  ) => void;
  renewSmartCardValidity: (holderId: string) => void;
  issueSmartCardForHolder: (holderId: string) => SmartCardRecord | null;
  verifySmartCardToken: (tokenOrId: string) => SmartCardVerificationResult;

  // Academic Actions, Support & Audit
  academicActions: AcademicActionState[];
  submitAcademicAction: (action: Omit<AcademicActionState, 'id' | 'date'>) => AcademicActionState | null;
  updateAcademicActionStatus: (
    actionId: string,
    status: 'pending' | 'under_review' | 'approved' | 'rejected',
    statusLabel: string,
    options?: {
      decisionNote?: string;
      actorLabel?: string;
      notifyStudent?: boolean;
      notificationTitle?: string;
      notificationMessage?: string;
    },
  ) => AcademicActionState | null;
  sendStudentActionNotification: (
    actionId: string,
    title: string,
    message: string,
    actorLabel?: string,
  ) => AcademicActionState | null;
  studentInboxMessages: StudentInboxMessage[];
  markStudentMessageRead: (id: string) => void;
  markAllStudentMessagesRead: () => void;
  supportTickets: SupportTicketState[];
  createSupportTicket: (subject: string, requester: string, priority: 'عالية' | 'متوسطة') => SupportTicketState;
  closeSupportTicket: (id: string) => void;
  auditEntries: AuditEntry[];
  academicActivityLogs: AcademicActivityLogEntry[];
  recordAuditAction: (actor: string, type: 'تعديل' | 'اعتماد' | 'صلاحية', detail: string) => void;

  // Quality Assurance & Performance Evaluation Office
  qualityEvaluations: QualityEvaluationRecord[];
  qualityFindings: QualityAuditFinding[];
  addQualityEvaluation: (
    evaluation: Omit<QualityEvaluationRecord, 'id' | 'evaluatedAt'>,
  ) => QualityEvaluationRecord | null;
  addQualityFinding: (
    finding: Omit<QualityAuditFinding, 'id' | 'code' | 'status' | 'updatedAt'>,
  ) => QualityAuditFinding | null;
  updateQualityFindingStatus: (findingId: string, nextStatus: QualityAuditFinding['status']) => void;

  // Notifications
  notifications: PortalNotification[];
  markAllNotificationsRead: () => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [activeScreen, setActiveScreen] = useState<ScreenId>(ScreenId.UnifiedLogin);
  const [screenHistory, setScreenHistory] = useState<ScreenId[]>([]);
  const [printDocKey, setPrintDocKey] = useState<PrintDocKey>('transcript');
  const [printStudentId, setPrintStudentId] = useState<string>('LA-2025-1042');
  const [selectedStudentFileId, setSelectedStudentFileId] = useState<string>('LA-2025-1042');
  const [studentFileReturnScreen, setStudentFileReturnScreen] = useState<ScreenId | null>(null);
  const [studentFileInitialTab, setStudentFileInitialTab] = useState<
    'overview' | 'transcript' | 'progress' | 'clearance' | 'certificate'
  >('overview');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfileState] = useState<UserProfileState | null>(null);
  const [sessionRole, setSessionRole] = useState<PortalRole | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('la_portal_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const profileEnsureInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const ensuredProfileUidsRef = useRef<Set<string>>(new Set());
  const auditCounterRef = useRef(0);
  const activityCounterRef = useRef(0);
  const enginePolicyBaselineRef = useRef<AcademicEngineConfig | null>(null);
  const enginePolicyLogTimerRef = useRef<number | null>(null);
  const customRuleThresholdBaselineRef = useRef<Map<string, number>>(new Map());
  const customRuleThresholdTimerRef = useRef<Map<string, number>>(new Map());
  const gradeEditBaselineRef = useRef<Map<string, number>>(new Map());
  const gradeEditTimerRef = useRef<Map<string, number>>(new Map());
  const knownDecisionDocIdsRef = useRef<Set<string>>(new Set());
  const knownGradeDocIdsRef = useRef<Set<string>>(new Set());
  const knownAttendanceDocIdsRef = useRef<Set<string>>(new Set());
  const knownSysUserDocIdsRef = useRef<Set<string>>(new Set());
  const lastLifecycleSignatureRef = useRef<string>('');

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('la_portal_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode((prev) => !prev);
  };

  const [requests, setRequests] = useState<ElectronicRequest[]>(INITIAL_REQUESTS);
  const [offeredCourses, setOfferedCourses] = useState<OfferedCourse[]>(INITIAL_OFFERED_COURSES);
  const [approvedSemesterSchedule, setApprovedSemesterSchedule] = useState<ApprovedScheduleEntry[]>(
    INITIAL_APPROVED_SCHEDULE,
  );
  const [registrationConfirmed, setRegistrationConfirmed] = useState(false);
  const [transcript] = useState<TranscriptRecord[]>(INITIAL_TRANSCRIPT);
  const [exams] = useState<ExamScheduleItem[]>(INITIAL_EXAMS);

  const [thesisTitle, setThesisTitle] = useState(
    'نموذج مقترح لتأمين المعاملات الإلكترونية في المؤسسات التعليمية الليبية باستخدام معمارية الخدمات المصغرة',
  );
  const [thesisProgress, setThesisProgress] = useState(65);
  const [libraryDeposited, setLibraryDeposited] = useState(false);

  const [studentInvoicesById, setStudentInvoicesById] = useState<Record<string, InvoiceItem[]>>(
    INITIAL_STUDENT_INVOICES,
  );
  const invoices = studentInvoicesById['LA-2025-1042'] ?? INITIAL_INVOICES;
  const updateStudentInvoices = (
    studentId: string,
    updater: (prev: InvoiceItem[]) => InvoiceItem[],
  ) => {
    setStudentInvoicesById((prev) => ({
      ...prev,
      [studentId]: updater(prev[studentId] || []),
    }));
  };
  const [feeCatalog, setFeeCatalog] = useState<FeePolicyItem[]>(INITIAL_FEE_CATALOG);
  const [financeAccounts, setFinanceAccounts] = useState<FinanceStudentAccount[]>(
    INITIAL_FINANCE_STUDENT_ACCOUNTS,
  );
  const [tuitionPaid, setTuitionPaid] = useState(false);
  const [renewalStatus, setRenewalStatus] = useState<'pending' | 'renewed' | 'frozen'>('pending');
  const [selectedReceiptId, setSelectedReceiptId] = useState<string>('RCP-2026-1120');

  const [professorApprovals, setProfessorApprovals] = useState<RegistrationApprovalRow[]>(
    INITIAL_PROFESSOR_APPROVALS,
  );
  const [gradeRows, setGradeRows] = useState<StudentGradeRow[]>(INITIAL_GRADE_ROWS);
  const [gradesSubmittedToDept, setGradesSubmittedToDept] = useState(false);
  const [coTaughtScores, setCoTaughtScores] = useState<Record<string, Record<string, number[]>>>({});
  const [submittedCoTaughtKeys, setSubmittedCoTaughtKeys] = useState<Record<string, boolean>>({});
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSessionRecord[]>(
    INITIAL_ATTENDANCE_SESSIONS,
  );
  const [supervisedStudents, setSupervisedStudents] = useState<SupervisedStudent[]>(
    INITIAL_SUPERVISED_STUDENTS,
  );
  const [supervisionTrack, setSupervisionTrack] = useState<'msc' | 'phd'>('msc');
  const [supervisionReports, setSupervisionReports] = useState<SupervisionReport[]>(
    INITIAL_SUPERVISION_REPORTS,
  );

  const [committeeProposals, setCommitteeProposals] = useState<CommitteeProposal[]>(
    INITIAL_COMMITTEE_PROPOSALS,
  );
  const [deptGradeSheets, setDeptGradeSheets] = useState<DepartmentGradeSheet[]>(
    INITIAL_DEPT_GRADE_SHEETS,
  );
  const [coordinatorAssignments, setCoordinatorAssignments] = useState<
    ProgramCoordinatorAssignment[]
  >(INITIAL_COORDINATOR_ASSIGNMENTS);
  const [coordinatorSyllabi, setCoordinatorSyllabi] = useState<CoordinatorSyllabusItem[]>(
    INITIAL_COORDINATOR_SYLLABI,
  );
  const [coordinatorEquivalencies, setCoordinatorEquivalencies] = useState<
    CoordinatorEquivalencyItem[]
  >(INITIAL_COORDINATOR_EQUIVALENCIES);
  const [deptEnrollmentDecisions, setDeptEnrollmentDecisions] = useState<
    Record<string, 'pending' | 'approved' | 'returned'>
  >({});
  const [coordinatorAlerts, setCoordinatorAlerts] = useState<CoordinatorEnrollmentAlert[]>(
    INITIAL_COORDINATOR_ALERTS,
  );
  const [autoNotifyCoordinators, setAutoNotifyCoordinators] = useState(true);
  const [programCourses, setProgramCourses] =
    useState<Record<'msc' | 'phd' | 'diploma', ProgramCourse[]>>(INITIAL_PROGRAM_COURSES);

  const [facultyMembers, setFacultyMembers] = useState<FacultyMemberState[]>(INITIAL_FACULTY_MEMBERS);
  const [alumniCandidates, setAlumniCandidates] = useState<AlumniCandidate[]>(INITIAL_ALUMNI);
  const [admissions, setAdmissions] = useState<AdmissionApplicant[]>(INITIAL_ADMISSIONS);
  const [semesterPhases, setSemesterPhases] = useState<SemesterPhase[]>(INITIAL_PHASES);
  const [academicTerms, setAcademicTerms] = useState<AcademicTermOption[]>(INITIAL_TERMS);
  const [notifications, setNotifications] = useState<PortalNotification[]>(INITIAL_NOTIFICATIONS);
  const [studentInboxMessages, setStudentInboxMessages] = useState<StudentInboxMessage[]>(
    INITIAL_STUDENT_INBOX_MESSAGES,
  );
  const [academicActions, setAcademicActions] =
    useState<AcademicActionState[]>(INITIAL_ACADEMIC_ACTIONS);
  const [supportTickets, setSupportTickets] =
    useState<SupportTicketState[]>(INITIAL_SUPPORT_TICKETS);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(INITIAL_AUDIT_ENTRIES);
  const [academicActivityLogs, setAcademicActivityLogs] = useState<AcademicActivityLogEntry[]>(
    INITIAL_ACADEMIC_ACTIVITY_LOGS,
  );
  const [vpDecisions, setVpDecisions] = useState<Record<string, boolean>>({});
  const [rbacMatrix, setRbacMatrix] =
    useState<Record<PortalRole, Record<RbacGateId, boolean>>>(INITIAL_RBAC_MATRIX);
  const [systemUsers, setSystemUsers] = useState<SystemUserRecord[]>(INITIAL_SYSTEM_USERS);
  const [qualityEvaluations, setQualityEvaluations] = useState<QualityEvaluationRecord[]>(() => {
    try {
      const saved = window.localStorage.getItem('la_quality_evaluations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as QualityEvaluationRecord[];
        }
      }
    } catch {
      // Ignore storage error
    }
    return INITIAL_QUALITY_EVALUATIONS;
  });
  const [qualityFindings, setQualityFindings] = useState<QualityAuditFinding[]>(() => {
    try {
      const saved = window.localStorage.getItem('la_quality_findings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as QualityAuditFinding[];
        }
      }
    } catch {
      // Ignore storage error
    }
    return INITIAL_QUALITY_FINDINGS;
  });
  const [smartCards, setSmartCards] = useState<SmartCardRecord[]>(INITIAL_SMART_CARDS);
  const [lifecycleTriggerRules, setLifecycleTriggerRules] = useState<LifecycleTriggerRule[]>(
    INITIAL_LIFECYCLE_TRIGGER_RULES,
  );
  const [academicEngineConfig, setAcademicEngineConfig] = useState<AcademicEngineConfig>(
    INITIAL_ACADEMIC_ENGINE_CONFIG,
  );
  const [customAcademicRules, setCustomAcademicRules] = useState<CustomAcademicRule[]>([]);
  const [autoLifecycleTriggersEnabled, setAutoLifecycleTriggersEnabledState] = useState(true);
  const [lifecycleLastRunAt, setLifecycleLastRunAt] = useState('2026/12/04 10:00:00');
  const enginePolicyWriteTimerRef = useRef<number | null>(null);
  const customRuleDocIdMapRef = useRef<Map<string, string>>(new Map());
  const [studentLifecycleCards, setStudentLifecycleCards] = useState<StudentLifecycleCardState[]>(
    () =>
      evaluateStudentLifecycleCards({
        rules: INITIAL_LIFECYCLE_TRIGGER_RULES,
        engineConfig: INITIAL_ACADEMIC_ENGINE_CONFIG,
        customRules: [],
        departmentStudentFiles: INITIAL_DEPT_STUDENT_FILES,
        gradeRows: INITIAL_GRADE_ROWS,
        deptGradeSheets: INITIAL_DEPT_GRADE_SHEETS,
        supervisedStudents: INITIAL_SUPERVISED_STUDENTS,
        academicActions: INITIAL_ACADEMIC_ACTIONS,
        alumniCandidates: INITIAL_ALUMNI,
        committeeProposals: INITIAL_COMMITTEE_PROPOSALS,
        vpDecisions: {},
        smartCards: INITIAL_SMART_CARDS,
        timestampLabel: '2026/12/04 10:00:00',
      }),
  );
  const [lifecycleTransitionHistory, setLifecycleTransitionHistory] = useState<
    StudentLifecycleTransitionEvent[]
  >([
    {
      id: 'TRG-INIT-001',
      studentId: 'LA-2024-0612',
      studentName: 'هدى مفتاح الشيباني',
      fromStage: 'defense_committee_ready',
      toStage: 'graduation_cleared',
      ruleId: 'RULE_GRADUATION_CLEARED',
      ruleName: 'الاعتماد التلقائي للتخرج وبراءة الذمة',
      triggerReason: 'قفل محاضر SE-601..624 (95%، 91%، 94%) + اكتمال براءة الذمة (4/4)',
      triggeringCourses: ['SE-601 (95%)', 'SE-624 (91%)', 'SE-605 (94%)'],
      timestamp: '2026/12/04 09:40:12',
      automated: true,
    },
    {
      id: 'TRG-INIT-002',
      studentId: 'LA-2025-1114',
      studentName: 'مريم عبد السلام الفيتوري',
      fromStage: 'coursework_in_progress',
      toStage: 'academic_review_hold',
      ruleId: 'RULE_IC_FAIL_HOLD',
      ruleName: 'رصد تعثر / غير مكمل (< 70% أو IC)',
      triggerReason: 'تسجيل طلب امتحان غير مكمل (IC) في مقرر SE-602 لحين رصد الدرجة النهائية',
      triggeringCourses: ['SE-602 (IC)'],
      timestamp: '2026/12/02 14:18:00',
      automated: true,
    },
  ]);
  const lifecycleStageSnapshotRef = useRef<Record<string, AcademicLifecycleStageId> | null>(null);
  const lifecycleHistoryCounterRef = useRef(0);

  const dismissToast = () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  };

  const showToast = (message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(message);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 4200);
  };

  const canPersistToCloud = Boolean(firebaseUser && firebaseUser.emailVerified && !isDemoSession);

  const resolveEffectiveRole = (): PortalRole =>
    sessionRole || userProfile?.portalRole || PortalRole.Student;

  const resolveActorLabel = (fallbackActor: string): string => {
    const activeRole = resolveEffectiveRole();
    const player = SYSTEM_PLAYERS.find((p) => p.role === activeRole);
    const firebaseLabel = firebaseUser?.displayName?.trim();
    const profileCode = userProfile?.universityCode?.trim();
    const derivedActor = player
      ? `${firebaseLabel || player.actorName} (${profileCode || player.actorCode})`
      : firebaseLabel || 'مستخدم النظام';

    if (
      fallbackActor &&
      fallbackActor.trim().length >= 2 &&
      (!player || fallbackActor.includes(player.actorCode) || fallbackActor.includes('AUTO-501'))
    ) {
      return firebaseLabel && !fallbackActor.includes(firebaseLabel) && !fallbackActor.includes('AUTO-501')
        ? `${fallbackActor} • [${firebaseLabel}]`
        : fallbackActor;
    }
    return derivedActor;
  };

  const checkPermission = (
    allowedRoles: PortalRole[],
    gateId?: RbacGateId,
    actionLabel = 'تنفيذ هذا الإجراء',
  ): boolean => {
    const activeRole = resolveEffectiveRole();
    if (userProfile?.active === false) {
      showToast('الحساب معطّل حالياً من قبل مسؤول النظام ولا يمكنه إجراء تعديلات.');
      return false;
    }
    if (!allowedRoles.includes(activeRole)) {
      showToast(
        activeRole === PortalRole.Admin
          ? `التزاماً بمبدأ الفصل بين المهام (SoD)، دور مدير النظم للرقابة التقنية ولا يخوّل ${actionLabel}.`
          : `صلاحيات الدور النشط (${activeRole}) لا تخوّل ${actionLabel}.`,
      );
      return false;
    }
    if (gateId && !rbacMatrix[activeRole]?.[gateId]) {
      showToast(`الصلاحية (${gateId}) موقوفة حالياً لهذا الدور في مصفوفة RBAC.`);
      return false;
    }
    return true;
  };

  // Helper: persist audit entry to Firestore when verified user is signed in
  const persistAuditLog = async (
    uid: string,
    actor: string,
    actionType: 'تعديل' | 'اعتماد' | 'صلاحية',
    detail: string,
    actorRole: string,
  ) => {
    auditCounterRef.current += 1;
    const logId = sanitizeDocId(`AUD_${Date.now()}_${auditCounterRef.current}`);
    const path = `audit_logs/${logId}`;
    try {
      await setDoc(doc(db, 'audit_logs', logId), {
        ownerId: uid,
        actor: clampStr(actor, 120) || 'مستخدم النظام',
        actorUid: clampStr(uid, 128),
        actorRole: clampStr(actorRole, 40),
        actionType,
        detail: clampStr(detail, 300) || 'إجراء أكاديمي',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const recordAuditAction = (
    actor: string,
    type: 'تعديل' | 'اعتماد' | 'صلاحية',
    detail: string,
  ) => {
    const resolvedActor = resolveActorLabel(actor);
    const activeRole = resolveEffectiveRole();
    const stamp = formatDateTimeStamp();
    const entry: AuditEntry = {
      id: `AUD-${902 + auditEntries.length}`,
      timestamp: stamp,
      actor: resolvedActor,
      type,
      detail,
    };
    setAuditEntries((prev) => [entry, ...prev]);

    if (canPersistToCloud && firebaseUser) {
      void persistAuditLog(firebaseUser.uid, resolvedActor, type, detail, activeRole).catch((err) => {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  const formatAcademicValue = (key: keyof AcademicEngineConfig, val: number): string => {
    if (key === 'warningGpaThreshold' || key === 'minGpa') {
      return `${val.toFixed(2)} GPA`;
    }
    if (key === 'maxAllowedWarnings') {
      return `${val} إنذار`;
    }
    if (key === 'minCreditsForResearch') {
      return `${val} ساعة`;
    }
    return `${val}%`;
  };

  const persistAcademicActivityLog = async (
    uid: string,
    entry: AcademicActivityLogEntry,
  ) => {
    const docId = sanitizeDocId(entry.id);
    const path = `academic_activity_logs/${docId}`;
    try {
      await setDoc(doc(db, 'academic_activity_logs', docId), {
        ownerId: uid,
        logCode: clampStr(entry.id, 48),
        category: entry.category,
        settingKey: clampStr(entry.settingKey, 80) || 'academic_setting',
        settingLabel: clampStr(entry.settingLabel, 140) || 'تعديل إعداد أكاديمي',
        targetLabel: clampStr(entry.targetLabel, 140) || 'النظام الأكاديمي',
        previousValue: clampStr(entry.previousValue, 160) || 'غير محدد',
        newValue: clampStr(entry.newValue, 160) || 'محدّث',
        summary: clampStr(entry.summary, 320) || 'تعديل إعداد في المنظومة الأكاديمية',
        actorName: clampStr(entry.actorName, 120) || 'مستخدم النظام',
        actorRole: entry.actorRole,
        sourceScreen: clampStr(entry.sourceScreen, 120) || 'حوكمة دورة الحياة والمحرك',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const recordAcademicActivity = (params: {
    category: AcademicActivityCategory;
    settingKey: string;
    settingLabel: string;
    targetLabel: string;
    previousValue: string;
    newValue: string;
    summary: string;
    actorOverride?: string;
    sourceScreen?: string;
  }) => {
    activityCounterRef.current += 1;
    const activeRole = resolveEffectiveRole();
    const resolvedActor = resolveActorLabel(params.actorOverride || '');
    const stamp = formatDateTimeStamp();
    const logId = `ACT-${Date.now()}-${activityCounterRef.current}`;
    const entry: AcademicActivityLogEntry = {
      id: logId,
      timestamp: stamp,
      category: params.category,
      settingKey: params.settingKey,
      settingLabel: params.settingLabel,
      targetLabel: params.targetLabel,
      previousValue: params.previousValue,
      newValue: params.newValue,
      summary: params.summary,
      actorName: resolvedActor,
      actorRole: activeRole,
      sourceScreen: params.sourceScreen || 'حوكمة دورة الحياة والمحرك',
    };
    setAcademicActivityLogs((prev) => [entry, ...prev].slice(0, 200));

    if (canPersistToCloud && firebaseUser) {
      void persistAcademicActivityLog(firebaseUser.uid, entry);
    }
  };

  const scheduleEngineConfigDiffLogs = (
    prevSnapshot: AcademicEngineConfig,
    nextConfig: AcademicEngineConfig,
    targetLabel: string,
  ) => {
    if (!enginePolicyBaselineRef.current) {
      enginePolicyBaselineRef.current = { ...prevSnapshot };
    }
    if (enginePolicyLogTimerRef.current !== null) {
      window.clearTimeout(enginePolicyLogTimerRef.current);
    }
    const latestSnapshot = { ...nextConfig };
    enginePolicyLogTimerRef.current = window.setTimeout(() => {
      enginePolicyLogTimerRef.current = null;
      const baseline = enginePolicyBaselineRef.current;
      enginePolicyBaselineRef.current = null;
      if (!baseline) return;

      (Object.keys(ACADEMIC_ENGINE_FIELD_META) as Array<keyof AcademicEngineConfig>).forEach((key) => {
        if (baseline[key] !== latestSnapshot[key]) {
          const meta = ACADEMIC_ENGINE_FIELD_META[key];
          const prevStr = formatAcademicValue(key, baseline[key]);
          const nextStr = formatAcademicValue(key, latestSnapshot[key]);
          recordAcademicActivity({
            category: meta.category,
            settingKey: key,
            settingLabel: meta.label,
            targetLabel,
            previousValue: prevStr,
            newValue: nextStr,
            summary: `تعديل "${meta.label}" من ${prevStr} إلى ${nextStr} مع إعادة تقييم بطاقات الطلبة`,
            sourceScreen: 'حوكمة دورة الحياة والمحرك',
          });
        }
      });
    }, 900);
  };

  // Bootstrap User Profile & Private PII on Google Sign-In (deduplicated per uid)
  const ensureUserProfile = async (user: User) => {
    if (!user.emailVerified) return;
    if (ensuredProfileUidsRef.current.has(user.uid)) return;

    const existingTask = profileEnsureInFlightRef.current.get(user.uid);
    if (existingTask) {
      await existingTask;
      return;
    }

    const task = (async () => {
      const userPath = `users/${user.uid}`;
      const privatePath = `users/${user.uid}/private/profile`;
      const userRef = doc(db, 'users', user.uid);
      const privRef = doc(db, 'users', user.uid, 'private', 'profile');

      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (!userSnap.exists()) {
        const safeDisplayName = clampStr(user.displayName || '', 120) || 'مستخدم البوابة';
        const isBootstrap = Boolean(
          user.emailVerified && user.email && BOOTSTRAP_ADMIN_EMAILS.has(user.email),
        );
        const defaultRole = isBootstrap ? PortalRole.Admin : PortalRole.Student;
        const uniqueStudentCode = `STU-${user.uid.slice(0, 8).toUpperCase()}`;
        try {
          await setDoc(userRef, {
            ownerId: user.uid,
            displayName: safeDisplayName,
            portalRole: defaultRole,
            universityCode: isBootstrap ? 'SYS-ADM-01' : uniqueStudentCode,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, userPath);
        }
      }

      let privSnap;
      try {
        privSnap = await getDoc(privRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, privatePath);
      }

      if (!privSnap.exists()) {
        const trimmedEmail = clampStr(user.email || '', 160);
        if (trimmedEmail.length >= 3) {
          try {
            await setDoc(privRef, {
              ownerId: user.uid,
              email: trimmedEmail,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, privatePath);
          }
        }
      }

      ensuredProfileUidsRef.current.add(user.uid);
    })();

    profileEnsureInFlightRef.current.set(user.uid, task);
    try {
      await task;
    } finally {
      profileEnsureInFlightRef.current.delete(user.uid);
    }
  };

  // Monitor Auth State
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void ensureUserProfile(user).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        ensuredProfileUidsRef.current.clear();
        setUserProfileState(null);
        setSessionRole(null);
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore Listeners ONLY when auth is ready and user is authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const userDocRef = doc(db, 'users', uid);
    const unsubUser = onSnapshot(
      userDocRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        const roleVal = Object.values(PortalRole).includes(data.portalRole as PortalRole)
          ? (data.portalRole as PortalRole)
          : PortalRole.Student;
        setUserProfileState({
          displayName: String(data.displayName || firebaseUser.displayName || 'مستخدم البوابة'),
          portalRole: roleVal,
          universityCode: String(data.universityCode || 'LA-2025-1042'),
          active: data.active !== false,
        });
      },
      (error) => handleFirestoreError(error, OperationType.GET, userDocRef.path),
    );

    const reqQuery = query(
      collection(db, 'electronic_requests'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const unsubRequests = onSnapshot(
      reqQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remote = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.requestCode || d.id),
            title: String(data.title || ''),
            department: String(data.department || ''),
            status: (data.status as ElectronicRequest['status']) || 'pending',
            statusLabel: String(data.statusLabel || 'قيد المراجعة'),
          };
        });
        setRequests((prev) => {
          const existingIds = new Set(remote.map((r) => r.id));
          return [...remote, ...prev.filter((r) => !existingIds.has(r.id))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'electronic_requests'),
    );

    const enrollDocRef = doc(db, 'enrollments', sanitizeDocId(`${uid}_fall2026`));
    const unsubEnroll = onSnapshot(
      enrollDocRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        const codes: string[] = Array.isArray(data.selectedCourseCodes)
          ? data.selectedCourseCodes
          : [];
        setOfferedCourses((prev) => {
          const selectedCodeSet = new Set<string>();
          return prev.map((c) => {
            const sectionKey = c.id || c.code;
            const hasExplicitGroupMatch = codes.some((entry) => entry.startsWith(`${c.code}::`));
            const isMatched = hasExplicitGroupMatch
              ? codes.includes(sectionKey)
              : codes.includes(sectionKey) || (codes.includes(c.code) && !selectedCodeSet.has(c.code));
            if (isMatched) {
              selectedCodeSet.add(c.code);
            }
            return { ...c, selected: isMatched };
          });
        });
        if (typeof data.registrationConfirmed === 'boolean') {
          setRegistrationConfirmed(data.registrationConfirmed);
        }
        if (
          data.renewalStatus === 'pending' ||
          data.renewalStatus === 'renewed' ||
          data.renewalStatus === 'frozen'
        ) {
          setRenewalStatus(data.renewalStatus);
        }
        if (typeof data.tuitionPaid === 'boolean') {
          setTuitionPaid(data.tuitionPaid);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, enrollDocRef.path),
    );

    const thesisDocRef = doc(db, 'thesis_records', sanitizeDocId(uid));
    const unsubThesis = onSnapshot(
      thesisDocRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        if (typeof data.title === 'string') setThesisTitle(data.title);
        if (typeof data.progress === 'number') {
          const remoteProgress = data.progress;
          setThesisProgress(remoteProgress);
          setSupervisedStudents((prev) =>
            prev.map((s) =>
              s.id === 'LA-2025-1042' && !s.recommendedForDefense
                ? {
                    ...s,
                    progress: Math.max(s.progress, remoteProgress),
                    status: remoteProgress >= 90 ? 'جاهز للمناقشة' : s.status,
                    statusVariant: remoteProgress >= 90 ? 'success' : s.statusVariant,
                  }
                : s,
            ),
          );
        }
        if (typeof data.libraryDeposited === 'boolean') {
          setLibraryDeposited(data.libraryDeposited);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, thesisDocRef.path),
    );

    const auditQuery = query(collection(db, 'audit_logs'), where('ownerId', '==', uid), limit(150));
    const unsubAudit = onSnapshot(
      auditQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteLogs: AuditEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            timestamp: '2026/12/03 (موثق سحابياً)',
            actor: String(data.actor || ''),
            type: (data.actionType as AuditEntry['type']) || 'تعديل',
            detail: String(data.detail || ''),
          };
        });
        setAuditEntries((prev) => {
          const remoteIds = new Set(remoteLogs.map((l) => l.id));
          return [...remoteLogs, ...prev.filter((l) => !remoteIds.has(l.id))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'audit_logs'),
    );

    const ticketsQuery = query(collection(db, 'support_tickets'), where('ownerId', '==', uid), limit(100));
    const unsubTickets = onSnapshot(
      ticketsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteTickets: SupportTicketState[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.ticketCode || d.id),
            subject: String(data.subject || ''),
            requester: String(data.requester || ''),
            priority: (data.priority as SupportTicketState['priority']) || 'متوسطة',
            status: (data.status as SupportTicketState['status']) || 'open',
            statusLabel: String(data.statusLabel || 'مفتوحة'),
          };
        });
        setSupportTickets((prev) => {
          const ids = new Set(remoteTickets.map((t) => t.id));
          return [...remoteTickets, ...prev.filter((t) => !ids.has(t.id))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'support_tickets'),
    );

    const invoicesQuery = query(collection(db, 'invoices'), where('ownerId', '==', uid), limit(100));
    const unsubInvoices = onSnapshot(
      invoicesQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const paidInvoice = snapshot.docs.find((d) => d.data().status === 'paid');
        const pendingTransferInvoice = snapshot.docs.find(
          (d) => d.data().status === 'pending_transfer',
        );
        if (paidInvoice) {
          const data = paidInvoice.data();
          const receipt = String(data.receiptId || 'RCP-2026-4090');
          const rawMethod = String(data.method || 'سداد إلكتروني');
          const [methodPart, refPart] = rawMethod.split(' — مرجع: ');
          setTuitionPaid(true);
          setSelectedReceiptId(receipt);
          updateStudentInvoices('LA-2025-1042', (prev) =>
            prev.map((inv) =>
              inv.status !== 'paid'
                ? {
                    ...inv,
                    status: 'paid',
                    receiptId: receipt,
                    paidDate: '2026-12-04',
                    paymentMethod: methodPart || rawMethod,
                    referenceNumber:
                      String(data.referenceNumber || refPart || inv.referenceNumber || 'TXN-2026-4090'),
                  }
                : inv,
            ),
          );
        } else if (pendingTransferInvoice) {
          const data = pendingTransferInvoice.data();
          const rawMethod = String(data.method || 'حوالة / إشعار قيد المطابقة');
          const [methodPart, refPart] = rawMethod.split(' — مرجع: ');
          updateStudentInvoices('LA-2025-1042', (prev) =>
            prev.map((inv) =>
              inv.status === 'unpaid'
                ? {
                    ...inv,
                    status: 'pending_transfer',
                    paymentMethod: methodPart || rawMethod,
                    referenceNumber:
                      String(data.referenceNumber || refPart || inv.referenceNumber || 'TRF-PENDING'),
                  }
                : inv,
            ),
          );
          setFinanceAccounts((prev) =>
            prev.map((acc) =>
              acc.studentId === 'LA-2025-1042' && acc.paymentStatus === 'unpaid'
                ? {
                    ...acc,
                    paymentStatus: 'pending_transfer',
                    paymentMethod: methodPart || rawMethod,
                    bankReference: String(data.referenceNumber || refPart || acc.bankReference || ''),
                  }
                : acc,
            ),
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'invoices'),
    );

    const actionsQuery = query(collection(db, 'academic_actions'), where('ownerId', '==', uid), limit(100));
    const unsubActions = onSnapshot(
      actionsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteActions: AcademicActionState[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.referenceCode || d.id),
            category: (data.category as AcademicActionState['category']) || 'withdrawal',
            subType:
              typeof data.subType === 'string'
                ? (data.subType as AcademicActionSubType)
                : undefined,
            studentId: typeof data.studentId === 'string' ? data.studentId : undefined,
            studentName: typeof data.studentName === 'string' ? data.studentName : undefined,
            programName: typeof data.programName === 'string' ? data.programName : undefined,
            courseCode: typeof data.courseCode === 'string' ? data.courseCode : undefined,
            title: String(data.title || ''),
            date: '2026/12/03',
            attachmentName:
              typeof data.attachmentName === 'string' ? data.attachmentName : undefined,
            notes: typeof data.notes === 'string' ? data.notes : undefined,
            status: (data.status as AcademicActionState['status']) || 'pending',
            statusLabel: String(data.statusLabel || 'قيد المراجعة'),
            decisionNote: typeof data.decisionNote === 'string' ? data.decisionNote : undefined,
            reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
            lastNotificationMessage:
              typeof data.lastNotificationMessage === 'string'
                ? data.lastNotificationMessage
                : undefined,
            lastNotifiedAt:
              typeof data.lastNotifiedAt === 'string' ? data.lastNotifiedAt : undefined,
          };
        });
        setAcademicActions((prev) => {
          const ids = new Set(remoteActions.map((a) => a.id));
          return [...remoteActions, ...prev.filter((a) => !ids.has(a.id))];
        });

        const syncedMessages: StudentInboxMessage[] = [];
        remoteActions.forEach((act) => {
          if (act.lastNotificationMessage && act.lastNotifiedAt) {
            syncedMessages.push({
              id: `ACT-MSG-${act.id}-${act.lastNotifiedAt}`,
              sender: act.reviewedBy || 'مكتب الدراسة والامتحانات',
              title: `تحديث الطلب (${act.id}): ${act.statusLabel}`,
              body: act.lastNotificationMessage,
              time: act.lastNotifiedAt,
              unread: false,
              actionId: act.id,
              studentId: act.studentId,
              statusTag: act.statusLabel,
            });
          }
        });
        if (syncedMessages.length > 0) {
          setStudentInboxMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const additions = syncedMessages.filter((m) => !existingIds.has(m.id));
            return additions.length > 0 ? [...additions, ...prev] : prev;
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'academic_actions'),
    );

    const gradesQuery = query(collection(db, 'student_grades'), where('ownerId', '==', uid), limit(150));
    const unsubGrades = onSnapshot(
      gradesQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const gradeMap = new Map<string, { coursework: number; finalExam: number }>();
        const coTaughtMap: Record<string, Record<string, number[]>> = {};
        const submittedCoTaughtMap: Record<string, boolean> = {};
        let anyStandardSubmitted = false;

        snapshot.docs.forEach((d) => {
          knownGradeDocIdsRef.current.add(d.id);
          const data = d.data();
          const studentId = typeof data.studentId === 'string' ? data.studentId : '';
          const sectionId = typeof data.sectionId === 'string' ? data.sectionId : '';
          const rawCoTaughtJson = typeof data.coTaughtJson === 'string' ? data.coTaughtJson : '';

          if (studentId && sectionId && rawCoTaughtJson) {
            try {
              const parsed: unknown = JSON.parse(rawCoTaughtJson);
              if (Array.isArray(parsed) && parsed.length > 0 && parsed.length <= 12) {
                const nums = parsed.map((val) =>
                  Math.max(0, Math.min(100, Number.isFinite(Number(val)) ? Number(val) : 0)),
                );
                if (!coTaughtMap[sectionId]) coTaughtMap[sectionId] = {};
                coTaughtMap[sectionId][studentId] = nums;
                if (data.submittedToDept === true) {
                  submittedCoTaughtMap[sectionId] = true;
                }
              }
            } catch {
              // Ignore malformed JSON co-taught entry
            }
            return;
          }

          if (studentId) {
            gradeMap.set(studentId, {
              coursework: Number(data.coursework ?? 0),
              finalExam: Number(data.finalExam ?? 0),
            });
            if (data.submittedToDept === true) {
              anyStandardSubmitted = true;
            }
          }
        });

        if (gradeMap.size > 0) {
          setGradeRows((prev) =>
            prev.map((row) => {
              const r = gradeMap.get(row.studentId);
              return r ? { ...row, coursework: r.coursework, finalExam: r.finalExam } : row;
            }),
          );
        }
        if (Object.keys(coTaughtMap).length > 0) {
          setCoTaughtScores((prev) => {
            const next = { ...prev };
            Object.entries(coTaughtMap).forEach(([secId, stuMap]) => {
              next[secId] = { ...(next[secId] || {}), ...stuMap };
            });
            return next;
          });
        }
        if (Object.keys(submittedCoTaughtMap).length > 0) {
          setSubmittedCoTaughtKeys((prev) => ({ ...prev, ...submittedCoTaughtMap }));
        }
        if (anyStandardSubmitted) {
          setGradesSubmittedToDept(true);
          setDeptGradeSheets((prev) =>
            prev.map((sheet) =>
              sheet.code === 'SE-612' ? { ...sheet, submittedByProfessor: true } : sheet,
            ),
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'student_grades'),
    );

    const decisionsQuery = query(collection(db, 'academic_decisions'), where('ownerId', '==', uid), limit(200));
    const unsubDecisions = onSnapshot(
      decisionsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const approvalsMap = new Map<string, 'pending' | 'approved' | 'returned'>();
        const defenseSet = new Set<string>();
        const committeeSet = new Set<string>();
        const profSheetMap = new Map<string, string | undefined>();
        const deptSheetSet = new Set<string>();
        const examsSheetSet = new Set<string>();
        const syllabusMap = new Map<string, 'recommended' | 'approved'>();
        const equivalencyMap = new Map<string, 'recommended' | 'approved'>();
        const deptEnrollmentMap = new Map<string, 'pending' | 'approved' | 'returned'>();
        const remoteCoordAlerts: CoordinatorEnrollmentAlert[] = [];
        const coordAssignMap = new Map<string, string>();
        const admissionMap = new Map<string, string>();
        const phaseMap = new Map<number, 'closed' | 'open' | 'scheduled'>();
        const vpDecisionSet = new Set<string>();
        const triggerRuleMap = new Map<string, boolean>();
        const triggerThresholdMap = new Map<
          string,
          Partial<
            Pick<
              LifecycleTriggerRule,
              'minPassScore' | 'minGpa' | 'minCreditsForResearch' | 'minThesisProgressForDefense'
            >
          >
        >();

        snapshot.docs.forEach((d) => {
          knownDecisionDocIdsRef.current.add(d.id);
          const data = d.data();
          const dtype = String(data.decisionType || '');
          const targetId = String(data.targetId || '');
          const statusValue = String(data.statusValue || '');
          const noteVal = typeof data.note === 'string' ? data.note : undefined;
          if (
            dtype === 'approval' &&
            (statusValue === 'pending' || statusValue === 'approved' || statusValue === 'returned')
          ) {
            approvalsMap.set(targetId, statusValue);
          } else if (dtype === 'defense' && statusValue === 'recommended') {
            defenseSet.add(targetId);
          } else if (dtype === 'committee' && statusValue === 'approved') {
            committeeSet.add(targetId);
          } else if (dtype === 'prof_sheet' && statusValue === 'submitted') {
            profSheetMap.set(targetId, noteVal);
          } else if (dtype === 'dept_sheet' && statusValue === 'approved') {
            deptSheetSet.add(targetId);
          } else if (dtype === 'exams_sheet' && statusValue === 'approved') {
            examsSheetSet.add(targetId);
          } else if (
            dtype === 'syllabus' &&
            (statusValue === 'recommended' || statusValue === 'approved')
          ) {
            syllabusMap.set(targetId, statusValue);
          } else if (
            dtype === 'equivalency' &&
            (statusValue === 'recommended' || statusValue === 'approved')
          ) {
            equivalencyMap.set(targetId, statusValue);
          } else if (
            dtype === 'dept_enrollment' &&
            (statusValue === 'pending' || statusValue === 'approved' || statusValue === 'returned')
          ) {
            deptEnrollmentMap.set(targetId, statusValue);
          } else if (
            dtype === 'coord_alert' &&
            (statusValue === 'approved_sent' ||
              statusValue === 'approved_ack' ||
              statusValue === 'returned_sent' ||
              statusValue === 'returned_ack')
          ) {
            const studentId = targetId.split('__')[0];
            const studentReq = INITIAL_STUDENT_ENROLLMENT_QUEUE.find(
              (r) => r.studentId === studentId,
            );
            const progKey: 'msc' | 'phd' | 'diploma' =
              studentReq?.programKey ||
              (studentReq?.programName.includes('دكتوراه')
                ? 'phd'
                : studentReq?.programName.includes('دبلوم')
                  ? 'diploma'
                  : 'msc');
            const assign = INITIAL_COORDINATOR_ASSIGNMENTS.find((a) => a.programKey === progKey);
            const isApproved = statusValue.startsWith('approved');
            const isAck = statusValue.endsWith('_ack');
            remoteCoordAlerts.push({
              id: `ALT-${targetId}`,
              targetKey: targetId,
              studentId,
              studentName: studentReq?.studentName || studentId,
              programKey: progKey,
              programName: studentReq?.programName || assign?.programName || 'برنامج الدراسات العليا',
              coordinatorId: assign?.coordinatorId || 'COORD-MSC-01',
              coordinatorName: assign?.coordinatorName || 'منسق البرنامج العلمي',
              decision: isApproved ? 'approved' : 'returned',
              coursesSummary:
                studentReq?.courses.map((c) => c.code).join('، ') || 'المقررات الفصلية',
              note: noteVal,
              timestamp: '2026/12/03 (موثق سحابياً)',
              acknowledged: isAck,
            });
          } else if (dtype === 'coordinator_assign' && statusValue) {
            coordAssignMap.set(targetId, statusValue);
          } else if (dtype === 'admission' && statusValue) {
            admissionMap.set(targetId, statusValue);
          } else if (
            dtype === 'phase' &&
            (statusValue === 'open' || statusValue === 'closed' || statusValue === 'scheduled')
          ) {
            const numId = Number(targetId);
            if (!Number.isNaN(numId)) phaseMap.set(numId, statusValue);
          } else if (dtype === 'vp_decision' && statusValue === 'approved') {
            vpDecisionSet.add(targetId);
          } else if (dtype === 'finance_verify' && statusValue) {
            setFinanceAccounts((prev) =>
              prev.map((acc) =>
                acc.studentId === targetId
                  ? {
                      ...acc,
                      amountPaid: acc.amountPaid + acc.amountDue,
                      amountDue: 0,
                      paymentStatus: 'paid',
                      receiptId: statusValue,
                      holdActive: false,
                      updatedAt: '2026-12-04',
                    }
                  : acc,
              ),
            );
          } else if (dtype === 'finance_hold' && (statusValue === 'cleared' || statusValue === 'locked')) {
            const isLocked = statusValue === 'locked';
            setFinanceAccounts((prev) =>
              prev.map((acc) =>
                acc.studentId === targetId ? { ...acc, holdActive: isLocked } : acc,
              ),
            );
          } else if (dtype === 'trigger_rule' && (statusValue === 'enabled' || statusValue === 'disabled')) {
            triggerRuleMap.set(targetId, statusValue === 'enabled');
          } else if (
            dtype === 'trigger_rule' &&
            statusValue === 'custom_thresholds' &&
            targetId.endsWith('_thresholds') &&
            noteVal
          ) {
            const parsed = safeParsePlainObject(noteVal);
            if (parsed) {
              const baseRuleId = targetId.replace(/_thresholds$/, '');
              const patch: Partial<
                Pick<
                  LifecycleTriggerRule,
                  | 'minPassScore'
                  | 'minGpa'
                  | 'minCreditsForResearch'
                  | 'minResearchProgressForResearch'
                  | 'minThesisProgressForDefense'
                >
              > = {};
              if (typeof parsed.p === 'number') patch.minPassScore = parsed.p;
              if (typeof parsed.g === 'number') patch.minGpa = parsed.g;
              if (typeof parsed.c === 'number') patch.minCreditsForResearch = parsed.c;
              if (typeof parsed.r === 'number') patch.minResearchProgressForResearch = parsed.r;
              if (typeof parsed.d === 'number') patch.minThesisProgressForDefense = parsed.d;
              if (Object.keys(patch).length > 0) {
                triggerThresholdMap.set(baseRuleId, patch);
              }
            }
          }
        });

        if (approvalsMap.size > 0) {
          setProfessorApprovals((prev) =>
            prev.map((row) =>
              approvalsMap.has(row.studentId)
                ? { ...row, status: approvalsMap.get(row.studentId)! }
                : row,
            ),
          );
        }
        if (defenseSet.size > 0) {
          setSupervisedStudents((prev) =>
            prev.map((s) =>
              defenseSet.has(s.id)
                ? { ...s, recommendedForDefense: true, status: 'تمت الإجازة' }
                : s,
            ),
          );
        }
        if (committeeSet.size > 0) {
          setCommitteeProposals((prev) =>
            prev.map((p) =>
              committeeSet.has(p.id)
                ? { ...p, approved: true, statusLabel: 'معتمد رسمياً' }
                : p,
            ),
          );
        }
        if (profSheetMap.has('SE-612')) {
          setGradesSubmittedToDept(true);
        }
        const coTaughtDecisionSubmitted: Record<string, boolean> = {};
        profSheetMap.forEach((_rate, key) => {
          if (key.includes('::') && key !== 'SE-612::G1') {
            coTaughtDecisionSubmitted[key] = true;
          }
        });
        if (Object.keys(coTaughtDecisionSubmitted).length > 0) {
          setSubmittedCoTaughtKeys((prev) => ({ ...prev, ...coTaughtDecisionSubmitted }));
        }
        if (profSheetMap.size > 0 || deptSheetSet.size > 0 || examsSheetSet.size > 0) {
          setDeptGradeSheets((prev) => {
            const updatedExisting = prev.map((sheet) => {
              const submitted =
                sheet.submittedByProfessor ||
                profSheetMap.has(sheet.code) ||
                deptSheetSet.has(sheet.code) ||
                examsSheetSet.has(sheet.code);
              const deptApproved =
                sheet.approved || deptSheetSet.has(sheet.code) || examsSheetSet.has(sheet.code);
              const examsApproved = sheet.examsOfficeApproved || examsSheetSet.has(sheet.code);
              const recordedRate = profSheetMap.get(sheet.code);
              return {
                ...sheet,
                submittedByProfessor: submitted,
                approved: deptApproved,
                examsOfficeApproved: examsApproved,
                passRate: recordedRate || sheet.passRate,
              };
            });
            const existingCodes = new Set(updatedExisting.map((s) => s.code));
            const extraSheets: DepartmentGradeSheet[] = [];
            profSheetMap.forEach((rate, targetKey) => {
              if (!existingCodes.has(targetKey) && targetKey !== 'SE-612') {
                const matchedSection = INITIAL_APPROVED_SCHEDULE.find(
                  (sec) => (sec.id || buildScheduleEntryId(sec.code, sec.groupCode)) === targetKey,
                );
                if (matchedSection) {
                  extraSheets.push({
                    code: targetKey,
                    title: `${matchedSection.code}${matchedSection.groupCode ? ` (${matchedSection.groupCode})` : ''}: ${matchedSection.name}`,
                    instructor: formatInstructorsSummary(matchedSection),
                    studentCount: matchedSection.baseEnrolled || 3,
                    passRate: rate || '100%',
                    submittedByProfessor: true,
                    approved: deptSheetSet.has(targetKey) || examsSheetSet.has(targetKey),
                    examsOfficeApproved: examsSheetSet.has(targetKey),
                  });
                }
              }
            });
            return [...updatedExisting, ...extraSheets];
          });
        }
        if (syllabusMap.size > 0) {
          setCoordinatorSyllabi((prev) =>
            prev.map((item) =>
              syllabusMap.has(item.code) ? { ...item, status: syllabusMap.get(item.code)! } : item,
            ),
          );
        }
        if (equivalencyMap.size > 0) {
          setCoordinatorEquivalencies((prev) =>
            prev.map((item) =>
              equivalencyMap.has(item.id)
                ? { ...item, status: equivalencyMap.get(item.id)! }
                : item,
            ),
          );
        }
        if (deptEnrollmentMap.size > 0) {
          setDeptEnrollmentDecisions((prev) => {
            const next = { ...prev };
            deptEnrollmentMap.forEach((val, key) => {
              next[key] = val;
            });
            return next;
          });
        }
        if (remoteCoordAlerts.length > 0) {
          setCoordinatorAlerts((prev) => {
            const remoteKeys = new Set(remoteCoordAlerts.map((a) => a.targetKey));
            return [...remoteCoordAlerts, ...prev.filter((a) => !remoteKeys.has(a.targetKey))];
          });
        }
        if (coordAssignMap.size > 0) {
          setCoordinatorAssignments((prev) =>
            prev.map((c) =>
              coordAssignMap.has(c.programKey)
                ? { ...c, coordinatorName: coordAssignMap.get(c.programKey)! }
                : c,
            ),
          );
        }
        if (admissionMap.size > 0) {
          setAdmissions((prev) =>
            prev.map((app) =>
              admissionMap.has(app.nationalId)
                ? { ...app, assignedUniversityId: admissionMap.get(app.nationalId) }
                : app,
            ),
          );
        }
        if (phaseMap.size > 0) {
          setSemesterPhases((prev) =>
            prev.map((phase) =>
              phaseMap.has(phase.id) ? { ...phase, state: phaseMap.get(phase.id)! } : phase,
            ),
          );
        }
        if (vpDecisionSet.size > 0) {
          setVpDecisions((prev) => {
            const next = { ...prev };
            vpDecisionSet.forEach((k) => {
              next[k] = true;
            });
            return next;
          });
        }
        if (triggerRuleMap.size > 0 || triggerThresholdMap.size > 0) {
          if (triggerRuleMap.has('engine_active')) {
            setAutoLifecycleTriggersEnabledState(triggerRuleMap.get('engine_active')!);
          }
          setLifecycleTriggerRules((prev) =>
            prev.map((rule) => {
              const enabledOverride = triggerRuleMap.has(rule.id)
                ? { enabled: triggerRuleMap.get(rule.id)! }
                : {};
              const thresholdOverride = triggerThresholdMap.get(rule.id) || {};
              return { ...rule, ...enabledOverride, ...thresholdOverride };
            }),
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'academic_decisions'),
    );

    const coursesQuery = query(collection(db, 'curriculum_courses'), where('ownerId', '==', uid), limit(100));
    const unsubCourses = onSnapshot(
      coursesQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const grouped: Record<'msc' | 'phd' | 'diploma', ProgramCourse[]> = {
          msc: [],
          phd: [],
          diploma: [],
        };
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const prog: 'msc' | 'phd' | 'diploma' =
            data.program === 'phd' ? 'phd' : data.program === 'diploma' ? 'diploma' : 'msc';
          grouped[prog].push({
            code: String(data.code || ''),
            name: String(data.name || ''),
            credits: Number(data.credits ?? 3),
            type: (data.courseType as ProgramCourse['type']) || 'إجباري',
            prereq: String(data.prereq || '—'),
            instructor: String(data.instructor || ''),
            status: (data.status as ProgramCourse['status']) || 'مطروح',
          });
        });
        setProgramCourses((prev) => {
          const next = { ...prev };
          (['msc', 'phd', 'diploma'] as const).forEach((prog) => {
            const existingCodes = new Set(prev[prog].map((c) => c.code));
            const additions = grouped[prog].filter((c) => c.code && !existingCodes.has(c.code));
            if (additions.length > 0) {
              next[prog] = [...prev[prog], ...additions];
            }
          });
          return next;
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'curriculum_courses'),
    );

    const reportsQuery = query(collection(db, 'supervision_reports'), where('ownerId', '==', uid), limit(100));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteReports: SupervisionReport[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.reportCode || d.id),
            title: String(data.title || ''),
            date: String(data.reportDate || '2026-12-03'),
            progress: Number(data.progress ?? 0),
            status: String(data.status || 'معتمد'),
            notes: typeof data.notes === 'string' ? data.notes : undefined,
          };
        });
        setSupervisionReports((prev) => {
          const ids = new Set(prev.map((r) => r.id));
          return [...prev, ...remoteReports.filter((r) => !ids.has(r.id))];
        });
        const maxRemoteProg = Math.max(0, ...remoteReports.map((r) => r.progress));
        if (maxRemoteProg > 0) {
          setThesisProgress((prev) => Math.max(prev, maxRemoteProg));
          setSupervisedStudents((prev) =>
            prev.map((s) =>
              s.id === 'LA-2025-1042' && !s.recommendedForDefense
                ? {
                    ...s,
                    progress: Math.max(s.progress, maxRemoteProg),
                    status: maxRemoteProg >= 90 ? 'جاهز للمناقشة' : s.status,
                    statusVariant: maxRemoteProg >= 90 ? 'success' : s.statusVariant,
                  }
                : s,
            ),
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'supervision_reports'),
    );

    const termsQuery = query(collection(db, 'academic_terms'), where('ownerId', '==', uid), limit(50));
    const unsubTerms = onSnapshot(
      termsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteTerms: AcademicTermOption[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.termId || d.id),
            year: String(data.year || ''),
            label: String(data.label || ''),
            statusLabel: String(data.statusLabel || 'مجدول — جديد'),
          };
        });
        setAcademicTerms((prev) => {
          const ids = new Set(prev.map((t) => t.id));
          return [...prev, ...remoteTerms.filter((t) => !ids.has(t.id))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'academic_terms'),
    );

    const rbacRef = doc(db, 'rbac_config', 'default_matrix');
    const unsubRbac = onSnapshot(
      rbacRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        if (typeof data.matrixJson === 'string' && data.matrixJson.length <= 16000) {
          const parsedRecord = safeParsePlainObject(data.matrixJson);
          if (!parsedRecord) return;
          setRbacMatrix((prev) => {
            const merged = { ...prev };
            (Object.values(PortalRole) as PortalRole[]).forEach((r) => {
              if (r === PortalRole.Admin) {
                merged[r] = { ...INITIAL_RBAC_MATRIX[PortalRole.Admin] };
                return;
              }
              const rolePatch = Object.prototype.hasOwnProperty.call(parsedRecord, r)
                ? parsedRecord[r]
                : undefined;
              if (rolePatch && typeof rolePatch === 'object' && !Array.isArray(rolePatch)) {
                const safeRoleMatrix = { ...prev[r] };
                const patchObj = rolePatch as Record<string, unknown>;
                VALID_RBAC_GATE_IDS.forEach((gateId) => {
                  if (gateId === 'rbac_audit_admin') {
                    safeRoleMatrix[gateId] = false;
                  } else if (
                    Object.prototype.hasOwnProperty.call(patchObj, gateId) &&
                    typeof patchObj[gateId] === 'boolean'
                  ) {
                    safeRoleMatrix[gateId] = patchObj[gateId] as boolean;
                  }
                });
                merged[r] = safeRoleMatrix;
              }
            });
            return sanitizeRbacMatrix(merged);
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, rbacRef.path),
    );

    const enginePolicyRef = doc(db, 'academic_engine_policies', 'default_policy');
    const unsubEnginePolicy = onSnapshot(
      enginePolicyRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const d = snapshot.data();
        const nextConfig: AcademicEngineConfig = {
          maxAllowedWarnings:
            typeof d.maxAllowedWarnings === 'number'
              ? Math.max(0, Math.min(10, d.maxAllowedWarnings))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.maxAllowedWarnings,
          warningGpaThreshold:
            typeof d.warningGpaThreshold === 'number'
              ? Math.max(1, Math.min(4, d.warningGpaThreshold))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.warningGpaThreshold,
          minPassScore:
            typeof d.minPassScore === 'number'
              ? Math.max(50, Math.min(95, d.minPassScore))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minPassScore,
          minGpa:
            typeof d.minGpa === 'number'
              ? Math.max(1.5, Math.min(4, d.minGpa))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minGpa,
          minCreditsForResearch:
            typeof d.minCreditsForResearch === 'number'
              ? Math.max(3, Math.min(48, d.minCreditsForResearch))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minCreditsForResearch,
          minResearchProgressForResearch:
            typeof d.minResearchProgressForResearch === 'number'
              ? Math.max(20, Math.min(100, d.minResearchProgressForResearch))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minResearchProgressForResearch,
          minPhdResearchProgress:
            typeof d.minPhdResearchProgress === 'number'
              ? Math.max(20, Math.min(100, d.minPhdResearchProgress))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minPhdResearchProgress,
          minThesisProgressForDefense:
            typeof d.minThesisProgressForDefense === 'number'
              ? Math.max(50, Math.min(100, d.minThesisProgressForDefense))
              : INITIAL_ACADEMIC_ENGINE_CONFIG.minThesisProgressForDefense,
        };
        setAcademicEngineConfig(nextConfig);
        if (typeof d.autoTriggersEnabled === 'boolean') {
          setAutoLifecycleTriggersEnabledState(d.autoTriggersEnabled);
        }
        setLifecycleTriggerRules((prev) =>
          prev.map((rule) => ({
            ...rule,
            minPassScore: nextConfig.minPassScore,
            minGpa: nextConfig.minGpa,
            minCreditsForResearch: nextConfig.minCreditsForResearch,
            minResearchProgressForResearch: nextConfig.minResearchProgressForResearch,
            minThesisProgressForDefense: nextConfig.minThesisProgressForDefense,
          })),
        );
      },
      (error) => handleFirestoreError(error, OperationType.GET, enginePolicyRef.path),
    );

    const customRulesQuery = query(
      collection(db, 'academic_custom_rules'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const unsubCustomRules = onSnapshot(
      customRulesQuery,
      (snapshot) => {
        const remoteRules: CustomAcademicRule[] = [];
        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const ruleId = String(data.ruleCode || docSnap.id);
          customRuleDocIdMapRef.current.set(ruleId, docSnap.id);
          const validMetric = new Set<CustomAcademicRule['metric']>([
            'gpa',
            'min_exam_score',
            'completed_credits',
            'research_progress',
            'warnings_count',
            'sealed_passed_count',
          ]);
          const validOp = new Set<CustomAcademicRule['operator']>(['>=', '>', '<=', '<', '==']);
          const validScope = new Set<CustomAcademicRule['programScope']>(['all', 'msc', 'phd', 'diploma']);
          const validStage = new Set<AcademicLifecycleStageId>([
            'coursework_in_progress',
            'exams_passed_promoted',
            'research_thesis_stage',
            'defense_committee_ready',
            'graduation_cleared',
            'academic_review_hold',
          ]);
          const metric = validMetric.has(data.metric as CustomAcademicRule['metric'])
            ? (data.metric as CustomAcademicRule['metric'])
            : 'gpa';
          const operator = validOp.has(data.operator as CustomAcademicRule['operator'])
            ? (data.operator as CustomAcademicRule['operator'])
            : '>=';
          const programScope = validScope.has(data.programScope as CustomAcademicRule['programScope'])
            ? (data.programScope as CustomAcademicRule['programScope'])
            : 'all';
          const targetStage = validStage.has(data.targetStage as AcademicLifecycleStageId)
            ? (data.targetStage as AcademicLifecycleStageId)
            : 'academic_review_hold';
          remoteRules.push({
            id: ruleId,
            name: String(data.name || ''),
            enabled: data.enabled !== false,
            priority: typeof data.priority === 'number' ? data.priority : 1,
            metric,
            operator,
            threshold: typeof data.threshold === 'number' ? data.threshold : 0,
            programScope,
            targetStage,
            regulationRef: String(data.regulationRef || 'ضابط مخصص — إدارة النظم'),
            description: typeof data.description === 'string' ? data.description : undefined,
          });
        });
        setCustomAcademicRules(remoteRules.sort((a, b) => a.priority - b.priority));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'academic_custom_rules'),
    );

    const smartCardsQuery = query(collection(db, 'smart_cards'), where('ownerId', '==', uid), limit(100));
    const unsubSmartCards = onSnapshot(
      smartCardsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteCards: SmartCardRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            cardId: String(data.holderId || d.id),
            cardType: data.cardType === 'faculty' ? 'faculty' : 'student',
            holderId: String(data.holderId || ''),
            holderName: String(data.holderName || ''),
            department: String(data.department || ''),
            programOrRank: String(data.programOrRank || ''),
            status:
              data.status === 'suspended' || data.status === 'expired' ? data.status : 'active',
            qrVersion: Number(data.qrVersion ?? 1),
            qrToken: String(data.qrToken || ''),
            validUntil: String(data.validUntil || '2027/08/31'),
            statusReason: typeof data.statusReason === 'string' ? data.statusReason : undefined,
            linkedRecordRef:
              typeof data.linkedRecordRef === 'string' ? data.linkedRecordRef : undefined,
          };
        });
        setSmartCards((prev) => {
          const remoteMap = new Map(remoteCards.map((c) => [c.holderId, c]));
          const updated = prev.map((c) => remoteMap.get(c.holderId) || c);
          const existingIds = new Set(prev.map((c) => c.holderId));
          const additions = remoteCards.filter((c) => !existingIds.has(c.holderId));
          return [...additions, ...updated];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'smart_cards'),
    );

    return () => {
      unsubUser();
      unsubRequests();
      unsubEnroll();
      unsubThesis();
      unsubAudit();
      unsubTickets();
      unsubInvoices();
      unsubActions();
      unsubGrades();
      unsubDecisions();
      unsubCourses();
      unsubReports();
      unsubTerms();
      unsubRbac();
      unsubEnginePolicy();
      unsubCustomRules();
      unsubSmartCards();
    };
  }, [authReady, firebaseUser]);

  // Role-Scoped Staff & Admin Listeners: Avoid attaching administrative collection listeners for pure Student sessions
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const isBootstrap = Boolean(
      firebaseUser.emailVerified &&
        firebaseUser.email &&
        BOOTSTRAP_ADMIN_EMAILS.has(firebaseUser.email),
    );
    const resolvedRole = sessionRole || userProfile?.portalRole || null;
    const shouldAttachStaffListeners =
      isBootstrap || (resolvedRole !== null && resolvedRole !== PortalRole.Student);
    if (!shouldAttachStaffListeners) return;

    const uid = firebaseUser.uid;
    const facultyQuery = query(collection(db, 'faculty_records'), where('ownerId', '==', uid), limit(100));
    const unsubFaculty = onSnapshot(
      facultyQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteMap = new Map<
          string,
          FacultyMemberState & {
            hasAcademicId: boolean;
            hasDepartment: boolean;
            hasSpecialization: boolean;
            hasQualification: boolean;
            hasGraduatedFrom: boolean;
            hasGraduationYear: boolean;
            hasResearchInterests: boolean;
            hasAppointmentDate: boolean;
            hasDecreeNumber: boolean;
            hasEmail: boolean;
            hasPhone: boolean;
            hasTeachingLoad: boolean;
            hasSupervisionLoad: boolean;
            hasAdminRoleCategory: boolean;
            hasAdminPositionTitle: boolean;
            hasAdminAssignmentDecree: boolean;
            hasAdminAssignmentStartDate: boolean;
            hasAdminNotes: boolean;
            hasLastUpdatedAt: boolean;
          }
        >();
        const strField = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
        const validAdminCats = new Set<AdminRoleCategory>([
          'none',
          'admin_director',
          'office_director',
          'dept_head',
          'center_director',
          'vice_dean_academic',
        ]);
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const code = String(data.facultyCode || d.id);
          const fTypeKey = data.facultyType === 'collaborator' ? 'collaborator' : 'permanent';
          const rawAcademicId = strField(data.academicId);
          const rawDept = strField(data.department);
          const rawSpec = strField(data.specialization);
          const rawQual = strField(data.qualification);
          const rawGradFrom = strField(data.graduatedFrom);
          const rawGradYear = strField(data.graduationYear);
          const rawResearch = strField(data.researchInterests);
          const rawAppoint = strField(data.appointmentDate);
          const rawDecree = strField(data.decreeNumber);
          const rawEmail = strField(data.email);
          const rawPhone = strField(data.phone);
          const rawTeachLoad = strField(data.teachingLoad);
          const rawSupLoad = strField(data.supervisionLoad);
          const rawAdminCat = strField(data.adminRoleCategory) as AdminRoleCategory;
          const hasAdminRoleCategory = validAdminCats.has(rawAdminCat);
          const rawAdminTitle = typeof data.adminPositionTitle === 'string' ? data.adminPositionTitle.trim() : '';
          const rawAdminDecree = typeof data.adminAssignmentDecree === 'string' ? data.adminAssignmentDecree.trim() : '';
          const rawAdminStartDate = typeof data.adminAssignmentStartDate === 'string' ? data.adminAssignmentStartDate.trim() : '';
          const rawNotes = strField(data.adminNotes);
          const rawUpdated = strField(data.lastUpdatedAt);
          remoteMap.set(code, {
            id: code,
            academicId: rawAcademicId || `ACA-${code.replace(/[^0-9]/g, '') || '2026'}`,
            name: String(data.name || ''),
            type: fTypeKey === 'permanent' ? 'قارّ' : 'متعاون',
            typeKey: fTypeKey,
            rank: (data.rank as FacultyMemberState['rank']) || 'أستاذ مساعد',
            school: normalizeAcademySchoolName(
              String(data.school || 'العلوم التطبيقية والهندسية'),
            ),
            department: rawDept || 'هندسة البرمجيات',
            specialization: rawSpec || rawDept || 'التخصص الدقيق العام',
            qualification: rawQual || 'دكتوراه الفلسفة (Ph.D)',
            graduatedFrom: rawGradFrom || 'الأكاديمية الليبية للدراسات العليا',
            graduationYear: rawGradYear || '2020',
            researchInterests: rawResearch || rawSpec || 'البحث العلمي التطبيقي',
            appointmentDate: rawAppoint || '2026-09-01',
            decreeNumber: rawDecree || 'قيد التوثيق الإداري',
            email: rawEmail || 'faculty@academy.edu.ly',
            phone: rawPhone || '091-0000000',
            status: String(data.status || 'على رأس العمل'),
            teachingLoad: rawTeachLoad || (fTypeKey === 'permanent' ? '6 / 9 ساعات' : '6 / 6 ساعات'),
            supervisionLoad: rawSupLoad || (fTypeKey === 'permanent' ? '6 / 8 رسائل' : '2 / 3 رسائل'),
            adminRoleCategory: hasAdminRoleCategory ? rawAdminCat : 'none',
            adminPositionTitle: rawAdminTitle,
            adminAssignmentDecree: rawAdminDecree,
            adminAssignmentStartDate: rawAdminStartDate,
            adminAssignments: String(data.adminAssignments || 'عضو هيئة تدريس'),
            adminNotes: rawNotes || 'ملف مسجل ضمن نظام شؤون هيئة التدريس.',
            lastUpdatedAt: rawUpdated || '2026-12-06',
            hasAcademicId: Boolean(rawAcademicId),
            hasDepartment: Boolean(rawDept),
            hasSpecialization: Boolean(rawSpec),
            hasQualification: Boolean(rawQual),
            hasGraduatedFrom: Boolean(rawGradFrom),
            hasGraduationYear: Boolean(rawGradYear),
            hasResearchInterests: Boolean(rawResearch),
            hasAppointmentDate: Boolean(rawAppoint),
            hasDecreeNumber: Boolean(rawDecree),
            hasEmail: Boolean(rawEmail),
            hasPhone: Boolean(rawPhone),
            hasTeachingLoad: Boolean(rawTeachLoad),
            hasSupervisionLoad: Boolean(rawSupLoad),
            hasAdminRoleCategory,
            hasAdminPositionTitle: typeof data.adminPositionTitle === 'string',
            hasAdminAssignmentDecree: typeof data.adminAssignmentDecree === 'string',
            hasAdminAssignmentStartDate: typeof data.adminAssignmentStartDate === 'string',
            hasAdminNotes: Boolean(rawNotes),
            hasLastUpdatedAt: Boolean(rawUpdated),
          });
        });
        setFacultyMembers((prev) => {
          const updated = prev.map((m) => {
            const r = remoteMap.get(m.id);
            if (!r) return m;
            return {
              ...m,
              academicId: r.hasAcademicId ? r.academicId : m.academicId,
              name: r.name || m.name,
              type: r.type,
              typeKey: r.typeKey,
              rank: r.rank,
              school: r.school || m.school,
              department: r.hasDepartment ? r.department : m.department,
              specialization: r.hasSpecialization ? r.specialization : m.specialization,
              qualification: r.hasQualification ? r.qualification : m.qualification,
              graduatedFrom: r.hasGraduatedFrom ? r.graduatedFrom : m.graduatedFrom,
              graduationYear: r.hasGraduationYear ? r.graduationYear : m.graduationYear,
              researchInterests: r.hasResearchInterests ? r.researchInterests : m.researchInterests,
              appointmentDate: r.hasAppointmentDate ? r.appointmentDate : m.appointmentDate,
              decreeNumber: r.hasDecreeNumber ? r.decreeNumber : m.decreeNumber,
              email: r.hasEmail ? r.email : m.email,
              phone: r.hasPhone ? r.phone : m.phone,
              teachingLoad: r.hasTeachingLoad ? r.teachingLoad : m.teachingLoad,
              supervisionLoad: r.hasSupervisionLoad ? r.supervisionLoad : m.supervisionLoad,
              status: r.status,
              adminRoleCategory: r.hasAdminRoleCategory ? r.adminRoleCategory : m.adminRoleCategory,
              adminPositionTitle: r.hasAdminPositionTitle ? r.adminPositionTitle : m.adminPositionTitle,
              adminAssignmentDecree: r.hasAdminAssignmentDecree
                ? r.adminAssignmentDecree
                : m.adminAssignmentDecree,
              adminAssignmentStartDate: r.hasAdminAssignmentStartDate
                ? r.adminAssignmentStartDate
                : m.adminAssignmentStartDate,
              adminAssignments: r.adminAssignments,
              adminNotes: r.hasAdminNotes ? r.adminNotes : m.adminNotes,
              lastUpdatedAt: r.hasLastUpdatedAt ? r.lastUpdatedAt : m.lastUpdatedAt,
            };
          });
          const existingCodes = new Set(prev.map((m) => m.id));
          const additions: FacultyMemberState[] = Array.from(remoteMap.values())
            .filter((r) => !existingCodes.has(r.id))
            .map(
              ({
                hasAcademicId: _a,
                hasDepartment: _b,
                hasSpecialization: _c,
                hasQualification: _d,
                hasGraduatedFrom: _e,
                hasGraduationYear: _f,
                hasResearchInterests: _g,
                hasAppointmentDate: _h,
                hasDecreeNumber: _i,
                hasEmail: _j,
                hasPhone: _k,
                hasTeachingLoad: _l,
                hasSupervisionLoad: _m,
                hasAdminRoleCategory: _n,
                hasAdminPositionTitle: _o,
                hasAdminAssignmentDecree: _p,
                hasAdminAssignmentStartDate: _q,
                hasAdminNotes: _r,
                hasLastUpdatedAt: _s,
                ...rest
              }) => rest,
            );
          return [...additions, ...updated];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'faculty_records'),
    );

    const alumniQuery = query(collection(db, 'alumni_certificates'), where('ownerId', '==', uid), limit(100));
    const unsubAlumni = onSnapshot(
      alumniQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const issuedMap = new Map<string, string>();
        snapshot.docs.forEach((d) => {
          const data = d.data();
          if (data.issued === true && typeof data.studentId === 'string') {
            issuedMap.set(data.studentId, String(data.verifyCode || 'QR-2026-991'));
          }
        });
        if (issuedMap.size > 0) {
          setAlumniCandidates((prev) =>
            prev.map((cand) => {
              const code = issuedMap.get(cand.studentId);
              return code ? { ...cand, certificateIssued: true, qrCode: code } : cand;
            }),
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'alumni_certificates'),
    );

    const sysUsersQuery = query(collection(db, 'system_users'), where('ownerId', '==', uid), limit(100));
    const unsubSysUsers = onSnapshot(
      sysUsersQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteUsers: SystemUserRecord[] = snapshot.docs.map((d) => {
          knownSysUserDocIdsRef.current.add(d.id);
          const data = d.data();
          const roleVal = Object.values(PortalRole).includes(data.portalRole as PortalRole)
            ? (data.portalRole as PortalRole)
            : PortalRole.Student;
          return {
            id: String(data.sysUserCode || d.id),
            name: String(data.name || ''),
            role: roleVal,
            department: String(data.departmentLabel || ''),
            email: String(data.email || ''),
            active: data.active !== false,
            lastLogin: String(data.lastLoginLabel || 'محدّث سحابياً'),
          };
        });
        setSystemUsers((prev) => {
          const remoteIds = new Set(remoteUsers.map((u) => u.id));
          return [...remoteUsers, ...prev.filter((u) => !remoteIds.has(u.id))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'system_users'),
    );

    const activityLogsQuery = query(
      collection(db, 'academic_activity_logs'),
      where('ownerId', '==', uid),
      limit(150),
    );
    const unsubActivityLogs = onSnapshot(
      activityLogsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const validCats = new Set<AcademicActivityCategory>([
          'warnings_thresholds',
          'engine_parameters',
          'custom_rules',
          'grades_exams',
          'lifecycle_scan',
          'rbac_policy',
        ]);
        const remoteLogs: AcademicActivityLogEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt as { toDate?: () => Date } | undefined;
          let tsString = formatDateTimeStamp();
          if (createdTs && typeof createdTs.toDate === 'function') {
            const dt = createdTs.toDate();
            const pad = (n: number) => String(n).padStart(2, '0');
            tsString = `${dt.getFullYear()}/${pad(dt.getMonth() + 1)}/${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
          }
          const catVal = validCats.has(data.category as AcademicActivityCategory)
            ? (data.category as AcademicActivityCategory)
            : 'engine_parameters';
          const roleVal = Object.values(PortalRole).includes(data.actorRole as PortalRole)
            ? (data.actorRole as PortalRole)
            : PortalRole.Admin;
          return {
            id: String(data.logCode || d.id),
            timestamp: tsString,
            category: catVal,
            settingKey: String(data.settingKey || ''),
            settingLabel: String(data.settingLabel || ''),
            targetLabel: String(data.targetLabel || ''),
            previousValue: String(data.previousValue || ''),
            newValue: String(data.newValue || ''),
            summary: String(data.summary || ''),
            actorName: String(data.actorName || ''),
            actorRole: roleVal,
            sourceScreen: String(data.sourceScreen || 'حوكمة دورة الحياة والمحرك'),
          };
        });
        setAcademicActivityLogs((prev) => {
          const remoteIds = new Set(remoteLogs.map((l) => l.id));
          return [...remoteLogs, ...prev.filter((l) => !remoteIds.has(l.id))].sort((a, b) =>
            b.timestamp.localeCompare(a.timestamp),
          );
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'academic_activity_logs'),
    );

    const attendanceQuery = query(
      collection(db, 'attendance_sessions'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const unsubAttendance = onSnapshot(
      attendanceQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteSessions: AttendanceSessionRecord[] = snapshot.docs.map((d) => {
          knownAttendanceDocIdsRef.current.add(d.id);
          const data = d.data();
          const parsedEntries =
            typeof data.entriesJson === 'string' && data.entriesJson.length <= 16000
              ? safeParsePlainObject(data.entriesJson)
              : null;
          const presentStudentIds = Array.isArray(parsedEntries?.presentStudentIds)
            ? (parsedEntries.presentStudentIds as unknown[]).map((x) => String(x)).slice(0, 500)
            : [];
          const excusedStudentIds = Array.isArray(parsedEntries?.excusedStudentIds)
            ? (parsedEntries.excusedStudentIds as unknown[]).map((x) => String(x)).slice(0, 500)
            : [];
          const rosterStudentIds = Array.isArray(parsedEntries?.rosterStudentIds)
            ? (parsedEntries.rosterStudentIds as unknown[]).map((x) => String(x)).slice(0, 500)
            : [];
          const studentNotes: Record<string, string> = {};
          const rawNotes = parsedEntries?.studentNotes;
          if (rawNotes && typeof rawNotes === 'object' && !Array.isArray(rawNotes)) {
            Object.entries(rawNotes as Record<string, unknown>).forEach(([k, v]) => {
              if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
              if (typeof v === 'string' && v.trim()) {
                studentNotes[clampStr(k, 32)] = clampStr(v, 140);
              }
            });
          }
          const updatedTs = data.updatedAt as { toDate?: () => Date } | undefined;
          let updatedLabel = formatDateTimeStamp();
          if (updatedTs && typeof updatedTs.toDate === 'function') {
            updatedLabel = formatDateTimeStamp(updatedTs.toDate());
          }
          return {
            id: String(data.sessionCode || d.id),
            sessionKey: String(data.sessionCode || d.id),
            sectionId: String(data.sectionId || ''),
            courseCode: String(data.courseCode || ''),
            groupCode: typeof data.groupCode === 'string' && data.groupCode ? data.groupCode : undefined,
            courseName: String(data.courseName || ''),
            sessionDate: String(data.sessionDate || formatDateOnly()),
            topic: String(data.topic || 'جلسة دراسية'),
            recordedBy: String(data.recordedBy || 'أستاذ المقرر'),
            presentStudentIds,
            excusedStudentIds,
            rosterStudentIds,
            studentNotes,
            totalStudents: Number(data.totalStudents ?? rosterStudentIds.length),
            presentCount: Number(data.presentCount ?? presentStudentIds.length),
            updatedAt: updatedLabel,
          };
        });
        setAttendanceSessions((prev) => {
          const remoteKeys = new Set(remoteSessions.map((s) => s.sessionKey));
          return [...remoteSessions, ...prev.filter((s) => !remoteKeys.has(s.sessionKey))];
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'attendance_sessions'),
    );

    return () => {
      unsubFaculty();
      unsubAlumni();
      unsubSysUsers();
      unsubActivityLogs();
      unsubAttendance();
    };
  }, [authReady, firebaseUser, userProfile?.portalRole, sessionRole]);

  const isPortalAdmin = Boolean(
    !isDemoSession &&
      firebaseUser &&
      firebaseUser.emailVerified &&
      ((firebaseUser.email && BOOTSTRAP_ADMIN_EMAILS.has(firebaseUser.email)) ||
        userProfile?.portalRole === PortalRole.Admin),
  );

  const canAccessScreen = (screen: ScreenId, roleToCheck: PortalRole): boolean => {
    if (roleToCheck === PortalRole.Admin || isPortalAdmin) return true;
    const allowedRoles = SCREEN_ALLOWED_ROLES[screen];
    if (!allowedRoles || allowedRoles.length === 0) return true;
    return allowedRoles.includes(roleToCheck);
  };

  const canAccessRole = (targetRole: PortalRole): boolean => {
    if (isDemoSession) return true;
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    if (userProfile?.active === false) return false;
    if (isPortalAdmin || sessionRole === PortalRole.Admin) return true;
    if (sessionRole) {
      return sessionRole === targetRole;
    }
    const assigned = userProfile?.portalRole || PortalRole.Student;
    return assigned === targetRole;
  };

  const enterDemoPortal = (targetScreen: ScreenId, role: PortalRole) => {
    const validRole = Object.values(PortalRole).includes(role) ? role : PortalRole.Student;
    const defaultScreenForRole =
      Object.entries(SCREEN_ALLOWED_ROLES).find(([, roles]) =>
        roles?.includes(validRole),
      )?.[0] as ScreenId | undefined;
    const resolvedScreen =
      validRole === PortalRole.Admin || SCREEN_ALLOWED_ROLES[targetScreen]?.includes(validRole)
        ? targetScreen
        : defaultScreenForRole || ScreenId.StudentDashboard;

    setIsDemoSession(true);
    setSessionRole(validRole);
    setScreenHistory([]);
    setActiveScreen(resolvedScreen);
    const player = SYSTEM_PLAYERS.find((p) => p.role === validRole);
    showToast(
      `تم تفعيل المعاينة التجريبية لبوابة (${player?.actorName || validRole}) — التعديلات محلية بالجلسة.`,
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const signInWithGoogle = async (
    targetScreen: ScreenId = ScreenId.StudentDashboard,
    preferredRole?: PortalRole,
  ) => {
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        await signOut(auth).catch(() => undefined);
        setIsDemoSession(false);
        setSessionRole(null);
        showToast('تعذر إتمام الدخول: يجب أن يكون البريد الإلكتروني للحساب موثقاً.');
        return;
      }

      await ensureUserProfile(cred.user);

      // Always read the authoritative profile document from Firestore rather than trusting stale client closure or login UI role selection.
      const userRef = doc(db, 'users', cred.user.uid);
      const userSnap = await getDoc(userRef);
      const profileData = userSnap.exists() ? userSnap.data() : undefined;

      if (profileData?.active === false) {
        await signOut(auth).catch(() => undefined);
        setIsDemoSession(false);
        setSessionRole(null);
        showToast('تم إيقاف هذا الحساب من قبل إدارة النظم ولا يمكنه تسجيل الدخول حالياً.');
        return;
      }

      const isBootstrap = Boolean(
        cred.user.emailVerified && cred.user.email && BOOTSTRAP_ADMIN_EMAILS.has(cred.user.email),
      );
      const storedRoleRaw = profileData?.portalRole;
      const storedRole = Object.values(PortalRole).includes(storedRoleRaw as PortalRole)
        ? (storedRoleRaw as PortalRole)
        : PortalRole.Student;

      if (isBootstrap && storedRole !== PortalRole.Admin) {
        await updateDoc(userRef, {
          portalRole: PortalRole.Admin,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      const isVerifiedAdmin = isBootstrap || storedRole === PortalRole.Admin;
      const nextSessionRole = isVerifiedAdmin ? PortalRole.Admin : storedRole;
      if (
        !isVerifiedAdmin &&
        preferredRole &&
        preferredRole !== nextSessionRole
      ) {
        showToast(
          `تم الدخول بدورك المعتمد (${nextSessionRole}) وليس بالدور المختار في الشاشة التمهيدية.`,
        );
      } else {
        showToast(`تم تسجيل الدخول الآمن بنجاح (${cred.user.displayName || cred.user.email})`);
      }

      setIsDemoSession(false);
      setSessionRole(nextSessionRole);
      const defaultScreenForRole =
        Object.entries(SCREEN_ALLOWED_ROLES).find(([, roles]) =>
          roles?.includes(nextSessionRole),
        )?.[0] as ScreenId | undefined;
      setScreenHistory([]);
      setActiveScreen(
        isVerifiedAdmin
          ? targetScreen
          : SCREEN_ALLOWED_ROLES[targetScreen]?.includes(nextSessionRole)
            ? targetScreen
            : defaultScreenForRole || ScreenId.StudentDashboard,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'تعذر إتمام المصادقة عبر Google';
      showToast(`تنبيه المصادقة: ${msg}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
      showToast('تم تسجيل الخروج الآمن من الجلسة السحابية.');
    } catch {
      showToast('تعذر تسجيل الخروج.');
    }
    if (typeof window !== 'undefined') {
      try {
        Object.keys(window.localStorage).forEach((key) => {
          if (key.startsWith('la501_dropdown_recent_v1:')) {
            window.localStorage.removeItem(key);
          }
        });
      } catch {
        // Ignore storage errors on sign-out cleanup
      }
    }
    setIsDemoSession(false);
    setSessionRole(null);
    setScreenHistory([]);
    setActiveScreen(ScreenId.UnifiedLogin);
  };

  const navigate = (screen: ScreenId, preferredRole?: PortalRole) => {
    if (screen === ScreenId.UnifiedLogin) {
      setIsDemoSession(false);
      setSessionRole(null);
      setScreenHistory([]);
      setActiveScreen(ScreenId.UnifiedLogin);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!firebaseUser && !isDemoSession) {
      showToast('يرجى تسجيل الدخول أو اختيار بوابة المعاينة للوصول إلى المنظومة.');
      setScreenHistory([]);
      setActiveScreen(ScreenId.UnifiedLogin);
      return;
    }

    if (!isDemoSession && userProfile?.active === false) {
      showToast('تم إيقاف تفعيل هذا الحساب مؤقتاً من إدارة النظام.');
      setScreenHistory([]);
      setActiveScreen(ScreenId.UnifiedLogin);
      return;
    }

    const hasAbsoluteAdmin = Boolean(
      isPortalAdmin || (isDemoSession && sessionRole === PortalRole.Admin),
    );
    const allowedRoles = SCREEN_ALLOWED_ROLES[screen];
    if (!hasAbsoluteAdmin && sessionRole && allowedRoles && !canAccessScreen(screen, sessionRole)) {
      showToast('لا يمكن تبديل الدور بعد تسجيل الدخول. سجّل الخروج للدخول ببوابة أخرى.');
      return;
    }

    if (!hasAbsoluteAdmin && !sessionRole && allowedRoles) {
      const hasAnyAllowed = allowedRoles.some((r) => canAccessRole(r));
      if (!hasAnyAllowed) {
        const assigned = userProfile?.portalRole || PortalRole.Student;
        showToast(
          `صلاحيات الحساب (${assigned}) لا تسمح بفتح هذه البوابة. يمكنك الدخول بحساب مخوّل أو مسؤول النظام.`,
        );
        return;
      }
    }

    let nextEffectiveRole = sessionRole;
    if (!nextEffectiveRole) {
      const entryRole = hasAbsoluteAdmin
        ? PortalRole.Admin
        : preferredRole && canAccessRole(preferredRole)
          ? preferredRole
          : userProfile?.portalRole || PortalRole.Student;
      nextEffectiveRole = entryRole;
      setSessionRole(entryRole);
    }

    if (activeScreen !== ScreenId.UnifiedLogin && activeScreen !== screen) {
      setScreenHistory((prev) =>
        prev[prev.length - 1] === activeScreen ? prev : [...prev.slice(-14), activeScreen],
      );
    }
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    if (screenHistory.length === 0) return;
    const prevScreen = screenHistory[screenHistory.length - 1];
    setScreenHistory((prev) => prev.slice(0, -1));
    setActiveScreen(prevScreen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openStudentFilePage = (
    studentId: string,
    returnTo?: ScreenId,
    initialTab: 'overview' | 'transcript' | 'progress' | 'clearance' | 'certificate' = 'overview',
    preferredRole?: PortalRole,
  ) => {
    setSelectedStudentFileId(studentId);
    setStudentFileReturnScreen(returnTo ?? activeScreen);
    setStudentFileInitialTab(initialTab);
    navigate(ScreenId.TranscriptProgressAlumni, preferredRole);
  };

  const clearStudentFileReturn = () => {
    setStudentFileReturnScreen(null);
  };

  const persistEnrollmentDoc = async (
    uid: string,
    codes: string[],
    confirmed: boolean,
    renewal: 'pending' | 'renewed' | 'frozen',
    paid: boolean,
  ) => {
    const docId = sanitizeDocId(`${uid}_fall2026`);
    const ref = doc(db, 'enrollments', docId);
    try {
      const existingSnap = await getDoc(ref);
      const boundedCodes = codes.slice(0, 12).map((c) => clampStr(c, 20));
      if (!existingSnap.exists()) {
        await setDoc(ref, {
          ownerId: uid,
          termCode: 'FALL-2026',
          selectedCourseCodes: boundedCodes,
          registrationConfirmed: confirmed,
          renewalStatus: renewal,
          tuitionPaid: paid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          selectedCourseCodes: boundedCodes,
          registrationConfirmed: confirmed,
          renewalStatus: renewal,
          tuitionPaid: paid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const addRequest = (title: string, department: string) => {
    if (
      !checkPermission(
        [
          PortalRole.Student,
          PortalRole.Professor,
          PortalRole.Supervisor,
          PortalRole.Coordinator,
          PortalRole.Department,
          PortalRole.School,
          PortalRole.Registrar,
          PortalRole.StudyExams,
          PortalRole.Finance,
          PortalRole.Leadership,
        ],
        undefined,
        'تقديم معاملة إلكترونية',
      )
    ) {
      return;
    }
    const id = `REQ-${generateSecureHex(6)}`;
    const nextItem: ElectronicRequest = {
      id,
      title: clampStr(title, 200) || 'طلب خدمة إلكترونية',
      department: clampStr(department, 120) || 'المسجل العام',
      status: 'pending',
      statusLabel: 'قيد المراجعة',
    };
    setRequests((prev) => [nextItem, ...prev]);

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const docId = sanitizeDocId(`${firebaseUser.uid}_${id}`);
      const ref = doc(db, 'electronic_requests', docId);
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        requestCode: id,
        title: nextItem.title,
        department: nextItem.department,
        status: nextItem.status,
        statusLabel: nextItem.statusLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction('', 'تعديل', `إرسال معاملة إلكترونية: ${nextItem.title}`);
    showToast(`تم تسجيل المعاملة الإلكترونية بنجاح (${id})`);
  };

  const processElectronicRequest = (
    requestId: string,
    status: 'ready' | 'approved',
    statusLabel: string,
    actorLabel = 'القسم المختص',
  ) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target || target.status === 'approved') return;
    const isFinanceReq =
      target.department.includes('المالية') ||
      target.title.includes('تقسيط') ||
      target.title.includes('تأجيل قيد مالي');
    const isDeptReq = target.department.includes('القسم');
    const allowedProcessorRoles: PortalRole[] = isFinanceReq
      ? [PortalRole.Finance]
      : isDeptReq
        ? [PortalRole.Department, PortalRole.Registrar]
        : [PortalRole.Registrar, PortalRole.Department, PortalRole.Finance];
    if (
      !checkPermission(
        allowedProcessorRoles,
        isFinanceReq ? 'finance_holds_clearance' : undefined,
        'معالجة المعاملة الإلكترونية',
      )
    ) {
      return;
    }
    const boundedStatusLabel = clampStr(statusLabel, 80) || 'معتمد';

    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId ? { ...r, status, statusLabel: boundedStatusLabel } : r,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(
        db,
        'electronic_requests',
        sanitizeDocId(`${firebaseUser.uid}_${requestId}`),
      );
      void (async () => {
        try {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              ownerId: firebaseUser.uid,
              requestCode: clampStr(target.id, 32),
              title: clampStr(target.title, 200),
              department: clampStr(target.department, 120),
              status,
              statusLabel: boundedStatusLabel,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (snap.data().status !== 'approved') {
            await updateDoc(ref, {
              status,
              statusLabel: boundedStatusLabel,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, ref.path);
        }
      })();
    }

    setNotifications((prev) => [
      {
        id: `req-proc-${Date.now()}`,
        title: `تحديث المعاملة ${requestId}: ${boundedStatusLabel}`,
        detail: `${target.title} — تمت المعالجة بواسطة ${resolveActorLabel(actorLabel)}`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.StudentDashboard,
      },
      ...prev,
    ]);
    recordAuditAction(actorLabel, 'اعتماد', `معالجة المعاملة الإلكترونية (${requestId}): ${target.title} — ${boundedStatusLabel}`);
    showToast(`تم تحديث حالة المعاملة ${requestId} إلى (${boundedStatusLabel}).`);
  };

  const toggleCourseSelection = (courseKey: string) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تعديل اختيار المقررات')) {
      return;
    }
    const targetCourse = offeredCourses.find((c) => (c.id || c.code) === courseKey);
    if (!targetCourse) return;
    const targetKey = targetCourse.id || targetCourse.code;

    const isSelecting = !targetCourse.selected;
    if (isSelecting) {
      if (!isEnrollmentCalendarWindowOpen) {
        showToast('نافذة التسجيل والإضافة والحذف مغلقة حالياً وفق التقويم الأكاديمي.');
        return;
      }
      if (!targetCourse.prereqMet) {
        showToast(`يتعذر تسجيل ${targetCourse.code}: ${targetCourse.prereqNote}`);
        return;
      }
      const sameCourseOtherGroup = offeredCourses.find(
        (c) =>
          c.selected &&
          c.code === targetCourse.code &&
          (c.id || c.code) !== targetKey,
      );
      if (sameCourseOtherGroup) {
        showToast(
          `المقرر ${targetCourse.code} مختار بالفعل في (${sameCourseOtherGroup.groupCode || 'الشعبة الحالية'}). ألغِ اختيارها أولاً للتبديل إلى مجموعة أخرى.`,
        );
        return;
      }
      const conflictingCourse = offeredCourses.find(
        (c) =>
          c.selected &&
          (c.id || c.code) !== targetKey &&
          schedulesOverlap(c.schedule, targetCourse.schedule),
      );
      if (conflictingCourse) {
        showToast(
          `تعارض زمني في الجدول: موعد ${targetCourse.code} (${targetCourse.schedule}) يتصادم مع المقرر المختار ${conflictingCourse.code} (${conflictingCourse.schedule}).`,
        );
        return;
      }
      const scheduleEntry =
        approvedSemesterSchedule.find((s) => (s.id || s.code) === targetKey) ??
        approvedSemesterSchedule.find(
          (s) => s.code === targetCourse.code && (!targetCourse.groupCode || s.groupCode === targetCourse.groupCode),
        );
      if (scheduleEntry && scheduleEntry.baseEnrolled >= scheduleEntry.maxSeats) {
        showToast(
          `الشعبة ممتلئة للمقرر ${targetCourse.code}${targetCourse.groupCode ? ` (${targetCourse.groupCode})` : ''} (${scheduleEntry.maxSeats} مقعداً).`,
        );
        return;
      }
      const currentCredits = offeredCourses
        .filter((c) => c.selected)
        .reduce((sum, c) => sum + c.credits, 0);
      if (currentCredits + targetCourse.credits > 12) {
        showToast('لا يمكن تجاوز الحد الأقصى للنصاب الفصلي (12 ساعة معتمدة وفق المادة 12)');
        return;
      }
    }

    const nextCourses = offeredCourses.map((course) =>
      (course.id || course.code) === targetKey ? { ...course, selected: !course.selected } : course,
    );

    setOfferedCourses(nextCourses);
    const updatedSelected = nextCourses.filter((c) => c.selected);
    const updatedCodes = updatedSelected.map((c) => c.id || c.code);
    const nextCredits = updatedSelected.reduce((sum, c) => sum + c.credits, 0);
    const effectiveCredits = nextCredits > 0 ? nextCredits : 9;
    const mscCreditFee = feeCatalog.find((f) => f.code === 'FEE-MSC-CR' && f.active)?.amount ?? 120;
    const renewalFee = feeCatalog.find((f) => f.code === 'FEE-RNW-TERM' && f.active)?.amount ?? 250;
    const servicesFee = feeCatalog.find((f) => f.code === 'FEE-LIB-DIG' && f.active)?.amount ?? 120;
    const tuitionComponent = effectiveCredits * mscCreditFee;
    const nextAmount = tuitionComponent + renewalFee + servicesFee;

    updateStudentInvoices('LA-2025-1042', (prev) =>
      prev.map((inv) =>
        inv.id === 'INV-2026-409' && inv.status === 'unpaid'
          ? {
              ...inv,
              description: `رسوم فصل الخريف 2026 (${effectiveCredits} ساعات + تجديد القيد والخدمات)`,
              amount: nextAmount,
              breakdown: [
                {
                  label: `رسوم الساعات المعتمدة (${effectiveCredits} ساعات × ${mscCreditFee} د.ل)`,
                  amount: tuitionComponent,
                  note: `ماجستير هندسة البرمجيات — ${updatedSelected.length || 3} مقررات`,
                },
                { label: 'رسوم تجديد القيد الفصلي', amount: renewalFee, note: 'المادة 12 — اللائحة 501' },
                {
                  label: 'رسوم الخدمات الرقمية والمكتبة المركزية',
                  amount: servicesFee,
                  note: 'قواعد البيانات والبحث العلمي',
                },
              ],
            }
          : inv,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistEnrollmentDoc(
        firebaseUser.uid,
        updatedCodes,
        registrationConfirmed,
        renewalStatus,
        tuitionPaid,
      );
    }
  };

  const switchCourseGroup = (courseKey: string) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تبديل مجموعة المقرر الدراسي')) {
      return;
    }
    const targetCourse = offeredCourses.find((c) => (c.id || c.code) === courseKey);
    if (!targetCourse) return;
    if (targetCourse.selected) return;

    const targetKey = targetCourse.id || targetCourse.code;
    if (!isEnrollmentCalendarWindowOpen) {
      showToast('نافذة التسجيل والإضافة والحذف مغلقة حالياً وفق التقويم الأكاديمي.');
      return;
    }
    if (!targetCourse.prereqMet) {
      showToast(`يتعذر تسجيل ${targetCourse.code}: ${targetCourse.prereqNote}`);
      return;
    }

    const previousGroup = offeredCourses.find(
      (c) => c.selected && c.code === targetCourse.code && (c.id || c.code) !== targetKey,
    );
    const conflictingCourse = offeredCourses.find(
      (c) =>
        c.selected &&
        c.code !== targetCourse.code &&
        schedulesOverlap(c.schedule, targetCourse.schedule),
    );
    if (conflictingCourse) {
      showToast(
        `تعارض زمني في الجدول: موعد ${targetCourse.code} (${targetCourse.schedule}) يتصادم مع المقرر المختار ${conflictingCourse.code} (${conflictingCourse.schedule}).`,
      );
      return;
    }

    const scheduleEntry =
      approvedSemesterSchedule.find((s) => (s.id || s.code) === targetKey) ??
      approvedSemesterSchedule.find(
        (s) =>
          s.code === targetCourse.code &&
          (!targetCourse.groupCode || s.groupCode === targetCourse.groupCode),
      );
    if (scheduleEntry && scheduleEntry.baseEnrolled >= scheduleEntry.maxSeats) {
      showToast(
        `الشعبة ممتلئة للمقرر ${targetCourse.code}${targetCourse.groupCode ? ` (${targetCourse.groupCode})` : ''} (${scheduleEntry.maxSeats} مقعداً).`,
      );
      return;
    }

    const currentCredits = offeredCourses
      .filter((c) => c.selected)
      .reduce((sum, c) => sum + c.credits, 0);
    const adjustedCredits =
      currentCredits - (previousGroup?.credits || 0) + targetCourse.credits;
    if (adjustedCredits > 12) {
      showToast('لا يمكن تجاوز الحد الأقصى للنصاب الفصلي (12 ساعة معتمدة وفق المادة 12)');
      return;
    }

    const nextCourses = offeredCourses.map((course) => {
      if (course.code !== targetCourse.code) return course;
      return { ...course, selected: (course.id || course.code) === targetKey };
    });

    setOfferedCourses(nextCourses);
    const updatedSelected = nextCourses.filter((c) => c.selected);
    const updatedCodes = updatedSelected.map((c) => c.id || c.code);
    const nextCredits = updatedSelected.reduce((sum, c) => sum + c.credits, 0);
    const effectiveCredits = nextCredits > 0 ? nextCredits : 9;
    const mscCreditFee = feeCatalog.find((f) => f.code === 'FEE-MSC-CR' && f.active)?.amount ?? 120;
    const renewalFee = feeCatalog.find((f) => f.code === 'FEE-RNW-TERM' && f.active)?.amount ?? 250;
    const servicesFee = feeCatalog.find((f) => f.code === 'FEE-LIB-DIG' && f.active)?.amount ?? 120;
    const tuitionComponent = effectiveCredits * mscCreditFee;
    const nextAmount = tuitionComponent + renewalFee + servicesFee;

    updateStudentInvoices('LA-2025-1042', (prev) =>
      prev.map((inv) =>
        inv.id === 'INV-2026-409' && inv.status === 'unpaid'
          ? {
              ...inv,
              description: `رسوم فصل الخريف 2026 (${effectiveCredits} ساعات + تجديد القيد والخدمات)`,
              amount: nextAmount,
              breakdown: [
                {
                  label: `رسوم الساعات المعتمدة (${effectiveCredits} ساعات × ${mscCreditFee} د.ل)`,
                  amount: tuitionComponent,
                  note: `ماجستير هندسة البرمجيات — ${updatedSelected.length || 3} مقررات`,
                },
                { label: 'رسوم تجديد القيد الفصلي', amount: renewalFee, note: 'المادة 12 — اللائحة 501' },
                {
                  label: 'رسوم الخدمات الرقمية والمكتبة المركزية',
                  amount: servicesFee,
                  note: 'قواعد البيانات والبحث العلمي',
                },
              ],
            }
          : inv,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistEnrollmentDoc(
        firebaseUser.uid,
        updatedCodes,
        registrationConfirmed,
        renewalStatus,
        tuitionPaid,
      );
    }

    const facultyText = formatInstructorsSummary(targetCourse);
    showToast(
      previousGroup
        ? `تم التبديل في مقرر ${targetCourse.code} من ${previousGroup.groupCode || 'الشعبة السابقة'} إلى ${targetCourse.groupCode || 'المجموعة المختارة'} (${facultyText}).`
        : `تم اختيار ${targetCourse.code}${targetCourse.groupCode ? ` (${targetCourse.groupCode})` : ''} — ${facultyText}.`,
    );
  };

  const confirmRegistration = (isDraft: boolean) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تأكيد تسجيل المقررات')) {
      return;
    }
    const selectedCourses = offeredCourses.filter((c) => c.selected);
    const selectedCodes = selectedCourses.map((c) => c.id || c.code);
    const totalCredits = selectedCourses.reduce((sum, c) => sum + c.credits, 0);

    for (let i = 0; i < selectedCourses.length; i += 1) {
      for (let j = i + 1; j < selectedCourses.length; j += 1) {
        if (schedulesOverlap(selectedCourses[i].schedule, selectedCourses[j].schedule)) {
          showToast(
            `تعارض زمني في الجدول: لا يمكن تأكيد التسجيل لوجود تصادم بين ${selectedCourses[i].code} و${selectedCourses[j].code}.`,
          );
          return;
        }
      }
    }

    if (!isDraft && !isEnrollmentCalendarWindowOpen) {
      showToast('تعذر اعتماد التسجيل: بوابة التسجيل والإضافة والحذف مغلقة حالياً في التقويم الأكاديمي.');
      return;
    }
    if (!isDraft && (totalCredits < 6 || totalCredits > 12)) {
      showToast('النصاب النظامي للتسجيل الفصلي يجب أن يكون بين 6 و 12 ساعة معتمدة وفق المادة 12 من اللائحة 501');
      return;
    }
    if (isDraft) {
      if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
        void persistEnrollmentDoc(
          firebaseUser.uid,
          selectedCodes,
          false,
          renewalStatus,
          tuitionPaid,
        );
      }
      showToast(`تم حفظ مسودة التسجيل (${totalCredits} ساعات معتمدة)`);
      return;
    }
    setRegistrationConfirmed(true);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistEnrollmentDoc(
        firebaseUser.uid,
        selectedCodes,
        true,
        renewalStatus,
        tuitionPaid,
      );
    }
    recordAuditAction(
      'أحمد محمد السنوسي (LA-2025-1042)',
      'اعتماد',
      `تأكيد التسجيل الفصلي لعدد ${totalCredits} ساعة معتمدة (0 تعارضات)`,
    );
    showToast('تم إرسال طلب التسجيل للاعتماد من المشرف الأكاديمي والقسم العلمي');
  };

  const persistThesisDoc = async (
    uid: string,
    title: string,
    progress: number,
    deposited: boolean,
    draftName?: string,
  ) => {
    const ref = doc(db, 'thesis_records', sanitizeDocId(uid));
    try {
      const snap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        title: clampStr(title, 300),
        progress: Math.max(0, Math.min(100, progress)),
        libraryDeposited: deposited,
        updatedAt: serverTimestamp(),
      };
      if (draftName) payload.lastDraftName = clampStr(draftName, 160);

      if (!snap.exists()) {
        await setDoc(ref, {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const updateThesisTitle = (newTitle: string) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تعديل عنوان الرسالة العلمية')) {
      return;
    }
    const bounded = clampStr(newTitle, 300);
    setThesisTitle(bounded);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistThesisDoc(firebaseUser.uid, bounded, thesisProgress, libraryDeposited);
    }
    addRequest('طلب تعديل عنوان رسالة الماجستير', 'مجلس القسم العلمي');
  };

  const uploadThesisDraft = (chapterName: string) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'رفع مسودة الرسالة العلمية')) {
      return;
    }
    const nextProgress = Math.min(100, Math.max(thesisProgress, 78));
    setThesisProgress(nextProgress);
    setLibraryDeposited(true);
    setSupervisedStudents((prev) =>
      prev.map((s) =>
        s.id === 'LA-2025-1042' && !s.recommendedForDefense
          ? {
              ...s,
              progress: Math.max(s.progress, nextProgress),
              status: nextProgress >= 90 ? 'جاهز للمناقشة' : 'مسودة مرفوعة للمراجعة',
              statusVariant: nextProgress >= 90 ? 'success' : 'warning',
            }
          : s,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistThesisDoc(
        firebaseUser.uid,
        thesisTitle,
        nextProgress,
        true,
        chapterName,
      );
    }
    recordAuditAction(
      'أحمد محمد السنوسي (LA-2025-1042)',
      'تعديل',
      `رفع مسودة الرسالة العلمية: ${clampStr(chapterName, 120)}`,
    );
    showToast(`تم رفع "${chapterName}" وإحالته لفحص الاقتباس والمشرف العلمي`);
  };

  const payCurrentInvoice = (
    method: string,
    options?: { invoiceId?: string; referenceNumber?: string },
  ) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'إرسال إشعار السداد')) return;
    const cleanMethod = clampStr(method, 48) || 'حوالة / سداد إلكتروني';
    const cleanRef = clampStr(
      options?.referenceNumber || `TXN-2026-${generateSecureHex(6)}`,
      20,
    );

    const targetInvoice =
      invoices.find((inv) =>
        options?.invoiceId ? inv.id === options.invoiceId : inv.status === 'unpaid',
      ) ?? invoices.find((inv) => inv.status === 'unpaid');
    if (!targetInvoice) {
      showToast('لا توجد فواتير مستحقة لإرسال إشعار سداد لها حالياً.');
      return;
    }
    const claimAmount = targetInvoice.amount ?? 1450;
    const methodStored = clampStr(`${cleanMethod} — مرجع: ${cleanRef}`, 80);

    setFinanceAccounts((prev) =>
      prev.map((acc) =>
        acc.studentId === 'LA-2025-1042'
          ? {
              ...acc,
              paymentStatus: 'pending_transfer',
              paymentMethod: cleanMethod,
              bankReference: cleanRef,
              updatedAt: '2026-12-04',
            }
          : acc,
      ),
    );
    updateStudentInvoices('LA-2025-1042', (prev) =>
      prev.map((inv) =>
        inv.id === targetInvoice.id && inv.status === 'unpaid'
          ? {
              ...inv,
              status: 'pending_transfer',
              paymentMethod: cleanMethod,
              referenceNumber: cleanRef,
            }
          : inv,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const invRef = doc(db, 'invoices', sanitizeDocId(`${firebaseUser.uid}_INV_2026_44109`));
      void (async () => {
        try {
          const snap = await getDoc(invRef);
          if (!snap.exists()) {
            await setDoc(invRef, {
              ownerId: firebaseUser.uid,
              invoiceCode: targetInvoice.id || 'INV-2026-409',
              description: clampStr(
                targetInvoice.description || 'رسوم تجديد القيد والساعات المعتمدة — خريف 2026',
                200,
              ),
              amount: Math.max(0, Math.min(100000, claimAmount)),
              status: 'pending_transfer',
              method: methodStored,
              referenceNumber: cleanRef,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (snap.data().status !== 'paid') {
            await updateDoc(invRef, {
              status: 'pending_transfer',
              method: methodStored,
              referenceNumber: cleanRef,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, invRef.path);
        }
      })();
    }

    setNotifications((prev) => [
      {
        id: `FIN-NTF-${Date.now()}`,
        title: `استلام إشعار السداد (${targetInvoice.id}) — قيد مراجعة المالية`,
        detail: `تم إرسال مرجع السداد (${cleanRef}) عبر ${cleanMethod} بمبلغ ${claimAmount.toLocaleString('en-US')} د.ل للمطابقة من مكتب الشؤون المالية قبل رفع القيد.`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.FinanceTuitionFees,
      },
      ...prev,
    ]);

    recordAuditAction(
      'أحمد محمد السنوسي (LA-2025-1042)',
      'تعديل',
      `تقديم إشعار سداد مالي (${claimAmount} د.ل) عبر ${cleanMethod} — مرجع ${cleanRef} بانتظار اعتماد المالية`,
    );
    showToast(`تم إرسال إشعار السداد (${cleanRef}) إلى مكتب الشؤون المالية للمطابقة والاعتماد.`);
  };

  const requestFinancialDeferment = (reason: string, installmentPlan: string) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تقديم التماس تقسيط مالي')) {
      return;
    }
    const cleanReason = clampStr(reason, 120) || 'طلب تقسيط رسوم الفصل الدراسي';
    const cleanPlan = clampStr(installmentPlan, 60) || 'دفعتان شهريتان';
    addRequest(`التماس تقسيط / تأجيل قيد مالي (${cleanPlan}): ${cleanReason}`, 'الشؤون المالية والمسجل العام');
    setNotifications((prev) => [
      {
        id: `FIN-DEF-${Date.now()}`,
        title: 'تم استلام التماس تقسيط الرسوم المالية',
        detail: `الخطة المطلوبة: ${cleanPlan} — قيد المراجعة المالية والإدارية دون إيقاف القيد المبدئي.`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.FinanceTuitionFees,
      },
      ...prev,
    ]);
  };

  const verifyFinancePayment = (studentId: string, customReceipt?: string) => {
    if (!checkPermission([PortalRole.Finance], 'finance_assess_collect', 'اعتماد التحصيل المالي')) {
      return;
    }
    const target = financeAccounts.find((a) => a.studentId === studentId);
    if (!target || target.amountDue <= 0) {
      showToast('لا توجد مستحقات غير مسددة لهذا الحساب.');
      return;
    }
    const receiptCode = clampStr(
      customReceipt || `RCP-2026-${target.invoiceId.split('-').pop() || '4090'}`,
      40,
    );
    const settledAmount = target.amountDue;

    setFinanceAccounts((prev) =>
      prev.map((acc) =>
        acc.studentId === studentId
          ? {
              ...acc,
              amountPaid: acc.amountPaid + settledAmount,
              amountDue: 0,
              paymentStatus: 'paid',
              paymentMethod: acc.paymentMethod || 'اعتماد خزينة الشؤون المالية',
              bankReference: acc.bankReference || `FIN-${generateSecureDigits(5)}`,
              receiptId: receiptCode,
              holdActive: false,
              updatedAt: formatDateOnly(),
            }
          : acc,
      ),
    );

    const settledRefCode = target.bankReference || `FIN-${generateSecureDigits(5)}`;
    const settledMethod = target.paymentMethod || 'اعتماد خزينة الشؤون المالية';

    updateStudentInvoices(studentId, (prev) => {
      const hasOpen = prev.some((inv) => inv.status !== 'paid');
      if (!hasOpen) {
        return [
          {
            id: target.invoiceId || `INV-2026-${generateSecureDigits(4)}`,
            description: `تسوية مستحقات ${target.term} (${target.programName})`,
            amount: settledAmount,
            status: 'paid',
            receiptId: receiptCode,
            term: target.term,
            issuedDate: formatDateOnly(),
            paidDate: formatDateOnly(),
            paymentMethod: settledMethod,
            referenceNumber: settledRefCode,
            breakdown: [{ label: `تسوية مستحقات ${target.term}`, amount: settledAmount }],
          },
          ...prev,
        ];
      }
      return prev.map((inv) =>
        inv.status !== 'paid'
          ? {
              ...inv,
              status: 'paid',
              receiptId: receiptCode,
              paidDate: formatDateOnly(),
              paymentMethod: settledMethod,
              referenceNumber: inv.referenceNumber || settledRefCode,
            }
          : inv,
      );
    });

    if (studentId === 'LA-2025-1042') {
      setTuitionPaid(true);
      setRenewalStatus('renewed');
      setSelectedReceiptId(receiptCode);
      if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
        const selectedCodes = offeredCourses.filter((c) => c.selected).map((c) => c.id || c.code);
        void persistEnrollmentDoc(
          firebaseUser.uid,
          selectedCodes,
          registrationConfirmed,
          'renewed',
          true,
        );
        const invRef = doc(db, 'invoices', sanitizeDocId(`${firebaseUser.uid}_INV_2026_44109`));
        void (async () => {
          try {
            const snap = await getDoc(invRef);
            const methodStr = clampStr(
              `${target.paymentMethod || 'اعتماد الشؤون المالية'} — مرجع: ${target.bankReference || 'FIN-CHK-2026'}`,
              80,
            );
            if (!snap.exists()) {
              await setDoc(invRef, {
                ownerId: firebaseUser.uid,
                invoiceCode: target.invoiceId || 'INV-2026-409',
                description: 'رسوم تجديد القيد والساعات المعتمدة — خريف 2026',
                amount: Math.max(0, Math.min(100000, settledAmount)),
                status: 'paid',
                receiptId: receiptCode,
                method: methodStr,
                referenceNumber: target.bankReference || 'FIN-CHK-2026',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else if (snap.data().status !== 'paid') {
              await updateDoc(invRef, {
                status: 'paid',
                receiptId: receiptCode,
                method: methodStr,
                referenceNumber: target.bankReference || 'FIN-CHK-2026',
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, invRef.path);
          }
        })();
      }
    }

    setAlumniCandidates((prev) =>
      prev.map((cand) =>
        cand.studentId === studentId
          ? {
              ...cand,
              clearanceComplete: true,
              clearanceLabel: 'خالص الذمة المالية (معتمد من المالية)',
            }
          : cand,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'finance_verify',
        studentId,
        receiptCode,
        `اعتماد سداد ${settledAmount} د.ل`,
      );
    }

    setNotifications((prev) => [
      {
        id: `FIN-VER-${Date.now()}`,
        title: `اعتماد مالي وإصدار الإيصال ${receiptCode}`,
        detail: `تمت مطابقة سداد ${target.studentName} (${settledAmount.toLocaleString('en-US')} د.ل) ورفع القيد المالي.`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.FinanceTuitionFees,
      },
      ...prev,
    ]);

    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      'اعتماد',
      `مطابقة وتأكيد تحصيل ${settledAmount} د.ل للطالب ${target.studentName} (${studentId}) وإصدار إيصال ${receiptCode}`,
    );
    showToast(`تم اعتماد السداد وإصدار الإيصال (${receiptCode}) ورفع القيد المالي عن ${target.studentName}.`);
  };

  const issueStudentFeeInvoice = (studentId: string, description: string, amount: number) => {
    if (!checkPermission([PortalRole.Finance], 'finance_assess_collect', 'إصدار الفواتير')) {
      return;
    }
    const cleanDesc = clampStr(description, 160);
    const boundedAmount = Math.max(50, Math.min(25000, Math.round(amount)));
    const target = financeAccounts.find((a) => a.studentId === studentId);
    if (!target || !cleanDesc) return;

    const nextInvId = `INV-2026-${generateSecureDigits(4)}`;
    setFinanceAccounts((prev) =>
      prev.map((acc) =>
        acc.studentId === studentId
          ? {
              ...acc,
              invoiceId: nextInvId,
              amountDue: acc.amountDue + boundedAmount,
              paymentStatus: 'unpaid',
              holdActive: true,
              updatedAt: formatDateOnly(),
            }
          : acc,
      ),
    );

    updateStudentInvoices(studentId, (prev) => [
      {
        id: nextInvId,
        description: cleanDesc,
        amount: boundedAmount,
        status: 'unpaid',
        term: 'الخريف 2026',
        issuedDate: formatDateOnly(),
        dueDate: '2026-12-25',
        breakdown: [
          { label: cleanDesc, amount: boundedAmount, note: 'صادرة عن مكتب الشؤون المالية' },
        ],
      },
      ...prev,
    ]);

    if (studentId === 'LA-2025-1042') {
      setTuitionPaid(false);
    }

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'finance_invoice',
        `${studentId}_${nextInvId}`,
        String(boundedAmount),
        cleanDesc,
      );
    }

    setNotifications((prev) => [
      {
        id: `FIN-INV-${Date.now()}`,
        title: `إصدار مطالبة مالية جديدة (${nextInvId})`,
        detail: `${cleanDesc} بمبلغ ${boundedAmount.toLocaleString('en-US')} د.ل — أُدرجت في حساب ${target.studentName}.`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.FinanceTuitionFees,
      },
      ...prev,
    ]);

    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      'تعديل',
      `إصدار فاتورة مالية (${nextInvId}) للطالب ${target.studentName} (${studentId}) بمبلغ ${boundedAmount} د.ل: ${cleanDesc}`,
    );
    showToast(`تم إصدار الفاتورة ${nextInvId} بمبلغ ${boundedAmount.toLocaleString('en-US')} د.ل وإدراجها في القيود.`);
  };

  const upsertFeePolicyItem = (item: FeePolicyItem): boolean => {
    if (
      !checkPermission(
        [PortalRole.Finance],
        'finance_assess_collect',
        'تحديث جدول التعريفة والرسوم المالية',
      )
    ) {
      return false;
    }
    const cleanCode = clampStr(item.code.trim().toUpperCase(), 24);
    const cleanTitle = clampStr(item.title.trim(), 140);
    const cleanBasis = clampStr(item.basis.trim(), 100);
    const cleanReg = clampStr(item.regulationRef.trim(), 120);
    const boundedAmount = Math.max(10, Math.min(25000, Math.round(item.amount)));

    if (!cleanCode || !cleanTitle) {
      showToast('يرجى إدخال رمز البند المالي وعنوانه بشكل صحيح.');
      return false;
    }

    const exists = feeCatalog.some((f) => f.id === item.id || f.code === cleanCode);
    const normalizedItem: FeePolicyItem = {
      ...item,
      id: item.id || cleanCode,
      code: cleanCode,
      title: cleanTitle,
      basis: cleanBasis || 'رسم مقرر',
      regulationRef: cleanReg || 'اللائحة المالية للدراسات العليا (501)',
      amount: boundedAmount,
      updatedAt: formatDateOnly(),
    };

    const nextCatalog = exists
      ? feeCatalog.map((f) =>
          f.id === normalizedItem.id || f.code === cleanCode ? normalizedItem : f,
        )
      : [normalizedItem, ...feeCatalog];
    setFeeCatalog(nextCatalog);

    // Sync active unpaid primary enrollment invoice if core MSc tariff changed
    const mscCreditFee = nextCatalog.find((f) => f.code === 'FEE-MSC-CR' && f.active)?.amount ?? 120;
    const renewalFee = nextCatalog.find((f) => f.code === 'FEE-RNW-TERM' && f.active)?.amount ?? 250;
    const servicesFee = nextCatalog.find((f) => f.code === 'FEE-LIB-DIG' && f.active)?.amount ?? 120;
    const selectedArr = offeredCourses.filter((c) => c.selected);
    const effectiveCredits = selectedArr.reduce((sum, c) => sum + c.credits, 0) || 9;
    const tuitionComponent = effectiveCredits * mscCreditFee;
    const nextAmount = tuitionComponent + renewalFee + servicesFee;

    updateStudentInvoices('LA-2025-1042', (prev) =>
      prev.map((inv) =>
        inv.id === 'INV-2026-409' && inv.status === 'unpaid'
          ? {
              ...inv,
              description: `رسوم فصل الخريف 2026 (${effectiveCredits} ساعات + تجديد القيد والخدمات)`,
              amount: nextAmount,
              breakdown: [
                {
                  label: `رسوم الساعات المعتمدة (${effectiveCredits} ساعات × ${mscCreditFee} د.ل)`,
                  amount: tuitionComponent,
                  note: `ماجستير هندسة البرمجيات — ${selectedArr.length || 3} مقررات`,
                },
                { label: 'رسوم تجديد القيد الفصلي', amount: renewalFee, note: 'المادة 12 — اللائحة 501' },
                {
                  label: 'رسوم الخدمات الرقمية والمكتبة المركزية',
                  amount: servicesFee,
                  note: 'قواعد البيانات والبحث العلمي',
                },
              ],
            }
          : inv,
      ),
    );

    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      exists ? 'تعديل' : 'اعتماد',
      `${exists ? 'تعديل' : 'اعتماد'} بند رسم مالي (${normalizedItem.code}): ${normalizedItem.title} بقيمة ${boundedAmount} د.ل`,
    );
    showToast(
      `تم ${exists ? 'تحديث' : 'إضافة'} بند الرسوم ${normalizedItem.code} (${boundedAmount.toLocaleString('en-US')} د.ل) وتفعيله على المنظومة.`,
    );
    return true;
  };

  const toggleFeePolicyActive = (feeId: string) => {
    if (
      !checkPermission(
        [PortalRole.Finance],
        'finance_assess_collect',
        'تغيير حالة تفعيل بند الرسوم',
      )
    ) {
      return;
    }
    const target = feeCatalog.find((f) => f.id === feeId);
    if (!target) return;
    const nextActive = !target.active;
    setFeeCatalog((prev) =>
      prev.map((f) =>
        f.id === feeId ? { ...f, active: nextActive, updatedAt: formatDateOnly() } : f,
      ),
    );
    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      'تعديل',
      `${nextActive ? 'تفعيل' : 'تعطيل'} بند الرسوم ${target.code} (${target.title})`,
    );
    showToast(`تم ${nextActive ? 'تفعيل' : 'تعطيل'} البند المالي (${target.title}).`);
  };

  const imposeFeeAssessment = ({
    feeCode,
    description,
    amount,
    scope,
    studentId,
    programFilter,
    dueDate,
    activateHold = true,
  }: {
    feeCode?: string;
    description: string;
    amount: number;
    scope: FeeImpositionScope;
    studentId?: string;
    programFilter?: string;
    dueDate?: string;
    activateHold?: boolean;
  }): boolean => {
    if (
      !checkPermission(
        [PortalRole.Finance],
        'finance_assess_collect',
        'فرض وإصدار رسوم مالية',
      )
    ) {
      return false;
    }
    const cleanDesc = clampStr(description.trim(), 160);
    const boundedAmount = Math.max(10, Math.min(25000, Math.round(amount)));
    if (!cleanDesc) {
      showToast('يرجى إدخال وصف واضح للرسوم المفروضة.');
      return false;
    }

    const targets = financeAccounts.filter((acc) => {
      if (scope === 'single') return acc.studentId === studentId;
      if (scope === 'program') {
        return programFilter ? acc.programName.includes(programFilter) : false;
      }
      return true;
    });

    if (targets.length === 0) {
      showToast('لم يتم العثور على طلبة مطابقين لنطاق الفرض المحدد.');
      return false;
    }

    const targetIds = new Set(targets.map((t) => t.studentId));
    const generatedIds = new Map<string, string>();
    targets.forEach((t) => {
      generatedIds.set(t.studentId, `INV-2026-${generateSecureDigits(4)}`);
    });

    const effectiveDueDate = dueDate || '2026-12-25';
    setFinanceAccounts((prev) =>
      prev.map((acc) => {
        if (!targetIds.has(acc.studentId)) return acc;
        const invId = generatedIds.get(acc.studentId) || acc.invoiceId;
        return {
          ...acc,
          invoiceId: invId,
          amountDue: acc.amountDue + boundedAmount,
          paymentStatus: 'unpaid',
          holdActive: activateHold ? true : acc.holdActive,
          updatedAt: formatDateOnly(),
        };
      }),
    );

    targets.forEach((t) => {
      const invId = generatedIds.get(t.studentId) || `INV-2026-${generateSecureDigits(4)}`;
      updateStudentInvoices(t.studentId, (prev) => [
        {
          id: invId,
          description: feeCode ? `${cleanDesc} (${feeCode})` : cleanDesc,
          amount: boundedAmount,
          status: 'unpaid',
          term: 'الخريف 2026',
          issuedDate: formatDateOnly(),
          dueDate: effectiveDueDate,
          breakdown: [
            {
              label: cleanDesc,
              amount: boundedAmount,
              note: feeCode
                ? `فرض مالي معتمد (${feeCode})`
                : 'رسوم مفروضة من مكتب الشؤون المالية',
            },
          ],
        },
        ...prev,
      ]);
    });

    if (targetIds.has('LA-2025-1042')) {
      setTuitionPaid(false);
    }

    const scopeLabel =
      scope === 'single'
        ? `الطالب ${targets[0].studentName} (${targets[0].studentId})`
        : scope === 'program'
          ? `طلبة برنامج ${programFilter} (${targets.length} طلبة)`
          : `جميع الطلبة المقيدين (${targets.length} طلبة)`;

    setNotifications((prev) => [
      {
        id: `FIN-IMP-${Date.now()}`,
        title: `فرض رسم مالي: ${cleanDesc}`,
        detail: `قيمة ${boundedAmount.toLocaleString('en-US')} د.ل على ${scopeLabel}${activateHold ? ' مع تفعيل القيد المالي' : ''}.`,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.FinanceTuitionFees,
      },
      ...prev,
    ]);

    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      'اعتماد',
      `فرض رسوم مالية (${feeCode || 'مخصص'}) بقيمة ${boundedAmount} د.ل على ${scopeLabel}: ${cleanDesc}`,
    );
    showToast(
      `تم فرض "${cleanDesc}" بقيمة ${boundedAmount.toLocaleString('en-US')} د.ل على ${scopeLabel}.`,
    );
    return true;
  };

  const toggleFinancialHold = (studentId: string, reason?: string) => {
    if (
      !checkPermission(
        [PortalRole.Finance],
        'finance_holds_clearance',
        'إدارة القيود المالية وبراءة الذمة',
      )
    ) {
      return;
    }
    const target = financeAccounts.find((a) => a.studentId === studentId);
    if (!target) return;
    const nextHold = !target.holdActive;

    setFinanceAccounts((prev) =>
      prev.map((acc) =>
        acc.studentId === studentId
          ? { ...acc, holdActive: nextHold, updatedAt: formatDateOnly() }
          : acc,
      ),
    );

    if (studentId === 'LA-2025-1042' && !nextHold) {
      setTuitionPaid(true);
    }

    setAlumniCandidates((prev) =>
      prev.map((cand) =>
        cand.studentId === studentId
          ? {
              ...cand,
              clearanceComplete: !nextHold,
              clearanceLabel: nextHold
                ? 'مقيد مالياً — بانتظار السداد'
                : 'خالص الذمة (رُفع القيد من المالية)',
            }
          : cand,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'finance_hold',
        studentId,
        nextHold ? 'locked' : 'cleared',
        reason || (nextHold ? 'تفعيل قيد مالي مانع' : 'رفع القيد المالي ومنح براءة الذمة'),
      );
    }

    recordAuditAction(
      'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      'اعتماد',
      `${nextHold ? 'تفعيل قيد مالي' : 'رفع القيد المالي ومنح براءة الذمة'} للطالب ${target.studentName} (${studentId})${reason ? ` — ${reason}` : ''}`,
    );
    showToast(
      nextHold
        ? `تم تفعيل القيد المالي على حساب ${target.studentName}.`
        : `تم رفع القيد المالي ومنح براءة الذمة لحساب ${target.studentName}.`,
    );
  };

  const reviewFinancialDefermentRequest = (
    requestId: string,
    decision: 'approved' | 'rejected',
  ) => {
    if (!checkPermission([PortalRole.Finance], 'finance_holds_clearance', 'البت في التماسات التقسيط')) {
      return;
    }
    if (decision === 'approved') {
      processElectronicRequest(
        requestId,
        'approved',
        'معتمد (تقسيط مجدول — قيد مرفوع مؤقتاً)',
        'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      );
      setFinanceAccounts((prev) =>
        prev.map((acc) =>
          acc.paymentStatus === 'installment_plan' || acc.studentId === 'LA-2025-1042'
            ? { ...acc, defermentApproved: true, holdActive: false, updatedAt: formatDateOnly() }
            : acc,
        ),
      );
    } else {
      processElectronicRequest(
        requestId,
        'ready',
        'مُرجع لاستكمال الدفعة المقدمة',
        'أ. سعاد فرج الفيتوري (FIN-OFF-01)',
      );
    }
  };

  const completeEnrollmentRenewal = (
    requestType: 'renewal' | 'freeze',
    methodLabel: string,
  ) => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تقديم طلب تجديد أو إيقاف القيد')) {
      return;
    }
    const nextRenewal: 'pending' | 'renewed' | 'frozen' =
      requestType === 'renewal' ? (tuitionPaid ? 'renewed' : 'pending') : 'frozen';
    const refCode = `RNW-2026-${generateSecureHex(6)}`;
    setRenewalStatus(nextRenewal);
    setFinanceAccounts((prev) =>
      prev.map((acc) =>
        acc.studentId === 'LA-2025-1042'
          ? {
              ...acc,
              paymentStatus: 'pending_transfer',
              paymentMethod: methodLabel,
              bankReference: refCode,
              updatedAt: formatDateOnly(),
            }
          : acc,
      ),
    );
    updateStudentInvoices('LA-2025-1042', (prev) =>
      prev.map((inv) =>
        inv.status === 'unpaid'
          ? {
              ...inv,
              status: 'pending_transfer',
              paymentMethod: methodLabel,
              referenceNumber: refCode,
            }
          : inv,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const selectedCodes = offeredCourses.filter((c) => c.selected).map((c) => c.id || c.code);
      void persistEnrollmentDoc(
        firebaseUser.uid,
        selectedCodes,
        registrationConfirmed,
        nextRenewal,
        false,
      );
      const invRef = doc(db, 'invoices', sanitizeDocId(`${firebaseUser.uid}_INV_2026_44109`));
      void (async () => {
        try {
          const snap = await getDoc(invRef);
          if (!snap.exists()) {
            await setDoc(invRef, {
              ownerId: firebaseUser.uid,
              invoiceCode: 'INV-2026-44109',
              description: 'رسوم تجديد القيد والساعات المعتمدة — خريف 2026',
              amount: 1450,
              status: 'pending_transfer',
              method: clampStr(`${methodLabel} — مرجع: ${refCode}`, 80) || 'حوالة قيد المطابقة',
              referenceNumber: refCode,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (snap.data().status !== 'paid') {
            await updateDoc(invRef, {
              status: 'pending_transfer',
              method: clampStr(`${methodLabel} — مرجع: ${refCode}`, 80) || 'حوالة قيد المطابقة',
              referenceNumber: refCode,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, invRef.path);
        }
      })();
    }
    recordAuditAction(
      'أحمد محمد السنوسي (LA-2025-1042)',
      'تعديل',
      requestType === 'renewal'
        ? `تقديم طلب تجديد القيد لفصل خريف 2026 وإرسال إشعار السداد عبر ${methodLabel} (مرجع ${refCode}) لمطابقة المالية`
        : `تقديم طلب إيقاف قيد مؤقت (المادة 18) وإرسال إشعار رسم المعاملة عبر ${methodLabel} (مرجع ${refCode})`,
    );
  };

  type AcademicDecisionType =
    | 'approval'
    | 'defense'
    | 'committee'
    | 'prof_sheet'
    | 'dept_sheet'
    | 'exams_sheet'
    | 'syllabus'
    | 'equivalency'
    | 'dept_enrollment'
    | 'coord_alert'
    | 'coordinator_assign'
    | 'admission'
    | 'phase'
    | 'vp_decision'
    | 'finance_verify'
    | 'finance_hold'
    | 'finance_invoice'
    | 'lifecycle_stage'
    | 'trigger_rule';

  const persistAcademicDecision = async (
    uid: string,
    decisionType: AcademicDecisionType,
    targetId: string,
    statusValue: string,
    note?: string,
  ) => {
    const docId = sanitizeDocId(`${uid}_${decisionType}_${targetId}`);
    const ref = doc(db, 'academic_decisions', docId);
    try {
      const boundedStatus = clampStr(statusValue, 80) || 'updated';
      const boundedNote = note ? clampStr(note, 240) : undefined;
      const alreadyExists = knownDecisionDocIdsRef.current.has(docId)
        ? true
        : (await getDoc(ref)).exists();
      if (!alreadyExists) {
        await setDoc(ref, {
          ownerId: uid,
          decisionType,
          targetId: clampStr(targetId, 64),
          statusValue: boundedStatus,
          ...(boundedNote ? { note: boundedNote } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownDecisionDocIdsRef.current.add(docId);
      } else {
        knownDecisionDocIdsRef.current.add(docId);
        await updateDoc(ref, {
          statusValue: boundedStatus,
          ...(boundedNote ? { note: boundedNote } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const persistAcademicDecisionBatch = async (
    uid: string,
    entries: Array<{
      decisionType: AcademicDecisionType;
      targetId: string;
      statusValue: string;
      note?: string;
    }>,
  ) => {
    if (entries.length === 0) return;
    try {
      const uncachedEntries = entries.filter(
        (e) =>
          !knownDecisionDocIdsRef.current.has(
            sanitizeDocId(`${uid}_${e.decisionType}_${e.targetId}`),
          ),
      );
      const existsMap = new Map<string, boolean>();
      if (uncachedEntries.length > 0) {
        const snaps = await Promise.all(
          uncachedEntries.map((e) => {
            const docId = sanitizeDocId(`${uid}_${e.decisionType}_${e.targetId}`);
            return getDoc(doc(db, 'academic_decisions', docId)).then((s) => [docId, s.exists()] as const);
          }),
        );
        snaps.forEach(([docId, exists]) => {
          existsMap.set(docId, exists);
          if (exists) knownDecisionDocIdsRef.current.add(docId);
        });
      }

      const CHUNK_SIZE = 450;
      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk = entries.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        const pendingNewDocIds: string[] = [];

        chunk.forEach((e) => {
          const docId = sanitizeDocId(`${uid}_${e.decisionType}_${e.targetId}`);
          const ref = doc(db, 'academic_decisions', docId);
          const boundedStatus = clampStr(e.statusValue, 80) || 'updated';
          const boundedNote = e.note ? clampStr(e.note, 240) : undefined;
          const alreadyExists =
            knownDecisionDocIdsRef.current.has(docId) || Boolean(existsMap.get(docId));
          if (!alreadyExists) {
            batch.set(ref, {
              ownerId: uid,
              decisionType: e.decisionType,
              targetId: clampStr(e.targetId, 64),
              statusValue: boundedStatus,
              ...(boundedNote ? { note: boundedNote } : {}),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            pendingNewDocIds.push(docId);
          } else {
            batch.update(ref, {
              statusValue: boundedStatus,
              ...(boundedNote ? { note: boundedNote } : {}),
              updatedAt: serverTimestamp(),
            });
          }
        });

        await batch.commit();
        pendingNewDocIds.forEach((id) => knownDecisionDocIdsRef.current.add(id));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'academic_decisions');
    }
  };

  const persistGradeRowDoc = async (
    uid: string,
    row: StudentGradeRow,
    submitted: boolean,
  ) => {
    const docId = sanitizeDocId(`${uid}_${row.studentId}`);
    const ref = doc(db, 'student_grades', docId);
    try {
      const alreadyExists = knownGradeDocIdsRef.current.has(docId)
        ? true
        : (await getDoc(ref)).exists();
      if (!alreadyExists) {
        await setDoc(ref, {
          ownerId: uid,
          sectionId: 'SE-612::G1',
          groupCode: 'G1',
          courseCode: 'SE-612',
          studentId: clampStr(row.studentId, 32),
          studentName: clampStr(row.studentName, 120),
          coursework: row.coursework,
          finalExam: row.finalExam,
          submittedToDept: submitted,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownGradeDocIdsRef.current.add(docId);
      } else {
        knownGradeDocIdsRef.current.add(docId);
        await updateDoc(ref, {
          coursework: row.coursework,
          finalExam: row.finalExam,
          submittedToDept: submitted,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const persistCoTaughtGradeRowDoc = async (
    uid: string,
    section: ApprovedScheduleEntry,
    studentId: string,
    studentName: string,
    scores: number[],
    weightedTotal: number,
    submitted: boolean,
  ) => {
    const sectionId = clampStr(
      section.id || buildScheduleEntryId(section.code, section.groupCode),
      48,
    );
    const docId = sanitizeDocId(`${uid}_${sectionId}_${studentId}`);
    const ref = doc(db, 'student_grades', docId);
    const clampedWeighted = Math.max(0, Math.min(100, Math.round(weightedTotal)));
    const courseworkPart = Math.min(40, Math.round(clampedWeighted * 0.4));
    const finalExamPart = Math.max(0, Math.min(60, clampedWeighted - courseworkPart));
    const safeScoresJson = clampStr(
      JSON.stringify(scores.map((s) => Math.max(0, Math.min(100, Math.round(s))))),
      4000,
    );
    try {
      const alreadyExists = knownGradeDocIdsRef.current.has(docId)
        ? true
        : (await getDoc(ref)).exists();
      if (!alreadyExists) {
        await setDoc(ref, {
          ownerId: uid,
          sectionId,
          ...(section.groupCode ? { groupCode: clampStr(section.groupCode, 16) } : {}),
          courseCode: clampStr(section.code, 24),
          studentId: clampStr(studentId, 32),
          studentName: clampStr(studentName, 120),
          coursework: courseworkPart,
          finalExam: finalExamPart,
          coTaughtJson: safeScoresJson,
          submittedToDept: submitted,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownGradeDocIdsRef.current.add(docId);
      } else {
        knownGradeDocIdsRef.current.add(docId);
        await updateDoc(ref, {
          coursework: courseworkPart,
          finalExam: finalExamPart,
          coTaughtJson: safeScoresJson,
          submittedToDept: submitted,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const getStudentSectionAttendanceEligibility = (
    sectionId: string,
    studentId: string,
  ): StudentAttendanceEligibility =>
    evaluateStudentAttendanceEligibility({
      sectionId,
      studentId,
      sessions: attendanceSessions,
    });

  const getStudentCoTaughtScores = (
    sectionId: string,
    studentId: string,
    instructorCount: number,
    rowIdx: number,
  ): number[] => {
    const existing = coTaughtScores[sectionId]?.[studentId];
    if (existing && existing.length === instructorCount) {
      return existing;
    }
    const baseDefaults = [86, 82, 74];
    const seed = baseDefaults[rowIdx % baseDefaults.length];
    return Array.from({ length: instructorCount }, (_, idx) =>
      Math.min(98, seed + (idx % 2 === 0 ? 2 : -2)),
    );
  };

  const updateCoTaughtGradeScore = (
    section: ApprovedScheduleEntry,
    studentId: string,
    studentName: string,
    instructorIdx: number,
    instructorCount: number,
    rowIdx: number,
    nextVal: number,
  ) => {
    if (!checkPermission([PortalRole.Professor], 'grades_entry_submit', 'تعديل التقييم المشترك للمقرر')) {
      return;
    }
    const sectionId = section.id || buildScheduleEntryId(section.code, section.groupCode);
    if (submittedCoTaughtKeys[sectionId]) {
      showToast('تم رفع كشف التقييم المشترك للقسم العلمي مسبقاً ولا يمكن تعديله.');
      return;
    }
    const clamped = Number.isFinite(nextVal) ? Math.min(100, Math.max(0, nextVal)) : 0;
    const current = getStudentCoTaughtScores(sectionId, studentId, instructorCount, rowIdx);
    const updated = current.map((val, idx) => (idx === instructorIdx ? clamped : val));
    const instructors = getEffectiveInstructors(section);
    const weightedTotal = calculateWeightedEvaluationScore(updated, instructors);

    setCoTaughtScores((prev) => ({
      ...prev,
      [sectionId]: {
        ...(prev[sectionId] || {}),
        [studentId]: updated,
      },
    }));

    if (canPersistToCloud && firebaseUser) {
      void persistCoTaughtGradeRowDoc(
        firebaseUser.uid,
        section,
        studentId,
        studentName,
        updated,
        weightedTotal,
        false,
      );
    }
  };

  const submitCoTaughtGradeSheet = (
    section: ApprovedScheduleEntry,
    roster: Array<{ studentId: string; studentName: string }>,
  ) => {
    if (!checkPermission([PortalRole.Professor], 'grades_entry_submit', 'رفع كشف التقييم المشترك للقسم')) {
      return;
    }
    const sectionId = section.id || buildScheduleEntryId(section.code, section.groupCode);
    if (!sectionId || submittedCoTaughtKeys[sectionId]) return;

    const instructors = getEffectiveInstructors(section);
    const passedCount = roster.filter((student, rowIdx) => {
      const scores = getStudentCoTaughtScores(sectionId, student.studentId, instructors.length, rowIdx);
      const weighted = calculateWeightedEvaluationScore(scores, instructors);
      return weighted >= 70;
    }).length;
    const passRate =
      roster.length > 0 ? `${((passedCount / roster.length) * 100).toFixed(1)}%` : '0%';
    const groupText = section.groupCode ? ` — مجموعة ${section.groupCode}` : '';

    setSubmittedCoTaughtKeys((prev) => ({ ...prev, [sectionId]: true }));
    setDeptGradeSheets((prev) => {
      const exists = prev.some((s) => s.code === sectionId);
      const nextSheet: DepartmentGradeSheet = {
        code: sectionId,
        title: `${section.code}${section.groupCode ? ` (${section.groupCode})` : ''}: ${section.name}`,
        instructor: formatInstructorsSummary(section),
        studentCount: roster.length,
        passRate,
        submittedByProfessor: true,
        approved: false,
        examsOfficeApproved: false,
      };
      if (exists) {
        return prev.map((s) => (s.code === sectionId ? { ...s, ...nextSheet } : s));
      }
      return [nextSheet, ...prev];
    });

    if (canPersistToCloud && firebaseUser) {
      const uid = firebaseUser.uid;
      void (async () => {
        for (let idx = 0; idx < roster.length; idx += 1) {
          const student = roster[idx];
          const scores = getStudentCoTaughtScores(
            sectionId,
            student.studentId,
            instructors.length,
            idx,
          );
          const weighted = calculateWeightedEvaluationScore(scores, instructors);
          await persistCoTaughtGradeRowDoc(
            uid,
            section,
            student.studentId,
            student.studentName,
            scores,
            weighted,
            true,
          );
        }
        await persistAcademicDecision(uid, 'prof_sheet', sectionId, 'submitted', passRate);
      })();
    }

    recordAuditAction(
      resolveActorLabel('أستاذ المقرر'),
      'اعتماد',
      `رفع كشف التقييم المشترك لمقرر ${section.code}${groupText} (${instructors
        .map((inst) => `${inst.instructorName} ${inst.evaluationWeight}%`)
        .join(' + ')})`,
    );
    recordAcademicActivity({
      category: 'grades_exams',
      settingKey: `co_taught_submit_${sectionId}`,
      settingLabel: 'رفع كشف التقييم المشترك للقسم',
      targetLabel: `${section.code}${groupText} — ${section.name}`,
      previousValue: 'مسودة تقييم مشترك',
      newValue: `مرفوع للقسم (نسبة النجاح ${passRate})`,
      summary: `احتساب النتيجة الموزونة ورفع كشف التقييم المشترك ${section.code}${groupText} إلى القسم العلمي`,
      sourceScreen: 'بوابة أستاذ المقرر',
    });
    showToast(`تم احتساب النتيجة الموزونة وحفظ ورفع كشف ${section.code}${groupText} للقسم العلمي.`);
  };

  const handleProfessorApproval = (studentId: string, action: 'approved' | 'returned') => {
    if (!checkPermission([PortalRole.Professor], 'advisor_review', 'الموافقة المبدئية على التسجيل')) {
      return;
    }
    setProfessorApprovals((prev) =>
      prev.map((row) => (row.studentId === studentId ? { ...row, status: action } : row)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'approval', studentId, action);
    }
    recordAuditAction(
      'د. خالد المنصوري (FAC-1084)',
      'اعتماد',
      `${action === 'approved' ? 'اعتماد' : 'إرجاع'} طلب تسجيل الطالب ${studentId}`,
    );
    showToast(
      action === 'approved'
        ? 'تم اعتماد التسجيل وإرساله إلى القسم العلمي'
        : 'تم إرجاع طلب التسجيل للطالب للمراجعة',
    );
  };

  const updateGradeRow = (studentId: string, field: 'coursework' | 'finalExam', value: number) => {
    if (!checkPermission([PortalRole.Professor], 'grades_entry_submit', 'تعديل درجات المقرر')) {
      return;
    }
    if (gradesSubmittedToDept) {
      showToast('تم رفع كشف الدرجات للقسم العلمي مسبقاً ولا يمكن تعديله بعد الاعتماد المبدئي.');
      return;
    }
    const maxVal = field === 'coursework' ? 40 : 60;
    const attendanceEligibility = getStudentSectionAttendanceEligibility('SE-612::G1', studentId);
    if (field === 'finalExam' && !attendanceEligibility.examEligible && value > 0) {
      showToast(
        `اللائحة 501: الطالب (${studentId}) ${attendanceEligibility.labelAr} — لا يمكن رصد درجة امتحان نهائي إلا بعد معالجة الحرمان أو توثيق العذر.`,
      );
      return;
    }
    const clamped = Math.max(0, Math.min(maxVal, Number.isNaN(value) ? 0 : value));
    const existingRow = gradeRows.find((r) => r.studentId === studentId);
    const prevValue = existingRow ? existingRow[field] : clamped;
    const nextRows = gradeRows.map((row) =>
      row.studentId === studentId ? { ...row, [field]: clamped } : row,
    );
    setGradeRows(nextRows);
    const updatedRow = nextRows.find((r) => r.studentId === studentId);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && updatedRow) {
      void persistGradeRowDoc(firebaseUser.uid, updatedRow, gradesSubmittedToDept);
    }

    if (existingRow) {
      const editKey = `${studentId}:${field}`;
      if (!gradeEditBaselineRef.current.has(editKey)) {
        gradeEditBaselineRef.current.set(editKey, prevValue);
      }
      const existingTimer = gradeEditTimerRef.current.get(editKey);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const latestTotal = updatedRow ? updatedRow.coursework + updatedRow.finalExam : clamped;
      const timerId = window.setTimeout(() => {
        gradeEditTimerRef.current.delete(editKey);
        const baselineVal = gradeEditBaselineRef.current.get(editKey);
        gradeEditBaselineRef.current.delete(editKey);
        if (baselineVal === undefined || baselineVal === clamped) return;
        const fieldLabel = field === 'coursework' ? 'درجة أعمال الفصل (من 40)' : 'درجة الامتحان النهائي (من 60)';
        recordAcademicActivity({
          category: 'grades_exams',
          settingKey: `grade_${field}`,
          settingLabel: fieldLabel,
          targetLabel: `${existingRow.studentName} (${studentId}) — SE-612`,
          previousValue: `${baselineVal} / ${maxVal}`,
          newValue: `${clamped} / ${maxVal} (المجموع ${latestTotal}/100)`,
          summary: `تعديل ${fieldLabel} للطالب ${existingRow.studentName} في مقرر SE-612 من ${baselineVal} إلى ${clamped}`,
          sourceScreen: 'بوابة أستاذ المقرر',
        });
      }, 900);
      gradeEditTimerRef.current.set(editKey, timerId);
    }
  };

  const submitGradesToDepartment = () => {
    if (!checkPermission([PortalRole.Professor], 'grades_entry_submit', 'رفع كشف الدرجات للقسم')) {
      return;
    }
    const passedCount = gradeRows.filter((r) => {
      const att = getStudentSectionAttendanceEligibility('SE-612::G1', r.studentId);
      return att.examEligible && r.coursework + r.finalExam >= 70;
    }).length;
    const computedPassRate =
      gradeRows.length > 0 ? `${((passedCount / gradeRows.length) * 100).toFixed(1)}%` : '0%';
    setGradesSubmittedToDept(true);
    setDeptGradeSheets((prev) =>
      prev.map((sheet) =>
        sheet.code === 'SE-612'
          ? {
              ...sheet,
              submittedByProfessor: true,
              studentCount: gradeRows.length,
              passRate: computedPassRate,
            }
          : sheet,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const uid = firebaseUser.uid;
      void (async () => {
        try {
          const uncachedGrades = gradeRows.filter(
            (row) => !knownGradeDocIdsRef.current.has(sanitizeDocId(`${uid}_${row.studentId}`)),
          );
          const existingMap = new Map<string, boolean>();
          if (uncachedGrades.length > 0) {
            const snaps = await Promise.all(
              uncachedGrades.map((row) => {
                const docId = sanitizeDocId(`${uid}_${row.studentId}`);
                return getDoc(doc(db, 'student_grades', docId)).then((s) => [docId, s.exists()] as const);
              }),
            );
            snaps.forEach(([docId, exists]) => {
              existingMap.set(docId, exists);
              if (exists) knownGradeDocIdsRef.current.add(docId);
            });
          }

          const batch = writeBatch(db);
          gradeRows.forEach((row) => {
            const docId = sanitizeDocId(`${uid}_${row.studentId}`);
            const ref = doc(db, 'student_grades', docId);
            const exists = knownGradeDocIdsRef.current.has(docId) || Boolean(existingMap.get(docId));
            if (!exists) {
              batch.set(ref, {
                ownerId: uid,
                sectionId: 'SE-612::G1',
                groupCode: 'G1',
                courseCode: 'SE-612',
                studentId: clampStr(row.studentId, 32),
                studentName: clampStr(row.studentName, 120),
                coursework: row.coursework,
                finalExam: row.finalExam,
                submittedToDept: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              knownGradeDocIdsRef.current.add(docId);
            } else {
              batch.update(ref, {
                coursework: row.coursework,
                finalExam: row.finalExam,
                submittedToDept: true,
                updatedAt: serverTimestamp(),
              });
            }
          });
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'student_grades');
        }
        await persistAcademicDecision(
          uid,
          'prof_sheet',
          'SE-612',
          'submitted',
          computedPassRate,
        );
      })();
    }
    recordAuditAction(
      'د. خالد المنصوري (FAC-1084)',
      'اعتماد',
      'رفع واعتماد كشف درجات مقرر SE-612 من الأستاذ وإحالته إلى القسم العلمي',
    );
    recordAcademicActivity({
      category: 'grades_exams',
      settingKey: 'prof_sheet_submit',
      settingLabel: 'رفع واعتماد كشف الدرجات للقسم',
      targetLabel: 'SE-612 — هندسة المتطلبات المتقدمة',
      previousValue: 'مسودة قيد الرصد',
      newValue: `مرفوع للقسم (نسبة النجاح ${computedPassRate})`,
      summary: `رفع كشف درجات مقرر SE-612 إلى القسم العلمي بنسبة نجاح ${computedPassRate}`,
      actorOverride: 'د. خالد المنصوري (FAC-1084)',
      sourceScreen: 'بوابة أستاذ المقرر',
    });
    showToast('تم رفع كشف الدرجات لمقرر SE-612 وإرساله لاعتماد القسم العلمي');
  };

  const getCourseGroupStudents = (section: ApprovedScheduleEntry): CourseGroupRosterStudent[] =>
    resolveCourseGroupRoster({
      section,
      offeredCourses,
      registrationConfirmed,
      studentEnrollmentQueue,
      baselineRosterBySection: COURSE_GROUP_BASELINE_ROSTERS,
    });

  const saveCourseGroupAttendanceSession = ({
    sectionId,
    courseCode,
    groupCode,
    courseName,
    instructorName,
    sessionDate,
    topic,
    presentStudentIds,
    excusedStudentIds,
    rosterStudentIds,
    studentNotes,
  }: {
    sectionId: string;
    courseCode: string;
    groupCode?: string;
    courseName: string;
    instructorName?: string;
    sessionDate: string;
    topic: string;
    presentStudentIds: string[];
    excusedStudentIds: string[];
    rosterStudentIds: string[];
    studentNotes: Record<string, string>;
  }): AttendanceSessionRecord | null => {
    const attendanceGate =
      resolveEffectiveRole() === PortalRole.Department
        ? 'dept_enrollment_seal'
        : 'grades_entry_submit';
    if (
      !checkPermission(
        [PortalRole.Professor, PortalRole.Department],
        attendanceGate,
        'تسجيل واعتماد حضور الطلبة للمجموعات الدراسية',
      )
    ) {
      return null;
    }

    const cleanCode = clampStr(courseCode.trim().toUpperCase(), 24) || 'COURSE';
    const cleanGroup = groupCode ? clampStr(groupCode.trim().toUpperCase(), 16) : undefined;
    const cleanSectionId = clampStr(sectionId.trim(), 48) || buildScheduleEntryId(cleanCode, cleanGroup);
    const cleanCourseName = clampStr(courseName.trim(), 160) || cleanCode;
    const cleanDate = clampStr(sessionDate.trim(), 32) || formatDateOnly();
    const cleanTopic = clampStr(topic.trim(), 200) || `محاضرة ${cleanDate}`;
    const cleanRecordedBy = clampStr(resolveActorLabel('أستاذ المقرر'), 120);

    const uniqueRoster = Array.from(
      new Set(rosterStudentIds.map((id) => clampStr(id.trim(), 32)).filter(Boolean)),
    ).slice(0, 500);
    const rosterSet = new Set(uniqueRoster);
    const uniquePresent = Array.from(
      new Set(presentStudentIds.map((id) => clampStr(id.trim(), 32)).filter((id) => rosterSet.has(id))),
    );
    const presentSet = new Set(uniquePresent);
    const uniqueExcused = Array.from(
      new Set(
        excusedStudentIds
          .map((id) => clampStr(id.trim(), 32))
          .filter((id) => rosterSet.has(id) && !presentSet.has(id)),
      ),
    );
    const safeNotes: Record<string, string> = {};
    Object.entries(studentNotes || {}).forEach(([sid, note]) => {
      const cleanSid = clampStr(sid.trim(), 32);
      const cleanNote = clampStr((note || '').trim(), 120);
      if (cleanSid && cleanNote && rosterSet.has(cleanSid)) {
        safeNotes[cleanSid] = cleanNote;
      }
    });

    const totalStudents = uniqueRoster.length;
    const presentCount = uniquePresent.length;
    const excusedCount = uniqueExcused.length;
    const absentCount = Math.max(0, totalStudents - presentCount - excusedCount);

    const sessionKey = clampStr(
      `${cleanCode}${cleanGroup ? `__${cleanGroup}` : ''}__${cleanDate}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      64,
    );
    const record: AttendanceSessionRecord = {
      id: sessionKey,
      sessionKey,
      sectionId: cleanSectionId,
      courseCode: cleanCode,
      groupCode: cleanGroup,
      courseName: cleanCourseName,
      sessionDate: cleanDate,
      topic: cleanTopic,
      recordedBy: cleanRecordedBy,
      presentStudentIds: uniquePresent,
      excusedStudentIds: uniqueExcused,
      rosterStudentIds: uniqueRoster,
      studentNotes: safeNotes,
      totalStudents,
      presentCount,
      updatedAt: formatDateTimeStamp(),
    };

    setAttendanceSessions((prev) => {
      const exists = prev.some((s) => s.sessionKey === sessionKey);
      if (exists) {
        return prev.map((s) => (s.sessionKey === sessionKey ? record : s));
      }
      return [record, ...prev];
    });

    if (canPersistToCloud && firebaseUser) {
      const uid = firebaseUser.uid;
      const docId = sanitizeDocId(`${uid}_${sessionKey}`);
      const ref = doc(db, 'attendance_sessions', docId);
      const entriesJson = JSON.stringify({
        presentStudentIds: uniquePresent,
        excusedStudentIds: uniqueExcused,
        rosterStudentIds: uniqueRoster,
        studentNotes: safeNotes,
      });
      if (entriesJson.length <= 16000) {
        void (async () => {
          try {
            const existsRemote =
              knownAttendanceDocIdsRef.current.has(docId) || (await getDoc(ref)).exists();
            if (!existsRemote) {
              const createPayload: Record<string, unknown> = {
                ownerId: uid,
                sessionCode: sessionKey,
                sectionId: cleanSectionId,
                courseCode: cleanCode,
                courseName: cleanCourseName,
                sessionDate: cleanDate,
                topic: cleanTopic,
                recordedBy: cleanRecordedBy,
                totalStudents,
                presentCount,
                absentCount,
                excusedCount,
                entriesJson,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (cleanGroup) createPayload.groupCode = cleanGroup;
              if (instructorName?.trim()) {
                createPayload.instructorName = clampStr(instructorName.trim(), 120);
              }
              await setDoc(ref, createPayload);
              knownAttendanceDocIdsRef.current.add(docId);
            } else {
              const updatePayload: Record<string, unknown> = {
                sessionDate: cleanDate,
                topic: cleanTopic,
                recordedBy: cleanRecordedBy,
                totalStudents,
                presentCount,
                absentCount,
                excusedCount,
                entriesJson,
                updatedAt: serverTimestamp(),
              };
              if (instructorName?.trim()) {
                updatePayload.instructorName = clampStr(instructorName.trim(), 120);
              }
              await updateDoc(ref, updatePayload);
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, ref.path);
          }
        })();
      }
    }

    const groupSuffix = cleanGroup ? ` (${cleanGroup})` : '';
    recordAuditAction(
      cleanRecordedBy,
      'تعديل',
      `رصد حضور مقرر ${cleanCode}${groupSuffix} بتاريخ ${cleanDate}: حضور ${presentCount}، غياب ${absentCount}، بعذر ${excusedCount} من أصل ${totalStudents}`,
    );
    showToast(
      `تم اعتماد كشف حضور ${cleanCode}${groupSuffix} (${presentCount}/${totalStudents} حاضر) بتاريخ ${cleanDate}.`,
    );
    return record;
  };

  const recommendStudentForDefense = (studentId: string) => {
    if (!checkPermission([PortalRole.Supervisor], 'defense_recommend_seal', 'إجازة الرسالة للمناقشة')) {
      return;
    }
    setSupervisedStudents((prev) =>
      prev.map((s) =>
        s.id === studentId ? { ...s, recommendedForDefense: true, status: 'تمت الإجازة' } : s,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'defense', studentId, 'recommended');
    }
    recordAuditAction(
      'أ.د. سالمة فرج العجيلي (SUP-1084)',
      'اعتماد',
      `إجازة الرسالة العلمية والتوصية بتشكيل لجنة مناقشة للطالب ${studentId}`,
    );
    showToast('تمت إجازة الرسالة وإحالة تشكيل لجنة المناقشة إلى القسم العلمي');
  };

  const addSupervisionReport = (title: string, progress: number, notes: string) => {
    if (!checkPermission([PortalRole.Supervisor], 'defense_recommend_seal', 'اعتماد تقرير الإشراف الدوري')) {
      return;
    }
    const clampedProgress = Math.max(0, Math.min(100, progress));
    const newReport: SupervisionReport = {
      id: `REP-${supervisionReports.length + 1}`,
      title: clampStr(title, 200) || 'تقرير متابعة دوري',
      date: formatDateOnly(),
      progress: clampedProgress,
      status: 'معتمد',
      notes: clampStr(notes, 500),
    };
    setSupervisionReports((prev) => [...prev, newReport]);
    setThesisProgress(clampedProgress);
    setSupervisedStudents((prev) =>
      prev.map((s) =>
        s.id === 'LA-2025-1042' && !s.recommendedForDefense
          ? {
              ...s,
              progress: clampedProgress,
              status: clampedProgress >= 90 ? 'جاهز للمناقشة' : 'تقرير دوري معتمد',
              statusVariant: clampedProgress >= 90 ? 'success' : 'warning',
            }
          : s,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(
        db,
        'supervision_reports',
        sanitizeDocId(`${firebaseUser.uid}_${newReport.id}`),
      );
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        reportCode: newReport.id,
        title: newReport.title,
        reportDate: newReport.date,
        progress: newReport.progress,
        status: newReport.status,
        ...(newReport.notes ? { notes: newReport.notes } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
      void persistThesisDoc(firebaseUser.uid, thesisTitle, clampedProgress, libraryDeposited);
    }
    recordAuditAction(
      'أ.د. سالمة فرج العجيلي (SUP-1084)',
      'اعتماد',
      `اعتماد تقرير متابعة دوري للرسالة بنسبة إنجاز ${clampedProgress}%`,
    );
    showToast('تم اعتماد التقرير الدوري وإحالته إلى مجلس القسم العلمي');
  };

  const approveCommitteeProposal = (id: string) => {
    if (
      !checkPermission(
        [PortalRole.Department, PortalRole.School, PortalRole.Leadership],
        'defense_recommend_seal',
        'اعتماد لجان المناقشة',
      )
    ) {
      return;
    }
    const proposal = committeeProposals.find((item) => item.id === id);
    const activeDisplayName = (userProfile?.displayName || '').trim();
    if (
      proposal &&
      activeDisplayName.length >= 4 &&
      proposal.committeeDetails.includes(activeDisplayName)
    ) {
      showToast(
        'قيد تعارض المصالح (SoD): لا يمكن اعتماد لجنة مناقشة تضم اسم العضو الموقّع نفسه.',
      );
      return;
    }
    setCommitteeProposals((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, approved: true, statusLabel: 'معتمد رسمياً' } : item,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'committee', id, 'approved');
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      `إصدار قرار مجلس القسم العلمي للطلب ${id}`,
    );
    showToast('تم إصدار القرار الأكاديمي واعتماده رسمياً');
  };

  const approveDeptGradeSheet = (code: string) => {
    if (!checkPermission([PortalRole.Department], 'grades_dept_approve', 'اعتماد كشف الدرجات بالقسم')) {
      return;
    }
    const target = deptGradeSheets.find((sheet) => sheet.code === code);
    if (!target) return;
    const activeDisplayName = (userProfile?.displayName || '').trim();
    if (
      activeDisplayName.length >= 4 &&
      target.instructor.trim() === activeDisplayName
    ) {
      showToast(
        `قيد تعارض المصالح (Maker-Checker): لا يجوز لأستاذ المقرر (${activeDisplayName}) اعتماد كشف درجاته بصفته رئيساً للقسم.`,
      );
      return;
    }
    if (!target.submittedByProfessor) {
      showToast(`لا يمكن اعتماد كشف درجات ${code} قبل رفعه من أستاذ المقرر.`);
      return;
    }
    if (target.approved) return;

    setDeptGradeSheets((prev) =>
      prev.map((sheet) => (sheet.code === code ? { ...sheet, approved: true } : sheet)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'dept_sheet', code, 'approved');
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      `اعتماد القسم العلمي على كشف درجات ${code} وإحالته لقسم الدراسة والامتحانات`,
    );
    recordAcademicActivity({
      category: 'grades_exams',
      settingKey: 'dept_sheet_approve',
      settingLabel: 'مصادقة القسم العلمي على كشف الدرجات',
      targetLabel: `${code} — ${target.title}`,
      previousValue: 'مرفوع من الأستاذ',
      newValue: 'معتمد من القسم العلمي',
      summary: `مصادقة رئيس القسم العلمي على كشف درجات ${code} وإحالته لقسم الدراسة والامتحانات`,
      actorOverride: 'د. علي الترهوني (DEPT-SE-01)',
      sourceScreen: 'بوابة القسم العلمي',
    });
    showToast(`تم اعتماد كشف درجات ${code} من القسم العلمي وإحالته لقسم الدراسة والامتحانات`);
  };

  const approveExamsOfficeGradeSheet = (code: string) => {
    if (
      !checkPermission(
        [PortalRole.StudyExams],
        'grades_exams_seal',
        'الاعتماد النهائي وقفل المحاضر',
      )
    ) {
      return;
    }
    const target = deptGradeSheets.find((sheet) => sheet.code === code);
    if (!target) return;
    if (!target.submittedByProfessor) {
      showToast(`لا يمكن اعتماد كشف درجات ${code} قبل رفعه من أستاذ المقرر.`);
      return;
    }
    if (!target.approved) {
      showToast(
        `لا يمكن لقسم الدراسة والامتحانات اعتماد كشف درجات ${code} قبل مصادقة القسم العلمي.`,
      );
      return;
    }
    if (target.examsOfficeApproved) return;

    setDeptGradeSheets((prev) =>
      prev.map((sheet) => (sheet.code === code ? { ...sheet, examsOfficeApproved: true } : sheet)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'exams_sheet', code, 'approved');
    }
    recordAuditAction(
      'أ. سالمة فرج الورفلي (EXM-OFF-01)',
      'اعتماد',
      `اعتماد وقفل محضر درجات ${code} نهائياً من قسم الدراسة والامتحانات`,
    );
    recordAcademicActivity({
      category: 'grades_exams',
      settingKey: 'exams_sheet_seal',
      settingLabel: 'القفل النهائي لمحضر الدرجات',
      targetLabel: `${code} — ${target.title}`,
      previousValue: 'معتمد من القسم (غير مقفل)',
      newValue: `مقفل نهائياً (نسبة النجاح ${target.passRate})`,
      summary: `الاعتماد النهائي وقفل محضر درجات ${code} في السجل الأكاديمي`,
      actorOverride: 'أ. سالمة فرج الورفلي (EXM-OFF-01)',
      sourceScreen: 'مكتب الدراسة والامتحانات',
    });
    showToast(`تم الاعتماد النهائي وقفل محضر درجات ${code} من قسم الدراسة والامتحانات`);
  };

  const batchSealReadyGradeSheets = (): number => {
    if (
      !checkPermission(
        [PortalRole.StudyExams],
        'grades_exams_seal',
        'الاعتماد والقفل الجماعي لمحاضر الدرجات',
      )
    ) {
      return 0;
    }
    const readySheets = deptGradeSheets.filter(
      (sheet) => sheet.submittedByProfessor && sheet.approved && !sheet.examsOfficeApproved,
    );
    if (readySheets.length === 0) {
      showToast('لا توجد محاضر درجات معتمدة من الأقسام وجاهزة للقفل النهائي حالياً.');
      return 0;
    }

    const readyCodes = new Set(readySheets.map((s) => s.code));
    setDeptGradeSheets((prev) =>
      prev.map((sheet) =>
        readyCodes.has(sheet.code) ? { ...sheet, examsOfficeApproved: true } : sheet,
      ),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecisionBatch(
        firebaseUser.uid,
        readySheets.map((sheet) => ({
          decisionType: 'exams_sheet' as AcademicDecisionType,
          targetId: sheet.code,
          statusValue: 'approved',
        })),
      );
    }

    const codesList = readySheets.map((s) => s.code).join('، ');
    recordAuditAction(
      'أ. سالمة فرج الورفلي (EXM-OFF-01)',
      'اعتماد',
      `اعتماد وقفل ${readySheets.length} محاضر درجات نهائياً دفعة واحدة: ${codesList}`,
    );
    recordAcademicActivity({
      category: 'grades_exams',
      settingKey: 'exams_batch_seal',
      settingLabel: 'القفل الجماعي لمحاضر الدرجات',
      targetLabel: codesList,
      previousValue: `${readySheets.length} محاضر معتمدة من القسم`,
      newValue: `${readySheets.length} محاضر مقفلة نهائياً`,
      summary: `اعتماد وقفل ${readySheets.length} محاضر درجات دفعة واحدة (${codesList})`,
      actorOverride: 'أ. سالمة فرج الورفلي (EXM-OFF-01)',
      sourceScreen: 'مكتب الدراسة والامتحانات',
    });
    showToast(
      `تم الاعتماد النهائي وقفل ${readySheets.length} محاضر جاهزة (${codesList}) وتحديث مؤشرات دورة حياة الطلبة تلقائياً.`,
    );
    return readySheets.length;
  };

  const assignProgramCoordinator = (
    programKey: 'msc' | 'phd' | 'diploma',
    coordinatorName: string,
  ) => {
    if (!checkPermission([PortalRole.Department], 'curriculum_approve', 'تكليف منسق البرنامج')) {
      return;
    }
    const cleanName = clampStr(coordinatorName, 120);
    if (!cleanName) return;
    setCoordinatorAssignments((prev) =>
      prev.map((item) =>
        item.programKey === programKey ? { ...item, coordinatorName: cleanName } : item,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'coordinator_assign', programKey, cleanName);
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'تعديل',
      `تكليف ${cleanName} منسقاً للبرنامج العلمي (${programKey})`,
    );
    showToast(`تم تحديث تكليف منسق البرنامج (${cleanName}) وحفظه في القسم.`);
  };

  const recommendSyllabusToDept = (code: string) => {
    if (!checkPermission([PortalRole.Coordinator], 'curriculum_propose', 'رفع توصية توصيف المقرر')) {
      return;
    }
    setCoordinatorSyllabi((prev) =>
      prev.map((item) =>
        item.code === code && item.status === 'pending'
          ? { ...item, status: 'recommended' }
          : item,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'syllabus', code, 'recommended');
    }
    recordAuditAction(
      'منسق البرنامج العلمي (COORD-MSC-01)',
      'اعتماد',
      `رفع توصية اعتماد توصيف المقرر ${code} إلى رئيس القسم العلمي`,
    );
    showToast(`تم رفع توصية توصيف المقرر ${code} إلى رئيس القسم العلمي للاعتماد.`);
  };

  const approveSyllabusByDept = (code: string) => {
    if (!checkPermission([PortalRole.Department], 'curriculum_approve', 'اعتماد توصيف المقرر')) {
      return;
    }
    setCoordinatorSyllabi((prev) =>
      prev.map((item) => (item.code === code ? { ...item, status: 'approved' } : item)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'syllabus', code, 'approved');
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      `اعتماد رئيس القسم العلمي لتوصيف المقرر ${code} المحال من منسق البرنامج`,
    );
    showToast(`تم اعتماد توصيف المقرر ${code} من القسم العلمي.`);
  };

  const recommendEquivalencyToDept = (id: string) => {
    if (!checkPermission([PortalRole.Coordinator], 'curriculum_propose', 'رفع توصية المعادلة')) {
      return;
    }
    setCoordinatorEquivalencies((prev) =>
      prev.map((item) =>
        item.id === id && item.status === 'pending' ? { ...item, status: 'recommended' } : item,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'equivalency', id, 'recommended');
    }
    recordAuditAction(
      'منسق البرنامج العلمي (COORD-MSC-01)',
      'اعتماد',
      `رفع توصية معادلة المواد (${id}) إلى رئيس القسم العلمي`,
    );
    showToast(`تم رفع توصية المعادلة (${id}) إلى رئيس القسم العلمي للبتّ فيها.`);
  };

  const approveEquivalencyByDept = (id: string) => {
    if (!checkPermission([PortalRole.Department], 'curriculum_approve', 'اعتماد طلب المعادلة')) {
      return;
    }
    setCoordinatorEquivalencies((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'approved' } : item)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'equivalency', id, 'approved');
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      `اعتماد رئيس القسم العلمي لطلب المعادلة والخطة الفردية (${id})`,
    );
    showToast(`تم اعتماد طلب المعادلة (${id}) من رئيس القسم العلمي.`);
  };

  const isEnrollmentCalendarWindowOpen = semesterPhases.some(
    (phase) => (phase.id === 2 || phase.id === 3) && phase.state === 'open',
  );

  const se612Sheet = deptGradeSheets.find((s) => s.code === 'SE-612');
  const buildLiveTranscriptForStudent = (
    studentId: string,
    baseTranscript: TranscriptRecord[],
  ): TranscriptRecord[] => {
    if (!se612Sheet?.examsOfficeApproved) return baseTranscript;
    const row = gradeRows.find((r) => r.studentId === studentId);
    if (!row) return baseTranscript;
    const total = row.coursework + row.finalExam;
    const letter =
      total >= 90 ? 'A' : total >= 85 ? 'A-' : total >= 80 ? 'B+' : total >= 75 ? 'B' : total >= 70 ? 'B-' : 'F';
    return [
      {
        term: 'خريف 2026',
        code: 'SE-612',
        name: 'هندسة المتطلبات المتقدمة',
        credits: 3,
        score: total,
        letter,
        status: total >= 70 ? 'ناجح ومعتمد نهائياً' : 'راسب',
      },
      ...baseTranscript,
    ];
  };

  const liveStudentTranscript: TranscriptRecord[] = buildLiveTranscriptForStudent(
    'LA-2025-1042',
    transcript,
  );

  const departmentStudentFiles: DepartmentStudentFile[] = INITIAL_DEPT_STUDENT_FILES.map((file) => {
    const supervised = supervisedStudents.find((s) => s.id === file.studentId);
    const baseRecords = file.studentId === 'LA-2025-1042' ? transcript : file.transcript;
    const studentTranscript = buildLiveTranscriptForStudent(file.studentId, baseRecords);
    const computedGpa =
      studentTranscript.length > 0 ? calculateOfficialGpa(studentTranscript).gpa : file.gpa;

    if (file.studentId === 'LA-2025-1042') {
      return {
        ...file,
        gpa: computedGpa,
        thesisTitle,
        researchProgress: thesisProgress,
        libraryDeposited,
        reportsCompleted: supervisionReports.length,
        researchStage: supervised?.recommendedForDefense
          ? 'تمت إجازة الرسالة وتشكيل لجنة المناقشة'
          : thesisProgress >= 85
            ? 'جاهز لإعداد لجنة المناقشة'
            : file.researchStage,
        transcript: studentTranscript,
      };
    }
    if (supervised) {
      return {
        ...file,
        gpa: computedGpa,
        transcript: studentTranscript,
        researchProgress: supervised.progress,
        plagiarismRate: supervised.plagiarismRate,
        researchStage: supervised.recommendedForDefense
          ? 'تمت إجازة الرسالة للمناقشة'
          : supervised.status,
      };
    }
    return {
      ...file,
      gpa: computedGpa,
      transcript: studentTranscript,
    };
  });

  const studentEnrollmentQueue: StudentCourseEnrollmentRequest[] =
    INITIAL_STUDENT_ENROLLMENT_QUEUE.map((req) => {
      const advisorApproval = professorApprovals.find((a) => a.studentId === req.studentId);
      const advisorStatus: StudentCourseEnrollmentRequest['advisorStatus'] =
        advisorApproval?.status === 'approved' ? 'معتمد من المشرف' : 'قيد المراجعة';
      const persistedStatus = deptEnrollmentDecisions[req.studentId];
      const liveGpa =
        departmentStudentFiles.find((f) => f.studentId === req.studentId)?.gpa || req.gpa;

      if (req.studentId === 'LA-2025-1042') {
        const selectedSlots = offeredCourses
          .filter((c) => c.selected)
          .map((c) => ({
            code: c.code,
            groupCode: c.groupCode,
            name: c.name,
            credits: c.credits,
            schedule: c.schedule,
            room: c.room,
            instructor: c.instructor,
            instructors: c.instructors,
          }));
        let conflict = false;
        let conflictPair = '';
        for (let i = 0; i < selectedSlots.length; i += 1) {
          for (let j = i + 1; j < selectedSlots.length; j += 1) {
            if (schedulesOverlap(selectedSlots[i].schedule, selectedSlots[j].schedule)) {
              conflict = true;
              conflictPair = `${selectedSlots[i].code} مع ${selectedSlots[j].code} (${selectedSlots[i].schedule})`;
              break;
            }
          }
          if (conflict) break;
        }
        return {
          ...req,
          gpa: liveGpa,
          advisorStatus,
          courses: selectedSlots.length > 0 ? selectedSlots : req.courses,
          hasScheduleConflict: conflict,
          conflictNote: conflict
            ? `تعارض في توقيت الجدول الفصلي بين ${conflictPair}`
            : 'الجدول الفصلي متوافق (0 تعارضات)',
          deptStatus: persistedStatus || req.deptStatus,
        };
      }

      return {
        ...req,
        gpa: liveGpa,
        advisorStatus,
        deptStatus: persistedStatus || req.deptStatus,
      };
    });

  const upsertScheduleSection = (entry: ApprovedScheduleEntry): boolean => {
    if (
      !checkPermission(
        [PortalRole.Department, PortalRole.Coordinator, PortalRole.School],
        undefined,
        'تحديث الجدول الدراسي وتوزيع الأساتذة والمجموعات',
      )
    ) {
      return false;
    }
    const cleanCode = clampStr(entry.code.trim().toUpperCase(), 24);
    const cleanGroup = entry.groupCode ? clampStr(entry.groupCode.trim().toUpperCase(), 16) : undefined;
    const effectiveInstructors: CourseInstructorAssignment[] =
      entry.instructors && entry.instructors.length > 0
        ? entry.instructors.map((inst) => ({
            ...inst,
            instructorName: clampStr(inst.instructorName.trim(), 100),
            roleLabel: inst.roleLabel ? clampStr(inst.roleLabel.trim(), 100) : undefined,
          }))
        : [{ instructorName: clampStr(entry.instructor.trim(), 100), evaluationWeight: 100 }];

    const validation = validateInstructorAssignments(effectiveInstructors);
    if (!validation.valid) {
      showToast(validation.error || 'بيانات الأساتذة أو نسب التقييم غير مكتملة.');
      return false;
    }

    const sectionId = entry.id || buildScheduleEntryId(cleanCode, cleanGroup);
    const summaryInstructor = formatInstructorsSummary({
      instructor: entry.instructor,
      instructors: effectiveInstructors,
    });
    const normalizedEntry: ApprovedScheduleEntry = {
      ...entry,
      id: sectionId,
      code: cleanCode,
      groupCode: cleanGroup,
      instructor: summaryInstructor,
      instructors: effectiveInstructors,
      isMedicalOrFieldTraining:
        Boolean(entry.isMedicalOrFieldTraining) || effectiveInstructors.length > 1,
    };

    const exists = approvedSemesterSchedule.some((s) => (s.id || s.code) === sectionId);
    setApprovedSemesterSchedule((prev) => {
      if (exists) {
        return prev.map((s) => ((s.id || s.code) === sectionId ? normalizedEntry : s));
      }
      return [...prev, normalizedEntry];
    });

    if (normalizedEntry.programKey === 'msc') {
      setOfferedCourses((prev) => {
        const matchIdx = prev.findIndex(
          (oc) =>
            (oc.id || oc.code) === sectionId ||
            (oc.code === cleanCode && (!oc.groupCode || oc.groupCode === cleanGroup)),
        );
        const mappedOffered: OfferedCourse = {
          id: sectionId,
          code: cleanCode,
          groupCode: cleanGroup,
          name: normalizedEntry.name,
          credits: normalizedEntry.credits,
          instructor: summaryInstructor,
          instructors: effectiveInstructors,
          schedule: normalizedEntry.scheduleLabel,
          room: normalizedEntry.room,
          prereqMet: true,
          prereqNote:
            effectiveInstructors.length > 1
              ? 'متاح (تقييم مشترك)'
              : cleanGroup
                ? `متاح (${cleanGroup})`
                : 'متاح للتسجيل',
          selected: matchIdx >= 0 ? prev[matchIdx].selected : false,
        };
        if (matchIdx >= 0) {
          return prev.map((oc, idx) => (idx === matchIdx ? mappedOffered : oc));
        }
        return [...prev, mappedOffered];
      });
    }

    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      exists ? 'تعديل' : 'اعتماد',
      `${exists ? 'تحديث' : 'إضافة'} شعبة في الجدول الدراسي: ${cleanCode}${cleanGroup ? ` (${cleanGroup})` : ''} — ${summaryInstructor}`,
    );
    showToast(
      `تم ${exists ? 'تحديث' : 'إضافة'} ${cleanCode}${cleanGroup ? ` · ${cleanGroup}` : ''} (${summaryInstructor}) في الجدول الدراسي.`,
    );
    return true;
  };

  const updateScheduleSectionInstructors = (
    sectionKey: string,
    groupCode: string | undefined,
    instructors: CourseInstructorAssignment[],
  ): boolean => {
    const target = approvedSemesterSchedule.find((s) => (s.id || s.code) === sectionKey);
    if (!target) return false;
    return upsertScheduleSection({
      ...target,
      groupCode: groupCode ? groupCode.trim().toUpperCase() : undefined,
      instructors,
      instructor: formatInstructorsSummary({ instructor: target.instructor, instructors }),
      isMedicalOrFieldTraining: target.isMedicalOrFieldTraining || instructors.length > 1,
    });
  };

  const dispatchCoordinatorAlert = (
    target: StudentCourseEnrollmentRequest,
    decision: 'approved' | 'returned',
    reasonNote?: string,
    options?: { skipRemotePersist?: boolean; skipAudit?: boolean },
  ): { targetKey: string; statusValue: string; note: string } => {
    const progKey: 'msc' | 'phd' | 'diploma' =
      target.programKey ||
      (target.programName.includes('دكتوراه')
        ? 'phd'
        : target.programName.includes('دبلوم')
          ? 'diploma'
          : 'msc');
    const assign = coordinatorAssignments.find((a) => a.programKey === progKey);
    const coordinatorId = assign?.coordinatorId || 'COORD-MSC-01';
    const coordinatorName = assign?.coordinatorName || 'منسق البرنامج العلمي';
    const coursesSummary = target.courses.map((c) => c.code).join('، ');
    const timeLabel = formatDateTimeStamp().slice(0, 16);
    const targetKey = `${target.studentId}__${Date.now()}`.slice(0, 64);
    const defaultNote =
      decision === 'approved'
        ? `تم اعتماد قيد الطالب في المقررات (${coursesSummary}) وفق الجدول الفصلي المعتمد.`
        : `تم رفض/إرجاع طلب القيد للمراجعة (${target.conflictNote}).`;
    const boundedNote = clampStr(reasonNote || defaultNote, 240);

    const newAlert: CoordinatorEnrollmentAlert = {
      id: `ALT-${Date.now()}-${generateSecureHex(4)}`,
      targetKey,
      studentId: target.studentId,
      studentName: target.studentName,
      programKey: progKey,
      programName: target.programName,
      coordinatorId,
      coordinatorName,
      decision,
      coursesSummary,
      note: boundedNote,
      timestamp: timeLabel,
      acknowledged: false,
    };

    setCoordinatorAlerts((prev) => [newAlert, ...prev]);

    const notifTitle =
      decision === 'approved'
        ? `إشعار منسق (${coordinatorName}): اعتماد قيد ${target.studentName}`
        : `إشعار منسق (${coordinatorName}): رفض/إرجاع قيد ${target.studentName}`;
    setNotifications((prev) => [
      {
        id: `coord-notif-${Date.now()}-${generateSecureHex(2)}`,
        title: notifTitle,
        detail: `${target.programName} — ${boundedNote}`,
        time: 'الآن',
        unread: true,
        targetScreen:
          sessionRole === PortalRole.Department
            ? ScreenId.DepartmentCourseEnrollment
            : ScreenId.ProgramCoordinatorPortal,
      },
      ...prev,
    ]);

    const statusValue = decision === 'approved' ? 'approved_sent' : 'returned_sent';
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && !options?.skipRemotePersist) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'coord_alert',
        targetKey,
        statusValue,
        boundedNote,
      );
    }

    if (!options?.skipAudit) {
      recordAuditAction(
        'د. علي الترهوني (DEPT-SE-01)',
        'اعتماد',
        `إرسال تنبيه إلى منسق البرنامج ${coordinatorName} (${coordinatorId}) بشأن ${
          decision === 'approved' ? 'اعتماد' : 'رفض/إرجاع'
        } قيد الطالب ${target.studentName} (${target.studentId})`,
      );
    }
    return { targetKey, statusValue, note: boundedNote };
  };

  const getEnrollmentEligibility = (
    req: StudentCourseEnrollmentRequest,
  ): EnrollmentGateCheckResult => {
    const totalCredits = req.courses.reduce((sum, c) => sum + c.credits, 0);
    const progKey: 'msc' | 'phd' | 'diploma' =
      req.programKey ||
      (req.programName.includes('دكتوراه')
        ? 'phd'
        : req.programName.includes('دبلوم')
          ? 'diploma'
          : 'msc');

    const allMatchedToApprovedSchedule =
      req.courses.length > 0 &&
      req.courses.every((course) => {
        return approvedSemesterSchedule.some(
          (master) =>
            master.code === course.code &&
            (!course.groupCode || !master.groupCode || master.groupCode === course.groupCode) &&
            master.scheduleLabel === course.schedule,
        );
      });

    // Gate 1: Academic Calendar Window
    const calendarGate: EnrollmentGateStatusItem = {
      key: 'calendar',
      label: 'نافذة التقويم الأكاديمي',
      passed: isEnrollmentCalendarWindowOpen,
      detail: isEnrollmentCalendarWindowOpen
        ? 'بوابة التسجيل والإضافة والحذف مفتوحة'
        : 'بوابة التسجيل مغلقة حالياً وفق التقويم الأكاديمي',
    };

    // Gate 2: Schedule Conflict & Approved Timetable Match
    let dynamicConflictDetail = '';
    for (let i = 0; i < req.courses.length; i += 1) {
      for (let j = i + 1; j < req.courses.length; j += 1) {
        if (schedulesOverlap(req.courses[i].schedule, req.courses[j].schedule)) {
          dynamicConflictDetail = `تعارض زمني بين ${req.courses[i].code} و${req.courses[j].code} (${req.courses[i].schedule})`;
          break;
        }
      }
      if (dynamicConflictDetail) break;
    }
    const hasAnyConflict = req.hasScheduleConflict || Boolean(dynamicConflictDetail);
    const conflictPassed = !hasAnyConflict && allMatchedToApprovedSchedule;
    const conflictGate: EnrollmentGateStatusItem = {
      key: 'conflict',
      label: 'خلو التعارض ومطابقة الجدول',
      passed: conflictPassed,
      detail: hasAnyConflict
        ? dynamicConflictDetail || req.conflictNote
        : allMatchedToApprovedSchedule
          ? 'متوافق مع الجدول الفصلي المعتمد (0 تعارضات)'
          : 'توجد مقررات غير مطابقة لمواعيد الجدول الفصلي المعتمد',
    };

    // Gate 3: Regulation 501 Art. 12 Credit Load (6 - 12 credits)
    const creditsPassed = totalCredits >= 6 && totalCredits <= 12;
    const creditsGate: EnrollmentGateStatusItem = {
      key: 'credits',
      label: 'النصاب الدراسي (6–12 س)',
      passed: creditsPassed,
      detail: creditsPassed
        ? `نصاب نظامي (${totalCredits} ساعات معتمدة)`
        : `خارج النصاب اللائحي (${totalCredits} ساعات؛ الحد المسموح 6–12 س)`,
    };

    // Gate 4: Prerequisites Verification
    const studentFile = departmentStudentFiles.find((f) => f.studentId === req.studentId);
    const transcriptSource =
      req.studentId === 'LA-2025-1042' ? liveStudentTranscript : studentFile?.transcript || [];
    const { latestRecords } = getLatestAttemptTranscriptRecords(transcriptSource);
    const completedCodes = new Set(
      latestRecords.filter((t) => t.score >= 70).map((t) => t.code),
    );
    const coRegisteredCodes = new Set(req.courses.map((c) => c.code));
    const unmetPrereqDetails: string[] = [];

    req.courses.forEach((course) => {
      if (req.studentId === 'LA-2025-1042') {
        const offeredMatch = offeredCourses.find((oc) => oc.code === course.code);
        if (offeredMatch && !offeredMatch.prereqMet) {
          unmetPrereqDetails.push(`${course.code} (${offeredMatch.prereqNote})`);
          return;
        }
      }
      const catalogCourse = (programCourses[progKey] || []).find((pc) => pc.code === course.code);
      if (
        catalogCourse &&
        catalogCourse.prereq &&
        catalogCourse.prereq !== '—' &&
        !completedCodes.has(catalogCourse.prereq) &&
        !coRegisteredCodes.has(catalogCourse.prereq)
      ) {
        unmetPrereqDetails.push(`${course.code} يتطلب ${catalogCourse.prereq}`);
      }
    });

    const prereqPassed = unmetPrereqDetails.length === 0;
    const prereqGate: EnrollmentGateStatusItem = {
      key: 'prereq',
      label: 'المتطلبات المسبقة',
      passed: prereqPassed,
      detail: prereqPassed
        ? 'كافة المتطلبات المسبقة للمقررات مستوفاة'
        : `متطلب مسبق غير مستوفٍ: ${unmetPrereqDetails.join('، ')}`,
    };

    // Gate 5: Financial Clearance / Deferment Check
    const finAcc = financeAccounts.find((a) => a.studentId === req.studentId);
    const isSelfStudentPaid = req.studentId === 'LA-2025-1042' && tuitionPaid;
    const isStrictlyCleared =
      !finAcc ||
      !finAcc.holdActive ||
      finAcc.paymentStatus === 'paid' ||
      Boolean(finAcc.defermentApproved) ||
      isSelfStudentPaid;
    const isProvisionalFinance =
      !isStrictlyCleared &&
      Boolean(
        finAcc &&
          (finAcc.paymentStatus === 'pending_transfer' ||
            finAcc.paymentStatus === 'installment_plan'),
      );
    const financeGate: EnrollmentGateStatusItem = {
      key: 'finance',
      label: 'الموقف المالي وبراءة الذمة',
      passed: isStrictlyCleared || isProvisionalFinance,
      provisional: isProvisionalFinance,
      detail: isStrictlyCleared
        ? 'خالص الذمة أو معتمد مالياً'
        : isProvisionalFinance
          ? finAcc?.paymentStatus === 'pending_transfer'
            ? `حوالة قيد المطابقة المالية (${finAcc.bankReference || 'مرفق إيصال'}) — مسموح بالقيد المبدئي`
            : 'خطة تقسيط قيد المراجعة — مسموح بالقيد المبدئي'
          : `قيد مالي مانع (${finAcc?.amountDue ?? 0} د.ل مستحقة غير مسددة)`,
    };

    const gates = [calendarGate, conflictGate, creditsGate, prereqGate, financeGate];
    const passedCount = gates.filter((g) => g.passed).length;
    const academicGatesPassed =
      calendarGate.passed && conflictGate.passed && creditsGate.passed && prereqGate.passed;
    const fastTrackEligible = academicGatesPassed && financeGate.passed;
    const strictCompliant = academicGatesPassed && isStrictlyCleared;
    const blockingReasons = gates.filter((g) => !g.passed).map((g) => g.detail);

    return {
      studentId: req.studentId,
      passedCount,
      totalGates: 5,
      academicGatesPassed,
      fastTrackEligible,
      strictCompliant,
      totalCredits,
      blockingReasons,
      gates,
    };
  };

  const approveStudentCourseEnrollment = (
    studentId: string,
    action: 'approved' | 'returned',
    reasonNote?: string,
  ) => {
    if (!checkPermission([PortalRole.Department], 'dept_enrollment_seal', 'اعتماد قيد المواد')) {
      return;
    }
    const target = studentEnrollmentQueue.find((r) => r.studentId === studentId);
    if (!target) return;

    const eligibility = getEnrollmentEligibility(target);

    if (action === 'approved' && !isEnrollmentCalendarWindowOpen) {
      showToast(
        'لا يمكن اعتماد قيد المواد الدراسية خارج المواعيد الأكاديمية المعتمدة (بوابة التسجيل والإضافة والحذف مغلقة حالياً).',
      );
      return;
    }

    if (action === 'approved' && target.hasScheduleConflict) {
      showToast(
        `يوجد تعارض في الجدول الفصلي للطالب ${target.studentName}؛ يرجى تعديل الجدول أو إرجاع الطلب.`,
      );
      return;
    }

    if (action === 'approved' && !eligibility.academicGatesPassed) {
      showToast(
        `يتعذر اعتماد قيد الطالب ${target.studentName} لعدم استيفاء ضوابط اللائحة 501: ${eligibility.blockingReasons.join(' · ')}`,
      );
      return;
    }

    setDeptEnrollmentDecisions((prev) => ({ ...prev, [studentId]: action }));
    const coursesSummary = target.courses.map((c) => c.code).join(', ');
    const coursesNote = clampStr(
      reasonNote ? `${coursesSummary} — ${reasonNote}` : coursesSummary,
      240,
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'dept_enrollment',
        studentId,
        action,
        coursesNote,
      );
    }
    const financeNoteSuffix =
      action === 'approved' && !eligibility.strictCompliant
        ? ' (قيد مبدئي بانتظار استكمال التسوية المالية)'
        : '';
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      action === 'approved'
        ? `اعتماد قيد الطالب ${target.studentName} (${studentId}) في المقررات (${coursesSummary}) وفق ضوابط اللائحة 501 (${eligibility.passedCount}/5)${financeNoteSuffix}`
        : `إرجاع طلب قيد الطالب ${target.studentName} (${studentId}) للمراجعة${reasonNote ? `: ${reasonNote}` : ''}`,
    );

    if (autoNotifyCoordinators) {
      dispatchCoordinatorAlert(target, action, reasonNote);
    }

    showToast(
      action === 'approved'
        ? `تم اعتماد قيد الطالب ${target.studentName}${financeNoteSuffix}${
            autoNotifyCoordinators ? ' وإخطار منسق البرنامج تلقائياً.' : '.'
          }`
        : `تم رفض/إرجاع طلب قيد الطالب ${target.studentName}${
            autoNotifyCoordinators ? ' وإرسال تنبيه لمنسق البرنامج.' : '.'
          }`,
    );
  };

  const approveAllEligibleEnrollments = () => {
    if (!checkPermission([PortalRole.Department], 'dept_enrollment_seal', 'الاعتماد الجماعي للقيد')) {
      return;
    }
    if (!isEnrollmentCalendarWindowOpen) {
      showToast(
        'لا يمكن تنفيذ الاعتماد الجماعي خارج المواعيد الأكاديمية المعتمدة للتسجيل أو الإضافة والحذف.',
      );
      return;
    }
    const pendingRequests = studentEnrollmentQueue.filter((req) => req.deptStatus === 'pending');
    const eligibleWithGates = pendingRequests
      .map((req) => ({ req, check: getEnrollmentEligibility(req) }))
      .filter((item) => item.check.fastTrackEligible);
    const eligible = eligibleWithGates.map((item) => item.req);
    const blockedCount = pendingRequests.length - eligible.length;

    if (eligible.length === 0) {
      showToast(
        blockedCount > 0
          ? `لا توجد طلبات معلقة مستوفية لبوابات المسار السريع الخمس (5/5)؛ توجد ${blockedCount} طلبات محجوبة بسبب تعارض جدول أو نصاب أو قيد مالي.`
          : 'لا توجد طلبات قيد معلقة للاعتماد الجماعي حالياً.',
      );
      return;
    }
    setDeptEnrollmentDecisions((prev) => {
      const next = { ...prev };
      eligible.forEach((req) => {
        next[req.studentId] = 'approved';
      });
      return next;
    });
    const batchDecisionEntries: Array<{
      decisionType: AcademicDecisionType;
      targetId: string;
      statusValue: string;
      note?: string;
    }> = [];
    eligible.forEach((req) => {
      const coursesNote = clampStr(req.courses.map((c) => c.code).join(', '), 240);
      batchDecisionEntries.push({
        decisionType: 'dept_enrollment',
        targetId: req.studentId,
        statusValue: 'approved',
        note: coursesNote,
      });
      if (autoNotifyCoordinators) {
        const alertPayload = dispatchCoordinatorAlert(req, 'approved', undefined, {
          skipRemotePersist: true,
          skipAudit: true,
        });
        batchDecisionEntries.push({
          decisionType: 'coord_alert',
          targetId: alertPayload.targetKey,
          statusValue: alertPayload.statusValue,
          note: alertPayload.note,
        });
      }
    });
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && batchDecisionEntries.length > 0) {
      void persistAcademicDecisionBatch(firebaseUser.uid, batchDecisionEntries);
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'اعتماد',
      `اعتماد جماعي (المسار السريع 501) لقيد ${eligible.length} طلاب في المواد الدراسية${
        blockedCount > 0 ? ` مع استبعاد ${blockedCount} طلبات غير مستوفية للضوابط` : ''
      }`,
    );
    showToast(
      `تم اعتماد قيد ${eligible.length} طلاب مستوفين لضوابط اللائحة 501${
        blockedCount > 0 ? ` (واستبعاد ${blockedCount} طلبات محجوبة للمعالجة الفردية)` : ''
      }${autoNotifyCoordinators ? ' وإخطار منسقي البرامج.' : '.'}`,
    );
  };

  const notifyCoordinatorForEnrollment = (studentId: string, customNote?: string) => {
    if (!checkPermission([PortalRole.Department], 'dept_enrollment_seal', 'إخطار منسق البرنامج')) {
      return;
    }
    const target = studentEnrollmentQueue.find((r) => r.studentId === studentId);
    if (!target) return;
    const decision: 'approved' | 'returned' =
      target.deptStatus === 'approved' ? 'approved' : 'returned';
    dispatchCoordinatorAlert(target, decision, customNote);
    const progKey: 'msc' | 'phd' | 'diploma' =
      target.programKey ||
      (target.programName.includes('دكتوراه')
        ? 'phd'
        : target.programName.includes('دبلوم')
          ? 'diploma'
          : 'msc');
    const assign = coordinatorAssignments.find((a) => a.programKey === progKey);
    showToast(
      `تم إرسال تنبيه فوري إلى منسق البرنامج (${assign?.coordinatorName || 'منسق البرنامج'}) بشأن الطالب ${target.studentName}.`,
    );
  };

  const acknowledgeCoordinatorAlert = (alertId: string) => {
    if (!checkPermission([PortalRole.Coordinator], 'curriculum_propose', 'تأكيد اطلاع منسق البرنامج')) {
      return;
    }
    const target = coordinatorAlerts.find((a) => a.id === alertId);
    if (!target || target.acknowledged) return;
    setCoordinatorAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && target.targetKey !== 'LA-2024-0891__init') {
      const nextStatus = target.decision === 'approved' ? 'approved_ack' : 'returned_ack';
      void persistAcademicDecision(
        firebaseUser.uid,
        'coord_alert',
        target.targetKey,
        nextStatus,
        target.note,
      );
    }
    showToast(`تم تأكيد اطلاع منسق البرنامج على إشعار الطالب ${target.studentName}.`);
  };

  const acknowledgeAllCoordinatorAlerts = () => {
    if (!checkPermission([PortalRole.Coordinator], 'curriculum_propose', 'تأكيد الاطلاع الجماعي للمنسق')) {
      return;
    }
    const unread = coordinatorAlerts.filter((a) => !a.acknowledged);
    if (unread.length === 0) return;
    setCoordinatorAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const entries = unread
        .filter((a) => a.targetKey !== 'LA-2024-0891__init')
        .map((a) => ({
          decisionType: 'coord_alert' as const,
          targetId: a.targetKey,
          statusValue: a.decision === 'approved' ? 'approved_ack' : 'returned_ack',
          note: a.note,
        }));
      if (entries.length > 0) {
        void persistAcademicDecisionBatch(firebaseUser.uid, entries);
      }
    }
    showToast(`تم تأكيد اطلاع منسق البرنامج على ${unread.length} تنبيهات واردة.`);
  };

  const addProgramCourse = (program: 'msc' | 'phd' | 'diploma', course: ProgramCourse): boolean => {
    if (
      !checkPermission(
        [PortalRole.Department, PortalRole.School],
        'curriculum_approve',
        'إضافة مقرر للخطة الدراسية',
      )
    ) {
      return false;
    }
    const normalizedCode = course.code.trim().toUpperCase();
    const normalizedPrereq = (course.prereq || '—').trim().toUpperCase();
    if (!normalizedCode || !course.name.trim()) {
      showToast('يرجى إدخال رمز واسم المقرر بشكل صحيح.');
      return false;
    }
    const duplicateExists = (Object.values(programCourses) as ProgramCourse[][])
      .flat()
      .some((existing) => existing.code.trim().toUpperCase() === normalizedCode);
    if (duplicateExists) {
      showToast(`تعارض رمز المقرر: الرمز (${normalizedCode}) مسجل مسبقاً في الخطط الدراسية.`);
      return false;
    }
    if (normalizedPrereq !== '—' && normalizedPrereq === normalizedCode) {
      showToast(`تعارض متطلب سابق: لا يمكن أن يكون المقرر (${normalizedCode}) متطلباً سابقاً لنفسه.`);
      return false;
    }
    if (normalizedPrereq !== '—') {
      const targetPrereqCourse = programCourses[program].find(
        (existing) => existing.code.trim().toUpperCase() === normalizedPrereq,
      );
      if (
        targetPrereqCourse &&
        targetPrereqCourse.prereq.trim().toUpperCase() === normalizedCode
      ) {
        showToast(
          `تعارض دوري في المتطلبات السابقة: المقرر (${normalizedPrereq}) يعتمد بالفعل على (${normalizedCode}).`,
        );
        return false;
      }
    }

    const sanitizedCourse: ProgramCourse = {
      ...course,
      code: normalizedCode,
      name: course.name.trim(),
      prereq: normalizedPrereq || '—',
    };

    setProgramCourses((prev) => ({
      ...prev,
      [program]: [...prev[program], sanitizedCourse],
    }));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(
        db,
        'curriculum_courses',
        sanitizeDocId(`${firebaseUser.uid}_${program}_${sanitizedCourse.code}`),
      );
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        program,
        code: clampStr(sanitizedCourse.code, 24),
        name: clampStr(sanitizedCourse.name, 160),
        credits: Math.max(1, Math.min(12, sanitizedCourse.credits)),
        courseType: sanitizedCourse.type,
        prereq: clampStr(sanitizedCourse.prereq || '—', 40) || '—',
        instructor: clampStr(sanitizedCourse.instructor || 'عضو هيئة تدريس', 120) || 'عضو هيئة تدريس',
        status: sanitizedCourse.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction(
      'د. علي الترهوني (DEPT-SE-01)',
      'تعديل',
      `إضافة المقرر ${sanitizedCourse.code} (${sanitizedCourse.name}) إلى الخطة الدراسية`,
    );
    showToast(`تمت إضافة المقرر ${sanitizedCourse.code} واعتماده في الخطة الدراسية`);
    return true;
  };

  const addFacultyMember = (
    member: Omit<
      FacultyMemberState,
      | 'id'
      | 'academicId'
      | 'teachingLoad'
      | 'supervisionLoad'
      | 'adminRoleCategory'
      | 'adminPositionTitle'
      | 'adminAssignmentDecree'
      | 'adminAssignmentStartDate'
      | 'adminAssignments'
      | 'specialization'
      | 'qualification'
      | 'graduatedFrom'
      | 'graduationYear'
      | 'researchInterests'
      | 'appointmentDate'
      | 'decreeNumber'
      | 'email'
      | 'phone'
      | 'adminNotes'
      | 'lastUpdatedAt'
    > & {
      academicId?: string;
      teachingLoad?: string;
      supervisionLoad?: string;
      adminRoleCategory?: AdminRoleCategory;
      adminPositionTitle?: string;
      adminAssignmentDecree?: string;
      adminAssignmentStartDate?: string;
      adminAssignments?: string;
      specialization?: string;
      qualification?: string;
      graduatedFrom?: string;
      graduationYear?: string;
      researchInterests?: string;
      appointmentDate?: string;
      decreeNumber?: string;
      email?: string;
      phone?: string;
      adminNotes?: string;
    },
  ) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const resolvedSpec =
      (member.specialization && member.specialization.trim()) ||
      member.department.trim() ||
      'التخصص الدقيق العام';
    const nextNum = 1150 + facultyMembers.length;
    const defaultAcademicId = (member.academicId && member.academicId.trim()) || `ACA-2026-${nextNum}`;
    const defaultQual = (member.qualification && member.qualification.trim()) || 'دكتوراه الفلسفة (Ph.D)';
    const defaultGradFrom =
      (member.graduatedFrom && member.graduatedFrom.trim()) || 'الأكاديمية الليبية للدراسات العليا';
    const defaultGradYear = (member.graduationYear && member.graduationYear.trim()) || '2022';
    const defaultResearch = (member.researchInterests && member.researchInterests.trim()) || resolvedSpec;
    const defaultAppointDate = (member.appointmentDate && member.appointmentDate.trim()) || todayIso;
    const defaultDecree =
      (member.decreeNumber && member.decreeNumber.trim()) || `قرار تنسيب ${nextNum} / 2026`;
    const defaultEmail = (member.email && member.email.trim()) || `fac.${nextNum}@academy.edu.ly`;
    const defaultPhone = (member.phone && member.phone.trim()) || '091-0000000';
    const defaultTeachLoad =
      (member.teachingLoad && member.teachingLoad.trim()) ||
      (member.type === 'قارّ' ? '6 / 9 ساعات' : '6 / 6 ساعات');
    const defaultSupLoad =
      (member.supervisionLoad && member.supervisionLoad.trim()) ||
      (member.type === 'قارّ' ? '0 / 8 رسائل' : '0 / 3 رسائل');
    const defaultAdminCategory: AdminRoleCategory = member.adminRoleCategory || 'none';
    const defaultAdminTitle =
      defaultAdminCategory === 'none'
        ? ''
        : (member.adminPositionTitle && member.adminPositionTitle.trim()) ||
          ADMIN_ROLE_CATEGORY_LABELS[defaultAdminCategory];
    const defaultAdminDecree =
      defaultAdminCategory === 'none'
        ? ''
        : (member.adminAssignmentDecree && member.adminAssignmentDecree.trim()) || '';
    const defaultAdminStartDate =
      defaultAdminCategory === 'none'
        ? ''
        : (member.adminAssignmentStartDate && member.adminAssignmentStartDate.trim()) || '';
    const defaultAssignments =
      (member.adminAssignments && member.adminAssignments.trim()) ||
      (defaultAdminTitle || 'عضو هيئة تدريس مسجل حديثاً');
    const defaultNotes =
      (member.adminNotes && member.adminNotes.trim()) ||
      'تم فتح الملف الوظيفي والأكاديمي وفق ضوابط إدارة شؤون هيئة التدريس.';

    if (
      !checkPermission(
        [PortalRole.School, PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'تسجيل عضو هيئة تدريس جديد',
      )
    ) {
      return {
        ...member,
        id: 'ERR-UNAUTH',
        academicId: defaultAcademicId,
        specialization: resolvedSpec,
        qualification: defaultQual,
        graduatedFrom: defaultGradFrom,
        graduationYear: defaultGradYear,
        researchInterests: defaultResearch,
        appointmentDate: defaultAppointDate,
        decreeNumber: defaultDecree,
        email: defaultEmail,
        phone: defaultPhone,
        teachingLoad: '0 / 0',
        supervisionLoad: '0 / 0',
        adminRoleCategory: 'none' as AdminRoleCategory,
        adminPositionTitle: '',
        adminAssignmentDecree: '',
        adminAssignmentStartDate: '',
        adminAssignments: 'غير مصرح',
        adminNotes: '',
        lastUpdatedAt: todayIso,
      };
    }
    const prefix = member.type === 'قارّ' ? 'FAC' : 'COL';
    const nextCode = `${prefix}-${nextNum}`;
    const created: FacultyMemberState = {
      ...member,
      id: nextCode,
      academicId: clampStr(defaultAcademicId, 40),
      specialization: clampStr(resolvedSpec, 140),
      qualification: clampStr(defaultQual, 120),
      graduatedFrom: clampStr(defaultGradFrom, 160),
      graduationYear: clampStr(defaultGradYear, 16),
      researchInterests: clampStr(defaultResearch, 240),
      appointmentDate: clampStr(defaultAppointDate, 32),
      decreeNumber: clampStr(defaultDecree, 80),
      email: clampStr(defaultEmail, 160),
      phone: clampStr(defaultPhone, 40),
      teachingLoad: clampStr(defaultTeachLoad, 40),
      supervisionLoad: clampStr(defaultSupLoad, 40),
      adminRoleCategory: defaultAdminCategory,
      adminPositionTitle: clampStr(defaultAdminTitle, 160),
      adminAssignmentDecree: clampStr(defaultAdminDecree, 100),
      adminAssignmentStartDate: clampStr(defaultAdminStartDate, 32),
      adminAssignments: clampStr(defaultAssignments, 240),
      adminNotes: clampStr(defaultNotes, 500),
      lastUpdatedAt: todayIso,
    };
    setFacultyMembers((prev) => [created, ...prev]);

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'faculty_records', sanitizeDocId(`${firebaseUser.uid}_${created.id}`));
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        facultyCode: created.id,
        academicId: created.academicId,
        name: clampStr(created.name, 120),
        facultyType: created.typeKey,
        rank: clampStr(created.rank, 60),
        school: clampStr(created.school, 120),
        department: clampStr(created.department, 120),
        specialization: created.specialization,
        qualification: created.qualification,
        graduatedFrom: created.graduatedFrom,
        graduationYear: created.graduationYear,
        researchInterests: created.researchInterests,
        appointmentDate: created.appointmentDate,
        decreeNumber: created.decreeNumber,
        email: created.email,
        phone: created.phone,
        teachingLoad: created.teachingLoad,
        supervisionLoad: created.supervisionLoad,
        status: clampStr(created.status, 80),
        adminRoleCategory: created.adminRoleCategory,
        adminPositionTitle: created.adminPositionTitle,
        adminAssignmentDecree: created.adminAssignmentDecree,
        adminAssignmentStartDate: created.adminAssignmentStartDate,
        adminAssignments: created.adminAssignments,
        adminNotes: created.adminNotes,
        lastUpdatedAt: created.lastUpdatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction(
      '',
      'تعديل',
      `تسجيل ملف عضو هيئة تدريس جديد: ${created.name} (${created.academicId} / ${created.id})`,
    );
    showToast(`تم تسجيل ملف عضو هيئة التدريس ${created.name} برقم أكاديمي ${created.academicId}`);
    return created;
  };

  const upsertFacultyUpdate = async (
    uid: string,
    member: FacultyMemberState,
    updates: Partial<{
      academicId: string;
      name: string;
      facultyType: 'permanent' | 'collaborator';
      adminRoleCategory: AdminRoleCategory;
      adminPositionTitle: string;
      adminAssignmentDecree: string;
      adminAssignmentStartDate: string;
      adminAssignments: string;
      rank: FacultyMemberState['rank'];
      school: string;
      department: string;
      specialization: string;
      qualification: string;
      graduatedFrom: string;
      graduationYear: string;
      researchInterests: string;
      appointmentDate: string;
      decreeNumber: string;
      email: string;
      phone: string;
      teachingLoad: string;
      supervisionLoad: string;
      adminNotes: string;
      lastUpdatedAt: string;
      status: string;
    }>,
  ) => {
    const ref = doc(db, 'faculty_records', sanitizeDocId(`${uid}_${member.id}`));
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ownerId: uid,
          facultyCode: clampStr(member.id, 32),
          academicId: clampStr(updates.academicId || member.academicId, 40),
          name: clampStr(updates.name || member.name, 120),
          facultyType: updates.facultyType || member.typeKey,
          rank: clampStr(updates.rank || member.rank, 60),
          school: clampStr(updates.school || member.school, 120),
          department: clampStr(updates.department || member.department, 120),
          specialization: clampStr(updates.specialization || member.specialization, 140),
          qualification: clampStr(updates.qualification || member.qualification, 120),
          graduatedFrom: clampStr(updates.graduatedFrom || member.graduatedFrom, 160),
          graduationYear: clampStr(updates.graduationYear || member.graduationYear, 16),
          researchInterests: clampStr(updates.researchInterests || member.researchInterests, 240),
          appointmentDate: clampStr(updates.appointmentDate || member.appointmentDate, 32),
          decreeNumber: clampStr(updates.decreeNumber || member.decreeNumber, 80),
          email: clampStr(updates.email || member.email, 160),
          phone: clampStr(updates.phone || member.phone, 40),
          teachingLoad: clampStr(updates.teachingLoad || member.teachingLoad, 40),
          supervisionLoad: clampStr(updates.supervisionLoad || member.supervisionLoad, 40),
          status: clampStr(updates.status || member.status, 80),
          adminRoleCategory: updates.adminRoleCategory ?? member.adminRoleCategory,
          adminPositionTitle: clampStr(updates.adminPositionTitle ?? member.adminPositionTitle, 160),
          adminAssignmentDecree: clampStr(
            updates.adminAssignmentDecree ?? member.adminAssignmentDecree,
            100,
          ),
          adminAssignmentStartDate: clampStr(
            updates.adminAssignmentStartDate ?? member.adminAssignmentStartDate,
            32,
          ),
          adminAssignments: clampStr(updates.adminAssignments ?? member.adminAssignments, 240),
          adminNotes: clampStr(updates.adminNotes ?? member.adminNotes, 500),
          lastUpdatedAt: clampStr(updates.lastUpdatedAt || member.lastUpdatedAt, 32),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...(updates.academicId ? { academicId: clampStr(updates.academicId, 40) } : {}),
          ...(updates.name ? { name: clampStr(updates.name, 120) } : {}),
          ...(updates.facultyType ? { facultyType: updates.facultyType } : {}),
          ...(updates.rank ? { rank: clampStr(updates.rank, 60) } : {}),
          ...(updates.school ? { school: clampStr(updates.school, 120) } : {}),
          ...(updates.department ? { department: clampStr(updates.department, 120) } : {}),
          ...(updates.specialization ? { specialization: clampStr(updates.specialization, 140) } : {}),
          ...(updates.qualification ? { qualification: clampStr(updates.qualification, 120) } : {}),
          ...(updates.graduatedFrom ? { graduatedFrom: clampStr(updates.graduatedFrom, 160) } : {}),
          ...(updates.graduationYear ? { graduationYear: clampStr(updates.graduationYear, 16) } : {}),
          ...(updates.researchInterests ? { researchInterests: clampStr(updates.researchInterests, 240) } : {}),
          ...(updates.appointmentDate ? { appointmentDate: clampStr(updates.appointmentDate, 32) } : {}),
          ...(updates.decreeNumber ? { decreeNumber: clampStr(updates.decreeNumber, 80) } : {}),
          ...(updates.email ? { email: clampStr(updates.email, 160) } : {}),
          ...(updates.phone ? { phone: clampStr(updates.phone, 40) } : {}),
          ...(updates.teachingLoad ? { teachingLoad: clampStr(updates.teachingLoad, 40) } : {}),
          ...(updates.supervisionLoad ? { supervisionLoad: clampStr(updates.supervisionLoad, 40) } : {}),
          ...(updates.status ? { status: clampStr(updates.status, 80) } : {}),
          ...(updates.adminRoleCategory !== undefined
            ? { adminRoleCategory: updates.adminRoleCategory }
            : {}),
          ...(updates.adminPositionTitle !== undefined
            ? { adminPositionTitle: clampStr(updates.adminPositionTitle, 160) }
            : {}),
          ...(updates.adminAssignmentDecree !== undefined
            ? { adminAssignmentDecree: clampStr(updates.adminAssignmentDecree, 100) }
            : {}),
          ...(updates.adminAssignmentStartDate !== undefined
            ? { adminAssignmentStartDate: clampStr(updates.adminAssignmentStartDate, 32) }
            : {}),
          ...(updates.adminAssignments !== undefined
            ? { adminAssignments: clampStr(updates.adminAssignments, 240) }
            : {}),
          ...(updates.adminNotes !== undefined
            ? { adminNotes: clampStr(updates.adminNotes, 500) }
            : {}),
          ...(updates.lastUpdatedAt ? { lastUpdatedAt: clampStr(updates.lastUpdatedAt, 32) } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const updateFacultyMemberProfile = (
    facultyId: string,
    updates: Partial<Omit<FacultyMemberState, 'id' | 'typeKey'>>,
  ): boolean => {
    if (
      !checkPermission(
        [PortalRole.School, PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'تعديل وتحديث بيانات عضو هيئة التدريس',
      )
    ) {
      return false;
    }
    const target = facultyMembers.find((m) => m.id === facultyId);
    if (!target) return false;
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextType = updates.type ?? target.type;
    const nextTypeKey: 'permanent' | 'collaborator' =
      nextType === 'متعاون' ? 'collaborator' : 'permanent';
    const nextAdminCategory: AdminRoleCategory =
      updates.adminRoleCategory ?? target.adminRoleCategory;
    const nextAdminTitle =
      nextAdminCategory === 'none'
        ? ''
        : clampStr(updates.adminPositionTitle ?? target.adminPositionTitle, 160) ||
          ADMIN_ROLE_CATEGORY_LABELS[nextAdminCategory];
    const nextAdminDecree =
      nextAdminCategory === 'none'
        ? ''
        : clampStr(updates.adminAssignmentDecree ?? target.adminAssignmentDecree, 100);
    const nextAdminStartDate =
      nextAdminCategory === 'none'
        ? ''
        : clampStr(updates.adminAssignmentStartDate ?? target.adminAssignmentStartDate, 32);

    const merged: FacultyMemberState = {
      ...target,
      name: clampStr(updates.name ?? target.name, 120) || target.name,
      academicId: clampStr(updates.academicId ?? target.academicId, 40) || target.academicId,
      type: nextType,
      typeKey: nextTypeKey,
      rank: updates.rank ?? target.rank,
      school: clampStr(updates.school ?? target.school, 120) || target.school,
      department: clampStr(updates.department ?? target.department, 120) || target.department,
      specialization:
        clampStr(updates.specialization ?? target.specialization, 140) || target.specialization,
      qualification:
        clampStr(updates.qualification ?? target.qualification, 120) || target.qualification,
      graduatedFrom:
        clampStr(updates.graduatedFrom ?? target.graduatedFrom, 160) || target.graduatedFrom,
      graduationYear:
        clampStr(updates.graduationYear ?? target.graduationYear, 16) || target.graduationYear,
      researchInterests:
        clampStr(updates.researchInterests ?? target.researchInterests, 240) ||
        target.researchInterests,
      appointmentDate:
        clampStr(updates.appointmentDate ?? target.appointmentDate, 32) || target.appointmentDate,
      decreeNumber:
        clampStr(updates.decreeNumber ?? target.decreeNumber, 80) || target.decreeNumber,
      email: clampStr(updates.email ?? target.email, 160) || target.email,
      phone: clampStr(updates.phone ?? target.phone, 40) || target.phone,
      status: clampStr(updates.status ?? target.status, 80) || target.status,
      teachingLoad:
        clampStr(updates.teachingLoad ?? target.teachingLoad, 40) || target.teachingLoad,
      supervisionLoad:
        clampStr(updates.supervisionLoad ?? target.supervisionLoad, 40) || target.supervisionLoad,
      adminRoleCategory: nextAdminCategory,
      adminPositionTitle: nextAdminTitle,
      adminAssignmentDecree: nextAdminDecree,
      adminAssignmentStartDate: nextAdminStartDate,
      adminAssignments:
        clampStr(updates.adminAssignments ?? target.adminAssignments, 240) ||
        target.adminAssignments,
      adminNotes: clampStr(updates.adminNotes ?? target.adminNotes, 500),
      lastUpdatedAt: todayIso,
    };

    setFacultyMembers((prev) => prev.map((m) => (m.id === facultyId ? merged : m)));

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void upsertFacultyUpdate(firebaseUser.uid, target, {
        name: merged.name,
        academicId: merged.academicId,
        facultyType: merged.typeKey,
        rank: merged.rank,
        school: merged.school,
        department: merged.department,
        specialization: merged.specialization,
        qualification: merged.qualification,
        graduatedFrom: merged.graduatedFrom,
        graduationYear: merged.graduationYear,
        researchInterests: merged.researchInterests,
        appointmentDate: merged.appointmentDate,
        decreeNumber: merged.decreeNumber,
        email: merged.email,
        phone: merged.phone,
        teachingLoad: merged.teachingLoad,
        supervisionLoad: merged.supervisionLoad,
        status: merged.status,
        adminRoleCategory: merged.adminRoleCategory,
        adminPositionTitle: merged.adminPositionTitle,
        adminAssignmentDecree: merged.adminAssignmentDecree,
        adminAssignmentStartDate: merged.adminAssignmentStartDate,
        adminAssignments: merged.adminAssignments,
        adminNotes: merged.adminNotes,
        lastUpdatedAt: merged.lastUpdatedAt,
      });
    }
    recordAuditAction(
      '',
      'تعديل',
      `تحديث البيانات الأكاديمية والإدارية للعضو ${merged.name} (${merged.academicId})`,
    );
    showToast(`تم حفظ وتحديث ملف ${merged.name} بنجاح`);
    return true;
  };

  const addFacultyAssignment = (facultyId: string, assignmentLabel: string): boolean => {
    if (
      !checkPermission(
        [PortalRole.Department, PortalRole.School, PortalRole.Leadership, PortalRole.FacultyAffairs],
        undefined,
        'إصدار قرار تكليف أكاديمي',
      )
    ) {
      return false;
    }
    const cleanLabel = assignmentLabel.trim();
    if (!cleanLabel) return false;
    const target = facultyMembers.find((m) => m.id === facultyId);
    if (!target) return false;

    const existingParts = target.adminAssignments
      .split('•')
      .map((part) => part.trim())
      .filter((part) => part && part !== '— (متعاون تدريس وإشراف)' && part !== 'عضو هيئة تدريس مسجل حديثاً');

    if (existingParts.some((part) => part.toLowerCase() === cleanLabel.toLowerCase())) {
      showToast(`تكليف مكرر: (${cleanLabel}) مسجل مسبقاً في ملف الأستاذ ${target.name}.`);
      return false;
    }
    if (existingParts.length >= 4) {
      showToast(
        `تعارض الأعباء الوظيفية: بلغ الأستاذ ${target.name} الحد الأقصى للتكليفات المتزامنة (4 لجان/تكليفات) وفق ضوابط الجودة.`,
      );
      return false;
    }

    const nextAssignments =
      target.adminAssignments === '— (متعاون تدريس وإشراف)' ||
      target.adminAssignments === 'عضو هيئة تدريس مسجل حديثاً'
        ? cleanLabel
        : `${target.adminAssignments} • ${cleanLabel}`;
    setFacultyMembers((prev) =>
      prev.map((m) =>
        m.id === facultyId
          ? {
              ...m,
              adminAssignments: nextAssignments,
            }
          : m,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void upsertFacultyUpdate(firebaseUser.uid, target, { adminAssignments: nextAssignments });
    }
    recordAuditAction(
      '',
      'اعتماد',
      `إصدار قرار تكليف (${cleanLabel}) للعضو ${facultyId}`,
    );
    return true;
  };

  const promoteFacultyMember = (facultyId: string, newRank: FacultyMemberState['rank']) => {
    if (
      !checkPermission(
        [PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'ترقية عضو هيئة تدريس',
      )
    ) {
      return;
    }
    const target = facultyMembers.find((m) => m.id === facultyId);
    setFacultyMembers((prev) =>
      prev.map((m) => (m.id === facultyId ? { ...m, rank: newRank } : m)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && target) {
      void upsertFacultyUpdate(firebaseUser.uid, target, { rank: newRank });
    }
    recordAuditAction(
      '',
      'اعتماد',
      `اعتماد ترقية عضو هيئة التدريس (${facultyId}) إلى درجة «${newRank}»`,
    );
  };

  const transferFacultySchool = (
    facultyId: string,
    targetSchool: string,
    targetDepartment: string,
  ) => {
    if (
      !checkPermission(
        [PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'نقل تنسيب عضو هيئة تدريس',
      )
    ) {
      return;
    }
    const target = facultyMembers.find((m) => m.id === facultyId);
    if (!target) return;
    const cleanDept = targetDepartment.trim() || target.department;
    setFacultyMembers((prev) =>
      prev.map((m) =>
        m.id === facultyId
          ? {
              ...m,
              school: targetSchool,
              department: cleanDept,
            }
          : m,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void upsertFacultyUpdate(firebaseUser.uid, target, {
        school: targetSchool,
        department: cleanDept,
      });
    }
    recordAuditAction(
      '',
      'تعديل',
      `نقل تنسيب عضو هيئة التدريس ${target.name} (${facultyId}) إلى مدرسة ${targetSchool}`,
    );
    showToast(`تم تحديث تنسيب ${target.name} إلى مدرسة ${targetSchool} على مستوى الأكاديمية.`);
  };

  const updateFacultyStatus = (facultyId: string, nextStatus: string) => {
    if (
      !checkPermission(
        [PortalRole.School, PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'تحديث الحالة الوظيفية لعضو هيئة التدريس',
      )
    ) {
      return;
    }
    const cleanStatus = clampStr(nextStatus, 80);
    if (!cleanStatus) return;
    const target = facultyMembers.find((m) => m.id === facultyId);
    if (!target) return;
    setFacultyMembers((prev) =>
      prev.map((m) => (m.id === facultyId ? { ...m, status: cleanStatus } : m)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void upsertFacultyUpdate(firebaseUser.uid, target, { status: cleanStatus });
    }
    recordAuditAction(
      '',
      'تعديل',
      `تحديث الحالة الوظيفية لـ ${target.name} (${facultyId}) إلى «${cleanStatus}»`,
    );
    showToast(`تم تحديث حالة ${target.name} إلى «${cleanStatus}».`);
  };

  const renewCollaboratorContract = (facultyId: string, termLabel: string) => {
    if (
      !checkPermission(
        [PortalRole.School, PortalRole.Leadership, PortalRole.FacultyAffairs],
        'faculty_affairs',
        'تجديد العقد الفصلي لعضو متعاون',
      )
    ) {
      return;
    }
    const target = facultyMembers.find((m) => m.id === facultyId);
    if (!target) return;
    const nextStatus = clampStr(`عقد فصلي مجدّد (${termLabel})`, 80);
    setFacultyMembers((prev) =>
      prev.map((m) => (m.id === facultyId ? { ...m, status: nextStatus } : m)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void upsertFacultyUpdate(firebaseUser.uid, target, { status: nextStatus });
    }
    recordAuditAction(
      '',
      'اعتماد',
      `تجديد العقد الفصلي للمتعاون ${target.name} (${facultyId}) — ${termLabel}`,
    );
    showToast(`تم اعتماد وتجديد العقد الفصلي للمتعاون ${target.name} (${termLabel}).`);
  };

  const persistSmartCardDoc = async (uid: string, card: SmartCardRecord) => {
    const ref = doc(db, 'smart_cards', sanitizeDocId(`${uid}_${card.holderId}`));
    try {
      const snap = await getDoc(ref);
      const payload = {
        cardType: card.cardType,
        holderId: clampStr(card.holderId, 40),
        holderName: clampStr(card.holderName, 120),
        department: clampStr(card.department, 140),
        programOrRank: clampStr(card.programOrRank, 160),
        status: card.status,
        qrVersion: Math.max(1, Math.min(1000, card.qrVersion)),
        qrToken: clampStr(card.qrToken, 80),
        validUntil: clampStr(card.validUntil, 32),
        ...(card.statusReason ? { statusReason: clampStr(card.statusReason, 240) } : {}),
        ...(card.linkedRecordRef ? { linkedRecordRef: clampStr(card.linkedRecordRef, 80) } : {}),
      };
      if (!snap.exists()) {
        await setDoc(ref, {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const issueAlumniCertificate = (studentId: string) => {
    if (!checkPermission([PortalRole.Registrar], 'alumni_qr_issue', 'إصدار شهادة التخرج بختم QR')) {
      return;
    }
    const baseIds = new Set(departmentStudentFiles.map((f) => f.studentId));
    const unifiedFiles = [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !baseIds.has(g.studentId)),
    ];
    const studentFile = unifiedFiles.find((f) => f.studentId === studentId);
    const rawAlumni = alumniCandidates.find((c) => c.studentId === studentId);
    const primarySe612Sealed = Boolean(
      deptGradeSheets.find((s) => s.code === 'SE-612')?.examsOfficeApproved,
    );
    const primaryChecksDone = [
      tuitionPaid,
      primarySe612Sealed,
      Boolean(vpDecisions['ahmed_defense']),
      libraryDeposited,
    ].filter(Boolean).length;
    const target: AlumniCandidate | undefined =
      studentId === 'LA-2025-1042' && rawAlumni
        ? {
            ...rawAlumni,
            clearanceComplete: primaryChecksDone === 4,
            clearanceLabel:
              primaryChecksDone === 4
                ? 'مكتملة (4/4)'
                : `قيد الاستكمال (${primaryChecksDone}/4 شروط)`,
          }
        : rawAlumni;
    const financeAcc = financeAccounts.find((a) => a.studentId === studentId);
    const lifecycleCard = studentLifecycleCards.find((c) => c.studentId === studentId);

    const eligibility = evaluateGraduateDocumentEligibility({
      studentId,
      studentFile,
      alumniRecord: target,
      financeAccount: financeAcc,
      lifecycleCard,
      deptGradeSheets,
      engineConfig: academicEngineConfig,
      isPrimaryStudent: studentId === 'LA-2025-1042',
      primaryInvoices: invoices,
      primaryTuitionPaid: tuitionPaid,
      primaryLibraryDeposited: libraryDeposited,
      primaryTranscript: liveStudentTranscript,
    });

    if (!eligibility.eligible) {
      showToast(eligibility.blockingSummaryAr);
      recordAuditAction(
        'أ. مروان القماطي (REG-ADMIN-02)',
        'اعتماد',
        `منع إصدار الإفادة النهائية/كشف الخريج للطالب ${studentId} (${eligibility.passedCount}/5): ${eligibility.blockingReasonsAr.join('؛ ')}`,
      );
      return;
    }

    const verifyCode =
      target?.qrCode && target.qrCode.length >= 6
        ? target.qrCode
        : `QR-2026-${generateSecureHex(6)}`;
    setAlumniCandidates((prev) =>
      prev.map((cand) =>
        cand.studentId === studentId
          ? { ...cand, certificateIssued: true, qrCode: verifyCode }
          : cand,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && target) {
      const ref = doc(db, 'alumni_certificates', sanitizeDocId(`${firebaseUser.uid}_${studentId}`));
      void (async () => {
        try {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              ownerId: firebaseUser.uid,
              studentId: clampStr(target.studentId, 32),
              studentName: clampStr(target.name, 120),
              program: clampStr(target.program, 180),
              gpa: clampStr(target.gpa, 16),
              verifyCode,
              issued: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (snap.data().issued !== true) {
            await updateDoc(ref, {
              issued: true,
              verifyCode,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, ref.path);
        }
      })();
    }
    recordAuditAction(
      'أ. مروان القماطي (REG-ADMIN-02)',
      'اعتماد',
      `إصدار شهادة تخرج موثقة برمز ${verifyCode} للطالب ${studentId}`,
    );
    showToast(`تم إصدار الشهادة الموثقة ورمز التحقق ${verifyCode}`);
  };

  const issueAdmissionUniversityId = (nationalId: string) => {
    if (!checkPermission([PortalRole.Registrar], 'admissions_id', 'إصدار الرقم الجامعي والبطاقة الذكية')) {
      return;
    }
    const applicant = admissions.find((a) => a.nationalId === nationalId);
    const issuedCount = admissions.filter((a) => Boolean(a.assignedUniversityId)).length;
    const assignedId = `LA-2026-0${415 + issuedCount}`;
    setAdmissions((prev) =>
      prev.map((app) =>
        app.nationalId === nationalId ? { ...app, assignedUniversityId: assignedId } : app,
      ),
    );

    const newCard: SmartCardRecord = {
      cardId: assignedId,
      cardType: 'student',
      holderId: assignedId,
      holderName: applicant?.name || `طالب مقبول (${nationalId})`,
      department: 'هندسة البرمجيات والدراسات العليا',
      programOrRank: applicant?.program || 'برنامج الدراسات العليا',
      status: 'active',
      qrVersion: 1,
      qrToken: buildQrToken('student', assignedId, 1),
      validUntil: '2027/08/31',
      linkedRecordRef: `ADM-${nationalId}`,
    };
    setSmartCards((prev) => {
      const exists = prev.some((c) => c.holderId === assignedId);
      return exists ? prev : [newCard, ...prev];
    });

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'admission', nationalId, assignedId);
      void persistSmartCardDoc(firebaseUser.uid, newCard);
    }
    recordAuditAction(
      'أ. مروان القماطي (REG-ADMIN-02)',
      'اعتماد',
      `إصدار رقم قيد جامعي ${assignedId} وتوليد البطاقة الذكية (${newCard.qrToken}) للمتقدم ${nationalId}`,
    );
    showToast(`تم إصدار القيد ${assignedId} وتفعيل البطاقة الذكية المربوطة بالسجل`);
  };

  const toggleSemesterPhase = (id: number) => {
    if (!checkPermission([PortalRole.Registrar], 'calendar_terms', 'تحديث مراحل التقويم الأكاديمي')) {
      return;
    }
    const current = semesterPhases.find((p) => p.id === id);
    const nextState: 'open' | 'closed' = current?.state === 'open' ? 'closed' : 'open';
    setSemesterPhases((prev) =>
      prev.map((phase) => (phase.id === id ? { ...phase, state: nextState } : phase)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(firebaseUser.uid, 'phase', String(id), nextState);
    }
    recordAuditAction(
      'أ. مروان القماطي (REG-ADMIN-02)',
      'تعديل',
      `تحديث حالة المرحلة الزمنية رقم ${id} في التقويم الأكاديمي`,
    );
    showToast('تم تحديث حالة المرحلة الزمنية وتطبيقها على بوابات المنظومة');
  };

  const addAcademicTerm = (year: string, label: string) => {
    if (!checkPermission([PortalRole.Registrar], 'calendar_terms', 'استحداث فصل دراسي جديد')) {
      return;
    }
    const newTerm: AcademicTermOption = {
      id: `term-${Date.now()}`,
      year: clampStr(year, 24) || '2026-2027',
      label: clampStr(label, 160) || 'فصل دراسي جديد',
      statusLabel: 'مجدول — جديد',
    };
    setAcademicTerms((prev) => [...prev, newTerm]);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'academic_terms', sanitizeDocId(`${firebaseUser.uid}_${newTerm.id}`));
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        termId: newTerm.id,
        year: newTerm.year,
        label: newTerm.label,
        statusLabel: newTerm.statusLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction(
      'أ. مروان القماطي (REG-ADMIN-02)',
      'تعديل',
      `استحداث فصل دراسي جديد: ${newTerm.label} (${newTerm.year})`,
    );
    showToast(`تم استحداث ${newTerm.label} للعام الجامعي ${newTerm.year}`);
  };

  const buildAcademicActionFirestorePayload = (
    uid: string,
    action: AcademicActionState,
  ): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      category: action.category,
      referenceCode: clampStr(action.id, 40) || 'ACT-2026',
      title: clampStr(action.title, 200) || 'إجراء أكاديمي',
      status: action.status,
      statusLabel: clampStr(action.statusLabel, 80) || 'قيد المراجعة',
    };
    if (action.subType) payload.subType = action.subType;
    if (action.studentId && clampStr(action.studentId, 32).length >= 2) {
      payload.studentId = clampStr(action.studentId, 32);
    }
    if (action.studentName && clampStr(action.studentName, 120).length >= 2) {
      payload.studentName = clampStr(action.studentName, 120);
    }
    if (action.programName && clampStr(action.programName, 160).length >= 2) {
      payload.programName = clampStr(action.programName, 160);
    }
    if (action.courseCode && clampStr(action.courseCode, 24).length >= 2) {
      payload.courseCode = clampStr(action.courseCode, 24);
    }
    if (action.notes && clampStr(action.notes, 500).length > 0) {
      payload.notes = clampStr(action.notes, 500);
    }
    if (action.attachmentName && clampStr(action.attachmentName, 160).length > 0) {
      payload.attachmentName = clampStr(action.attachmentName, 160);
    }
    if (action.decisionNote && clampStr(action.decisionNote, 500).length > 0) {
      payload.decisionNote = clampStr(action.decisionNote, 500);
    }
    if (action.reviewedBy && clampStr(action.reviewedBy, 120).length > 0) {
      payload.reviewedBy = clampStr(action.reviewedBy, 120);
    }
    if (
      action.lastNotificationMessage &&
      clampStr(action.lastNotificationMessage, 500).length > 0
    ) {
      payload.lastNotificationMessage = clampStr(action.lastNotificationMessage, 500);
    }
    if (action.lastNotifiedAt && clampStr(action.lastNotifiedAt, 48).length > 0) {
      payload.lastNotifiedAt = clampStr(action.lastNotifiedAt, 48);
    }
    return payload;
  };

  const pushStudentNotification = (
    action: AcademicActionState,
    title: string,
    message: string,
    senderLabel: string,
    timeStamp: string,
  ) => {
    const cleanTitle = clampStr(title, 180) || `تحديث الطلب ${action.id}`;
    const cleanMessage = clampStr(message, 500);
    setNotifications((prev) => [
      {
        id: `act-notif-${Date.now()}-${generateSecureHex(4)}`,
        title: cleanTitle,
        detail: cleanMessage,
        time: 'الآن',
        unread: true,
        targetScreen: ScreenId.AcademicActionsNotifications,
      },
      ...prev,
    ]);
    setStudentInboxMessages((prev) => [
      {
        id: `ACT-MSG-${action.id}-${Date.now()}`,
        sender: senderLabel,
        title: cleanTitle,
        body: cleanMessage,
        time: timeStamp,
        unread: true,
        actionId: action.id,
        studentId: action.studentId,
        statusTag: action.statusLabel,
      },
      ...prev,
    ]);
  };

  const submitAcademicAction = (action: Omit<AcademicActionState, 'id' | 'date'>): AcademicActionState | null => {
    if (!checkPermission([PortalRole.Student], 'course_register', 'تقديم إجراء أكاديمي')) {
      return null;
    }
    const prefix =
      action.category === 'withdrawal'
        ? 'WDR'
        : action.category === 'freeze'
          ? 'FRZ'
          : action.category === 'ic_exam'
            ? 'ICE'
            : 'ASG';
    const inferredSubType: AcademicActionSubType =
      action.subType ||
      (action.category === 'ic_exam'
        ? 'incomplete_ic'
        : action.category === 'freeze'
          ? 'freeze'
          : action.category === 'assignment'
            ? 'assignment'
            : action.title.includes('كلي') || action.title.includes('سحب ملف')
              ? 'total_withdrawal'
              : 'partial_withdrawal');
    const created: AcademicActionState = {
      studentId: 'LA-2025-1042',
      studentName: 'أحمد محمد السنوسي',
      programName: 'ماجستير هندسة البرمجيات',
      ...action,
      subType: inferredSubType,
      id: `${prefix}-2026-${114 + academicActions.length}`,
      date: formatDateOnly(new Date(), '/'),
    };
    setAcademicActions((prev) => [created, ...prev]);

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'academic_actions', sanitizeDocId(`${firebaseUser.uid}_${created.id}`));
      void setDoc(ref, {
        ...buildAcademicActionFirestorePayload(firebaseUser.uid, created),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction(
      `${created.studentName || 'أحمد محمد السنوسي'} (${created.studentId || 'LA-2025-1042'})`,
      'تعديل',
      `تسجيل إجراء أكاديمي (${created.id}): ${created.title}`,
    );
    return created;
  };

  const updateAcademicActionStatus = (
    actionId: string,
    status: 'pending' | 'under_review' | 'approved' | 'rejected',
    statusLabel: string,
    options?: {
      decisionNote?: string;
      actorLabel?: string;
      notifyStudent?: boolean;
      notificationTitle?: string;
      notificationMessage?: string;
    },
  ): AcademicActionState | null => {
    const activeRole = resolveEffectiveRole();
    const isFinalDecision = status === 'approved' || status === 'rejected';
    const allowedRolesForStatus: PortalRole[] = isFinalDecision
      ? [PortalRole.StudyExams]
      : [PortalRole.StudyExams, PortalRole.Department];
    const requiredGate: RbacGateId =
      activeRole === PortalRole.Department ? 'dept_enrollment_seal' : 'grades_exams_seal';

    if (
      !checkPermission(
        allowedRolesForStatus,
        requiredGate,
        isFinalDecision
          ? 'الاعتماد أو الرفض النهائي لإجراءات اللائحة 501 (مكتب الدراسة والامتحانات)'
          : 'تحديث مراجعة إجراءات اللائحة 501',
      )
    ) {
      return null;
    }

    const target = academicActions.find((a) => a.id === actionId);
    if (!target) return null;

    if (target.status === 'approved' || target.status === 'rejected') {
      showToast('تم إقفال هذا الإجراء نهائياً بعد البت فيه ولا يمكن تعديل حالته.');
      return null;
    }

    const actorLabel = clampStr(resolveActorLabel(options?.actorLabel || ''), 120);
    const boundedStatusLabel = clampStr(statusLabel, 80) || 'محدث';
    const boundedDecisionNote = options?.decisionNote
      ? clampStr(options.decisionNote, 500)
      : target.decisionNote;
    const shouldNotify = options?.notifyStudent ?? true;
    const timeStamp = formatDateTimeStamp().slice(0, 16);

    const defaultNotif = buildDefaultStudentNotification(
      target,
      status,
      boundedStatusLabel,
      boundedDecisionNote,
    );
    const notifTitle = options?.notificationTitle?.trim() || defaultNotif.title;
    const notifMessage = clampStr(
      options?.notificationMessage?.trim() || defaultNotif.message,
      500,
    );

    const updatedAction: AcademicActionState = {
      ...target,
      subType: target.subType || classifyAcademicAction(target) || target.subType,
      status,
      statusLabel: boundedStatusLabel,
      ...(boundedDecisionNote ? { decisionNote: boundedDecisionNote } : {}),
      reviewedBy: actorLabel,
      ...(shouldNotify
        ? {
            lastNotificationMessage: notifMessage,
            lastNotifiedAt: clampStr(timeStamp, 48),
          }
        : {}),
    };

    setAcademicActions((prev) => prev.map((a) => (a.id === actionId ? updatedAction : a)));

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'academic_actions', sanitizeDocId(`${firebaseUser.uid}_${actionId}`));
      void (async () => {
        try {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              ...buildAcademicActionFirestorePayload(firebaseUser.uid, updatedAction),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const existingStatus = String(snap.data().status || '');
            const canTransitionStatus =
              existingStatus !== 'approved' && existingStatus !== 'rejected';
            if (canTransitionStatus) {
              await updateDoc(ref, {
                status,
                statusLabel: boundedStatusLabel,
                ...(boundedDecisionNote ? { decisionNote: boundedDecisionNote } : {}),
                reviewedBy: actorLabel,
                ...(shouldNotify
                  ? {
                      lastNotificationMessage: notifMessage,
                      lastNotifiedAt: clampStr(timeStamp, 48),
                    }
                  : {}),
                updatedAt: serverTimestamp(),
              });
            } else if (shouldNotify) {
              await updateDoc(ref, {
                lastNotificationMessage: notifMessage,
                lastNotifiedAt: clampStr(timeStamp, 48),
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, ref.path);
        }
      })();
    }

    if (shouldNotify) {
      pushStudentNotification(updatedAction, notifTitle, notifMessage, actorLabel, timeStamp);
    }

    recordAuditAction(
      actorLabel,
      'اعتماد',
      `تحديث حالة الطلب (${actionId}) إلى "${boundedStatusLabel}"${
        shouldNotify ? ' مع إرسال إشعار للطالب' : ''
      }`,
    );
    showToast(
      `تم تحديث حالة الطلب ${actionId} إلى (${boundedStatusLabel})${
        shouldNotify ? ' وإرسال إشعار للطالب.' : '.'
      }`,
    );
    return updatedAction;
  };

  const sendStudentActionNotification = (
    actionId: string,
    title: string,
    message: string,
    actorLabel = '',
  ): AcademicActionState | null => {
    const activeRole = resolveEffectiveRole();
    const requiredGate: RbacGateId =
      activeRole === PortalRole.Department ? 'dept_enrollment_seal' : 'grades_exams_seal';
    if (
      !checkPermission(
        [PortalRole.StudyExams, PortalRole.Department],
        requiredGate,
        'إرسال إشعار رسمي للطالب حول إجراء 501',
      )
    ) {
      return null;
    }
    const target = academicActions.find((a) => a.id === actionId);
    if (!target) return null;
    const timeStamp = formatDateTimeStamp().slice(0, 16);
    const cleanActor = clampStr(resolveActorLabel(actorLabel), 120);
    const cleanMsg = clampStr(message, 500);
    const cleanTime = clampStr(timeStamp, 48);

    const updatedAction: AcademicActionState = {
      ...target,
      lastNotificationMessage: cleanMsg,
      lastNotifiedAt: cleanTime,
      reviewedBy: target.reviewedBy || cleanActor,
    };

    setAcademicActions((prev) => prev.map((a) => (a.id === actionId ? updatedAction : a)));

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'academic_actions', sanitizeDocId(`${firebaseUser.uid}_${actionId}`));
      void (async () => {
        try {
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              ...buildAcademicActionFirestorePayload(firebaseUser.uid, updatedAction),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(ref, {
              lastNotificationMessage: cleanMsg,
              lastNotifiedAt: cleanTime,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, ref.path);
        }
      })();
    }

    pushStudentNotification(updatedAction, title, cleanMsg, cleanActor, timeStamp);
    recordAuditAction(
      cleanActor,
      'تعديل',
      `إرسال إشعار للطالب (${target.studentName || target.studentId || target.id}) بشأن الطلب ${actionId}`,
    );
    showToast(`تم إرسال الإشعار للطالب (${target.studentName || target.id}) بنجاح.`);
    return updatedAction;
  };

  const markStudentMessageRead = (id: string) => {
    setStudentInboxMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, unread: false } : m)),
    );
  };

  const markAllStudentMessagesRead = () => {
    setStudentInboxMessages((prev) => prev.map((m) => ({ ...m, unread: false })));
  };

  const createSupportTicket = (
    subject: string,
    requester: string,
    priority: 'عالية' | 'متوسطة',
  ) => {
    const allowedTicketRoles = Object.values(PortalRole) as PortalRole[];
    const actorFallback = resolveActorLabel('');
    if (!checkPermission(allowedTicketRoles, undefined, 'فتح تذكرة دعم فني')) {
      return {
        id: 'TCK-ERR',
        subject: clampStr(subject, 200),
        requester: actorFallback,
        priority,
        status: 'open' as const,
        statusLabel: 'غير مصرح',
      };
    }
    const created: SupportTicketState = {
      id: `TCK-${8422 + supportTickets.length}`,
      subject: clampStr(subject, 200) || 'تذكرة دعم فني',
      requester: clampStr(requester || actorFallback, 120) || 'مستخدم البوابة',
      priority,
      status: 'open',
      statusLabel: 'مفتوحة',
    };
    setSupportTickets((prev) => [created, ...prev]);

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'support_tickets', sanitizeDocId(`${firebaseUser.uid}_${created.id}`));
      void setDoc(ref, {
        ownerId: firebaseUser.uid,
        ticketCode: created.id,
        subject: created.subject,
        requester: created.requester,
        priority: created.priority,
        status: created.status,
        statusLabel: created.statusLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.CREATE, ref.path));
    }
    recordAuditAction('', 'تعديل', `فتح تذكرة دعم فني ${created.id}: ${created.subject}`);
    showToast(`تم فتح تذكرة الدعم الفني رقم ${created.id}.`);
    return created;
  };

  const closeSupportTicket = (id: string) => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'إغلاق تذاكر الدعم الفني')) {
      return;
    }
    setSupportTickets((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: 'closed', statusLabel: 'مغلقة ومحلولة' } : t,
      ),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const ref = doc(db, 'support_tickets', sanitizeDocId(`${firebaseUser.uid}_${id}`));
      void getDoc(ref)
        .then((snap) => {
          if (snap.exists() && snap.data().status !== 'closed') {
            return updateDoc(ref, {
              status: 'closed',
              statusLabel: 'مغلقة ومحلولة',
              updatedAt: serverTimestamp(),
            });
          }
          return undefined;
        })
        .catch((error) => handleFirestoreError(error, OperationType.UPDATE, ref.path));
    }
    recordAuditAction('', 'اعتماد', `إغلاق وحل تذكرة الدعم ${id}`);
    showToast(`تم إغلاق وتوثيق حل التذكرة ${id} وإشعار صاحب الطلب.`);
  };

  const approveVpDecision = (decisionKey: string, actorLabel: string, detail: string) => {
    let allowed: PortalRole[] | null = null;
    let requiredGate: RbacGateId | undefined;

    if (decisionKey.startsWith('exam_sched_') || decisionKey.startsWith('appeal_')) {
      allowed = [PortalRole.StudyExams];
      requiredGate = 'grades_exams_seal';
    } else if (decisionKey.startsWith('grad_clearance_')) {
      allowed = [PortalRole.Registrar];
      requiredGate = 'alumni_qr_issue';
    } else if (decisionKey.startsWith('coord_')) {
      allowed = [PortalRole.Coordinator];
      requiredGate = 'curriculum_propose';
    } else if (decisionKey.startsWith('phd_defense_')) {
      allowed = [PortalRole.Department];
      requiredGate = 'defense_recommend_seal';
    } else if (decisionKey.startsWith('dept_')) {
      allowed = [PortalRole.Department];
      requiredGate = 'curriculum_approve';
    } else if (decisionKey.startsWith('school_rec_')) {
      allowed = [PortalRole.School];
      requiredGate = 'faculty_affairs';
    } else if (decisionKey.startsWith('school_curriculum_')) {
      allowed = [PortalRole.School];
      requiredGate = 'curriculum_approve';
    } else if (decisionKey.startsWith('acad_') || decisionKey.startsWith('promo_')) {
      allowed = [PortalRole.Leadership, PortalRole.FacultyAffairs];
      requiredGate = 'faculty_affairs';
    } else if (
      decisionKey.startsWith('vp_committee_') ||
      decisionKey === 'ahmed_defense' ||
      decisionKey === 'solar_grant' ||
      decisionKey === 'najla_pub'
    ) {
      allowed = [PortalRole.Leadership];
      requiredGate = 'defense_recommend_seal';
    } else if (
      decisionKey.startsWith('vp_curriculum_') ||
      decisionKey === 'cyber_plan' ||
      decisionKey === 'eng_results'
    ) {
      allowed = [PortalRole.Leadership];
      requiredGate = 'curriculum_approve';
    }

    if (!allowed) {
      showToast(`مفتاح القرار (${decisionKey}) غير معروف ومرفوض تلقائياً وفق ضوابط الأمان.`);
      return;
    }

    if (!checkPermission(allowed, requiredGate, 'الاعتماد الرسمي للقرار')) {
      return;
    }
    setVpDecisions((prev) => ({ ...prev, [decisionKey]: true }));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'vp_decision',
        decisionKey,
        'approved',
        detail,
      );
    }
    recordAuditAction(actorLabel, 'اعتماد', detail);
    if (decisionKey === 'appeal_salem') {
      recordAcademicActivity({
        category: 'grades_exams',
        settingKey: 'appeal_grade_adjustment',
        settingLabel: 'تعديل درجة بعد قرار لجنة الطعون',
        targetLabel: 'سالم فتحي الغرياني (LA-2025-1180) — MGT-610',
        previousValue: '75 / 100',
        newValue: '78 / 100 (+3 درجات)',
        summary: detail,
        actorOverride: actorLabel,
        sourceScreen: 'مكتب الدراسة والامتحانات',
      });
    }
    showToast(`تم الاعتماد والتوثيق الرسمي: ${detail}`);
  };

  const persistRbacMatrixDoc = async (
    nextMatrix: Record<PortalRole, Record<RbacGateId, boolean>>,
  ) => {
    if (isDemoSession || !firebaseUser || !firebaseUser.emailVerified) return;
    const ref = doc(db, 'rbac_config', 'default_matrix');
    try {
      const snap = await getDoc(ref);
      const actorStr = clampStr(
        firebaseUser.displayName || 'م. طارق الغرياني (SYS-ADM-01)',
        120,
      );
      const jsonStr = JSON.stringify(nextMatrix);
      if (jsonStr.length > 16000) return;
      if (!snap.exists()) {
        await setDoc(ref, {
          ownerId: firebaseUser.uid,
          matrixJson: jsonStr,
          updatedBy: actorStr,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          matrixJson: jsonStr,
          updatedBy: actorStr,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const toggleRbacGate = (role: PortalRole, gateId: RbacGateId) => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'تعديل مصفوفة الصلاحيات')) {
      return;
    }
    if (role === PortalRole.Admin) {
      showToast('دور مدير النظم مقفل وفق مبدأ الفصل بين المهام (حوكمة وأمان فقط).');
      return;
    }
    if (gateId === 'rbac_audit_admin') {
      showToast('بوابة إدارة الصلاحيات والتدقيق محصورة بدور مدير النظم ولا تُمنح للأدوار التشغيلية.');
      return;
    }
    const currentlyEnabled = Boolean(rbacMatrix[role]?.[gateId]);
    const nextVal = !currentlyEnabled;
    if (nextVal) {
      const sodCheck = checkRbacGateConflict(rbacMatrix, role, gateId, true);
      if (sodCheck.conflict) {
        const message = sodCheck.reason || 'تعارض صلاحيات يتجاوز مبدأ الفصل بين المهام (SoD).';
        showToast(message);
        recordAuditAction(
          '',
          'صلاحية',
          `منع تعارض صلاحيات (SoD): رفض منح (${gateId}) لدور ${role} — ${message}`,
        );
        return;
      }
    }
    setRbacMatrix((prev) => {
      const next = {
        ...prev,
        [role]: {
          ...prev[role],
          [gateId]: nextVal,
        },
      };
      recordAuditAction(
        '',
        'صلاحية',
        `${nextVal ? 'منح' : 'سحب'} صلاحية (${gateId}) لدور ${role} في مصفوفة RBAC`,
      );
      recordAcademicActivity({
        category: 'rbac_policy',
        settingKey: `rbac_${role}_${gateId}`,
        settingLabel: `صلاحية البوابة (${gateId})`,
        targetLabel: `الدور الوظيفي: ${role}`,
        previousValue: currentlyEnabled ? 'مخوّل' : 'محظور',
        newValue: nextVal ? 'مخوّل' : 'محظور',
        summary: `${nextVal ? 'تفعيل' : 'إيقاف'} بوابة (${gateId}) للدور (${role}) في مصفوفة الحوكمة`,
        sourceScreen: 'حوكمة دورة الحياة والمحرك',
      });
      return next;
    });
  };

  const resetRbacMatrix = () => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'استعادة مصفوفة الصلاحيات')) {
      return;
    }
    setRbacMatrix(INITIAL_RBAC_MATRIX);
    void persistRbacMatrixDoc(INITIAL_RBAC_MATRIX);
    recordAuditAction(
      '',
      'صلاحية',
      'استعادة مصفوفة الصلاحيات الافتراضية المعتمدة للائحة 501',
    );
    recordAcademicActivity({
      category: 'rbac_policy',
      settingKey: 'rbac_reset',
      settingLabel: 'استعادة مصفوفة الصلاحيات القياسية (501)',
      targetLabel: 'جميع الأدوار الوظيفية',
      previousValue: 'إعدادات مخصصة',
      newValue: 'المصفوفة القياسية (501)',
      summary: 'استعادة مصفوفة الصلاحيات الافتراضية للائحة 501 وحفظها سحابياً',
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    showToast('تمت استعادة وحفظ مصفوفة الصلاحيات القياسية للائحة 501.');
  };

  const saveRbacMatrix = async () => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'حفظ مصفوفة الصلاحيات')) {
      return;
    }
    const violations = auditRbacMatrixConflicts(rbacMatrix);
    if (violations.length > 0) {
      showToast(`تعذر الحفظ لوجود ${violations.length} تعارض في فصل المهام (SoD): ${violations[0].reason}`);
      return;
    }
    await persistRbacMatrixDoc(rbacMatrix);
    recordAuditAction(
      '',
      'صلاحية',
      'اعتماد وحفظ مصفوفة الصلاحيات (RBAC) سحابياً لكافة الأدوار (0 تعارضات SoD)',
    );
    recordAcademicActivity({
      category: 'rbac_policy',
      settingKey: 'rbac_save',
      settingLabel: 'اعتماد وحفظ مصفوفة الصلاحيات (RBAC)',
      targetLabel: 'كافة بوابات الحوكمة',
      previousValue: 'مسودة قيد المراجعة',
      newValue: 'معتمدة سحابياً (0 تعارضات SoD)',
      summary: 'حفظ وتوثيق مصفوفة الصلاحيات (RBAC) سحابياً بعد اجتياز فحص فصل المهام',
      sourceScreen: 'إدارة المستخدمين والصلاحيات',
    });
    showToast('تم اعتماد وحفظ مصفوفة الصلاحيات سحابياً بعد التحقق من خلوها من التعارضات.');
  };

  const formatNowStamp = (): string => formatDateTimeStamp();

  const applyLifecycleEvaluation = (
    reasonLabel: string,
    options?: { forceRun?: boolean; notifyOnTransition?: boolean },
  ): number => {
    if (!autoLifecycleTriggersEnabled && !options?.forceRun) {
      return 0;
    }
    const stamp = formatNowStamp();
    const evaluated = evaluateStudentLifecycleCards({
      rules: lifecycleTriggerRules,
      engineConfig: academicEngineConfig,
      customRules: customAcademicRules,
      departmentStudentFiles,
      gradeRows,
      deptGradeSheets,
      supervisedStudents,
      academicActions,
      alumniCandidates: liveAlumniCandidates,
      committeeProposals,
      vpDecisions,
      smartCards,
      timestampLabel: stamp,
    });

    const nextSignature = evaluated
      .map(
        (c) =>
          `${c.studentId}:${c.currentStage}:${c.warningsCount}:${c.lastTriggeredRuleId || ''}:${c.lastTriggerReason}`,
      )
      .join('|');
    if (
      lifecycleStageSnapshotRef.current &&
      lastLifecycleSignatureRef.current === nextSignature &&
      !options?.forceRun
    ) {
      return 0;
    }
    lastLifecycleSignatureRef.current = nextSignature;

    if (!lifecycleStageSnapshotRef.current) {
      const baseline: Record<string, AcademicLifecycleStageId> = {};
      evaluated.forEach((card) => {
        baseline[card.studentId] = card.currentStage;
      });
      lifecycleStageSnapshotRef.current = baseline;
      setStudentLifecycleCards(evaluated);
      setLifecycleLastRunAt(stamp);
      return 0;
    }

    const prevMap = lifecycleStageSnapshotRef.current;
    const transitions: StudentLifecycleTransitionEvent[] = [];
    const nextSnapshot: Record<string, AcademicLifecycleStageId> = { ...prevMap };

    const enriched = evaluated.map((card) => {
      const prevStage = prevMap[card.studentId];
      nextSnapshot[card.studentId] = card.currentStage;
      if (prevStage && prevStage !== card.currentStage) {
        lifecycleHistoryCounterRef.current += 1;
        const ruleObj = lifecycleTriggerRules.find((r) => r.id === card.lastTriggeredRuleId);
        const customObj = customAcademicRules.find((r) => r.id === card.lastTriggeredRuleId);
        const resolvedRuleName =
          card.lastTriggeredRuleId === 'RULE_MAX_WARNINGS_HOLD'
            ? 'تجاوز الحد المسموح به للإنذارات الأكاديمية'
            : customObj?.name || ruleObj?.name || 'إعادة تقييم المسار وفق الضوابط المعتمدة';
        const triggeringCourses = card.examSummaries
          .slice(0, 3)
          .map((e) => `${e.courseCode} (${e.letter === 'IC' ? 'IC' : `${e.score}%`})`);
        transitions.push({
          id: `TRG-${Date.now()}-${lifecycleHistoryCounterRef.current}`,
          studentId: card.studentId,
          studentName: card.studentName,
          fromStage: prevStage,
          toStage: card.currentStage,
          ruleId: card.lastTriggeredRuleId || 'MANUAL_RECHECK',
          ruleName: resolvedRuleName,
          triggerReason: card.lastTriggerReason,
          triggeringCourses,
          timestamp: stamp,
          automated: !options?.forceRun,
        });
        return { ...card, previousStage: prevStage };
      }
      return card;
    });

    lifecycleStageSnapshotRef.current = nextSnapshot;
    setStudentLifecycleCards(enriched);
    setLifecycleLastRunAt(stamp);

    if (transitions.length > 0) {
      setLifecycleTransitionHistory((prev) => [...transitions, ...prev].slice(0, 60));

      const stageTitleMap = new Map(LIFECYCLE_STAGES.map((s) => [s.id, s.shortLabel]));
      const decisionBatch: Array<{
        decisionType: AcademicDecisionType;
        targetId: string;
        statusValue: string;
        note?: string;
      }> = [];
      transitions.forEach((tr) => {
        const fromTitle = stageTitleMap.get(tr.fromStage) || tr.fromStage;
        const toTitle = stageTitleMap.get(tr.toStage) || tr.toStage;
        const auditType: 'اعتماد' | 'تعديل' =
          tr.toStage === 'academic_review_hold' ? 'تعديل' : 'اعتماد';
        recordAuditAction(
          'محرك الحوكمة التلقائي (AUTO-501)',
          auditType,
          `نقل تلقائي لبطاقة ${tr.studentName} (${tr.studentId}) من «${fromTitle}» إلى «${toTitle}» — ${tr.triggerReason}`,
        );
        if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
          decisionBatch.push({
            decisionType: 'lifecycle_stage',
            targetId: tr.studentId,
            statusValue: tr.toStage,
            note: `${reasonLabel}: ${tr.triggerReason}`,
          });
        }
      });
      if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && decisionBatch.length > 0) {
        void persistAcademicDecisionBatch(firebaseUser.uid, decisionBatch);
      }

      if (options?.notifyOnTransition !== false) {
        const first = transitions[0];
        const firstTo = stageTitleMap.get(first.toStage) || first.toStage;
        setNotifications((prev) => [
          {
            id: `lifecycle-auto-${Date.now()}`,
            title:
              transitions.length === 1
                ? `انتقال تلقائي لحالة الطالب ${first.studentName}`
                : `تم تحريك ${transitions.length} بطاقات حالة طلاب تلقائياً`,
            detail:
              transitions.length === 1
                ? `انتقل إلى مرحلة «${firstTo}» — ${first.triggerReason}`
                : `أول انتقال: ${first.studentName} ← «${firstTo}» (${first.ruleName})`,
            time: 'الآن',
            unread: true,
            targetScreen: ScreenId.SystemLifecycleGovernance,
          },
          ...prev,
        ]);
      }
    }

    return transitions.length;
  };

  useEffect(() => {
    const moved = applyLifecycleEvaluation('تحديث تلقائي عند تغيّر الدرجات أو الضوابط المعتمدة');
    if (moved > 0) {
      showToast(
        moved === 1
          ? 'تم تحريك بطاقة حالة طالب تلقائياً بعد تحديث القواعد أو الدرجات المعتمدة.'
          : `تم تحريك ${moved} بطاقات حالة طلاب تلقائياً بناءً على الضوابط والدرجات المقفلة.`,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoLifecycleTriggersEnabled,
    lifecycleTriggerRules,
    academicEngineConfig,
    customAcademicRules,
    deptGradeSheets,
    gradeRows,
    supervisedStudents,
    academicActions,
    vpDecisions,
    libraryDeposited,
    tuitionPaid,
    thesisProgress,
    committeeProposals,
    alumniCandidates,
    smartCards,
  ]);

  const checkEngineAdminOrLeadership = (actionLabel: string): boolean => {
    const activeRole = resolveEffectiveRole();
    const requiredGate: RbacGateId | undefined =
      activeRole === PortalRole.Admin ? 'rbac_audit_admin' : 'defense_recommend_seal';
    return checkPermission([PortalRole.Admin, PortalRole.Leadership], requiredGate, actionLabel);
  };

  const persistAcademicEnginePolicyDoc = async (
    nextConfig: AcademicEngineConfig,
    nextAutoEnabled: boolean,
  ) => {
    if (isDemoSession || !firebaseUser || !firebaseUser.emailVerified) return;
    const ref = doc(db, 'academic_engine_policies', 'default_policy');
    try {
      const snap = await getDoc(ref);
      const actorStr = clampStr(resolveActorLabel('إدارة النظم (SYS-ADM-01)'), 120);
      const payloadFields = {
        autoTriggersEnabled: Boolean(nextAutoEnabled),
        maxAllowedWarnings: Math.max(0, Math.min(10, Math.round(nextConfig.maxAllowedWarnings))),
        warningGpaThreshold: Math.max(1, Math.min(4, Number(nextConfig.warningGpaThreshold.toFixed(2)))),
        minPassScore: Math.max(50, Math.min(95, Math.round(nextConfig.minPassScore))),
        minGpa: Math.max(1.5, Math.min(4, Number(nextConfig.minGpa.toFixed(2)))),
        minCreditsForResearch: Math.max(3, Math.min(48, Math.round(nextConfig.minCreditsForResearch))),
        minResearchProgressForResearch: Math.max(
          20,
          Math.min(100, Math.round(nextConfig.minResearchProgressForResearch)),
        ),
        minPhdResearchProgress: Math.max(
          20,
          Math.min(100, Math.round(nextConfig.minPhdResearchProgress)),
        ),
        minThesisProgressForDefense: Math.max(
          50,
          Math.min(100, Math.round(nextConfig.minThesisProgressForDefense)),
        ),
        updatedBy: actorStr,
      };
      if (!snap.exists()) {
        await setDoc(ref, {
          ownerId: firebaseUser.uid,
          ...payloadFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...payloadFields,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const schedulePersistAcademicEnginePolicy = (
    nextConfig: AcademicEngineConfig,
    nextAutoEnabled: boolean,
  ) => {
    if (enginePolicyWriteTimerRef.current !== null) {
      window.clearTimeout(enginePolicyWriteTimerRef.current);
    }
    enginePolicyWriteTimerRef.current = window.setTimeout(() => {
      enginePolicyWriteTimerRef.current = null;
      void persistAcademicEnginePolicyDoc(nextConfig, nextAutoEnabled);
    }, 650);
  };

  const setAutoLifecycleTriggersEnabled = (enabled: boolean) => {
    if (!checkEngineAdminOrLeadership('تفعيل أو إيقاف محرك المحفزات التلقائي')) {
      return;
    }
    const prevEnabled = autoLifecycleTriggersEnabled;
    setAutoLifecycleTriggersEnabledState(enabled);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'trigger_rule',
        'engine_active',
        enabled ? 'enabled' : 'disabled',
        'حالة تشغيل محرك نقل بطاقات الطلبة التلقائي',
      );
      void persistAcademicEnginePolicyDoc(academicEngineConfig, enabled);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'صلاحية',
      `${enabled ? 'تشغيل وتفعيل' : 'إيقاف مؤقت'} محرك المحفزات التلقائي لحالات الطلبة`,
    );
    if (prevEnabled !== enabled) {
      recordAcademicActivity({
        category: 'engine_parameters',
        settingKey: 'auto_triggers_enabled',
        settingLabel: 'حالة تشغيل المحرك التلقائي',
        targetLabel: 'محرك الترحيل التلقائي (501)',
        previousValue: prevEnabled ? 'مفعّل تلقائياً' : 'متوقف مؤقتاً',
        newValue: enabled ? 'مفعّل تلقائياً' : 'متوقف مؤقتاً',
        summary: `${enabled ? 'تفعيل وتشغيل' : 'إيقاف مؤقت'} التقييم والانتقال التلقائي لبطاقات حالات الطلبة`,
        sourceScreen: 'حوكمة دورة الحياة والمحرك',
      });
    }
    showToast(
      enabled
        ? 'تم تفعيل محرك الانتقال التلقائي لبطاقات حالات الطلبة.'
        : 'تم إيقاف التحريك التلقائي مؤقتاً مع إبقاء الفحص اليدوي متاحاً.',
    );
  };

  const toggleLifecycleTriggerRule = (ruleId: LifecycleTriggerRuleId) => {
    if (!checkEngineAdminOrLeadership('تعديل قواعد محفزات دورة الحياة')) {
      return;
    }
    const target = lifecycleTriggerRules.find((r) => r.id === ruleId);
    if (!target) return;
    const nextEnabled = !target.enabled;
    setLifecycleTriggerRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: nextEnabled } : r)),
    );
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistAcademicDecision(
        firebaseUser.uid,
        'trigger_rule',
        ruleId,
        nextEnabled ? 'enabled' : 'disabled',
        target.name,
      );
    }
    recordAuditAction(
      resolveActorLabel(''),
      'صلاحية',
      `${nextEnabled ? 'تفعيل' : 'تعطيل'} قاعدة التحفيز التلقائي (${target.name})`,
    );
    recordAcademicActivity({
      category: 'engine_parameters',
      settingKey: `rule_toggle_${ruleId}`,
      settingLabel: 'تفعيل / تعطيل قاعدة قياسية',
      targetLabel: `${ruleId} — ${target.name}`,
      previousValue: target.enabled ? 'مفعّلة' : 'معطلة',
      newValue: nextEnabled ? 'مفعّلة' : 'معطلة',
      summary: `${nextEnabled ? 'تفعيل' : 'تعطيل'} قاعدة "${target.name}" في المحرك الأكاديمي`,
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    showToast(`تم ${nextEnabled ? 'تفعيل' : 'تعطيل'} قاعدة "${target.name}".`);
  };

  const updateLifecycleRuleThreshold = (
    ruleId: LifecycleTriggerRuleId,
    updates: Partial<
      Pick<
        LifecycleTriggerRule,
        | 'minPassScore'
        | 'minGpa'
        | 'minCreditsForResearch'
        | 'minResearchProgressForResearch'
        | 'minThesisProgressForDefense'
      >
    >,
  ) => {
    if (!checkEngineAdminOrLeadership('ضبط عتبات محفزات الانتقال')) {
      return;
    }
    const current = lifecycleTriggerRules.find((r) => r.id === ruleId);
    const merged = current ? { ...current, ...updates } : undefined;
    setLifecycleTriggerRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, ...updates } : r)),
    );

    const nextConfig: AcademicEngineConfig = {
      ...academicEngineConfig,
      ...(typeof updates.minPassScore === 'number' ? { minPassScore: updates.minPassScore } : {}),
      ...(typeof updates.minGpa === 'number' ? { minGpa: updates.minGpa } : {}),
      ...(typeof updates.minCreditsForResearch === 'number'
        ? { minCreditsForResearch: updates.minCreditsForResearch }
        : {}),
      ...(typeof updates.minResearchProgressForResearch === 'number'
        ? { minResearchProgressForResearch: updates.minResearchProgressForResearch }
        : {}),
      ...(typeof updates.minThesisProgressForDefense === 'number'
        ? { minThesisProgressForDefense: updates.minThesisProgressForDefense }
        : {}),
    };
    const prevConfigSnapshot = { ...academicEngineConfig };
    setAcademicEngineConfig(nextConfig);
    scheduleEngineConfigDiffLogs(
      prevConfigSnapshot,
      nextConfig,
      current ? `${ruleId} — ${current.name}` : `قاعدة المحرك (${ruleId})`,
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified && merged) {
      const compactThresholds = JSON.stringify({
        p: merged.minPassScore,
        g: merged.minGpa,
        c: merged.minCreditsForResearch,
        r: merged.minResearchProgressForResearch,
        d: merged.minThesisProgressForDefense,
      });
      void persistAcademicDecision(
        firebaseUser.uid,
        'trigger_rule',
        `${ruleId}_thresholds`,
        'custom_thresholds',
        compactThresholds,
      );
      schedulePersistAcademicEnginePolicy(nextConfig, autoLifecycleTriggersEnabled);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'تعديل',
      `تحديث معايير وعتبات قاعدة المحرك الأكاديمي (${ruleId})`,
    );
    showToast('تم تحديث عتبات القاعدة وإعادة تقييم بطاقات الطلبة تلقائياً.');
  };

  const updateAcademicEngineConfig = (updates: Partial<AcademicEngineConfig>) => {
    if (!checkEngineAdminOrLeadership('تعديل عتبات المحرك الأكاديمي وحدّ الإنذارات')) {
      return;
    }
    const prevConfigSnapshot = { ...academicEngineConfig };
    const nextConfig: AcademicEngineConfig = {
      maxAllowedWarnings: Math.max(
        0,
        Math.min(10, Math.round(updates.maxAllowedWarnings ?? academicEngineConfig.maxAllowedWarnings)),
      ),
      warningGpaThreshold: Math.max(
        1,
        Math.min(
          4,
          Number((updates.warningGpaThreshold ?? academicEngineConfig.warningGpaThreshold).toFixed(2)),
        ),
      ),
      minPassScore: Math.max(
        50,
        Math.min(95, Math.round(updates.minPassScore ?? academicEngineConfig.minPassScore)),
      ),
      minGpa: Math.max(
        1.5,
        Math.min(4, Number((updates.minGpa ?? academicEngineConfig.minGpa).toFixed(2))),
      ),
      minCreditsForResearch: Math.max(
        3,
        Math.min(48, Math.round(updates.minCreditsForResearch ?? academicEngineConfig.minCreditsForResearch)),
      ),
      minResearchProgressForResearch: Math.max(
        20,
        Math.min(
          100,
          Math.round(
            updates.minResearchProgressForResearch ??
              academicEngineConfig.minResearchProgressForResearch,
          ),
        ),
      ),
      minPhdResearchProgress: Math.max(
        20,
        Math.min(
          100,
          Math.round(updates.minPhdResearchProgress ?? academicEngineConfig.minPhdResearchProgress),
        ),
      ),
      minThesisProgressForDefense: Math.max(
        50,
        Math.min(
          100,
          Math.round(
            updates.minThesisProgressForDefense ?? academicEngineConfig.minThesisProgressForDefense,
          ),
        ),
      ),
    };

    setAcademicEngineConfig(nextConfig);
    setLifecycleTriggerRules((prev) =>
      prev.map((r) => ({
        ...r,
        minPassScore: nextConfig.minPassScore,
        minGpa: nextConfig.minGpa,
        minCreditsForResearch: nextConfig.minCreditsForResearch,
        minResearchProgressForResearch: nextConfig.minResearchProgressForResearch,
        minThesisProgressForDefense: nextConfig.minThesisProgressForDefense,
      })),
    );

    scheduleEngineConfigDiffLogs(
      prevConfigSnapshot,
      nextConfig,
      'سياسة المحرك الأكاديمي (اللائحة 501)',
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      schedulePersistAcademicEnginePolicy(nextConfig, autoLifecycleTriggersEnabled);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'تعديل',
      `تحديث سياسة المحرك الأكاديمي: حد الإنذارات ${nextConfig.maxAllowedWarnings}، عتبة الإنذار ${nextConfig.warningGpaThreshold.toFixed(2)}، النجاح ${nextConfig.minPassScore}%، الترقية GPA ${nextConfig.minGpa.toFixed(2)}`,
    );
    showToast('تم تحديث إعدادات المحرك الأكاديمي والعتبات وحدّ الإنذارات وتطبيقها فوراً.');
  };

  const addCustomAcademicRule = (
    ruleInput: Omit<CustomAcademicRule, 'id'>,
  ): CustomAcademicRule | null => {
    if (!checkEngineAdminOrLeadership('إضافة شرط إضافي للمحرك الأكاديمي')) {
      return null;
    }
    const cleanName = clampStr(ruleInput.name.trim(), 140);
    if (cleanName.length < 2) {
      showToast('يرجى إدخال اسم واضح للشرط الإضافي (حرفان على الأقل).');
      return null;
    }
    const cleanReg = clampStr((ruleInput.regulationRef || 'ضابط إضافي — إدارة النظم').trim(), 120);
    const cleanDesc = ruleInput.description ? clampStr(ruleInput.description.trim(), 240) : undefined;
    const ruleId = `CUST-${Date.now().toString().slice(-6)}`;
    const newRule: CustomAcademicRule = {
      id: ruleId,
      name: cleanName,
      enabled: ruleInput.enabled ?? true,
      priority: Math.max(1, Math.min(10, Math.round(ruleInput.priority || 1))),
      metric: ruleInput.metric,
      operator: ruleInput.operator,
      threshold: Math.max(0, Math.min(100, Number(ruleInput.threshold))),
      programScope: ruleInput.programScope || 'all',
      targetStage: ruleInput.targetStage,
      regulationRef: cleanReg.length >= 2 ? cleanReg : 'ضابط إضافي',
      ...(cleanDesc ? { description: cleanDesc } : {}),
    };

    setCustomAcademicRules((prev) => [...prev, newRule].sort((a, b) => a.priority - b.priority));

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const uid = firebaseUser.uid;
      const docId = sanitizeDocId(`${uid}_${ruleId}`);
      customRuleDocIdMapRef.current.set(ruleId, docId);
      const ref = doc(db, 'academic_custom_rules', docId);
      void setDoc(ref, {
        ownerId: uid,
        ruleCode: ruleId,
        name: newRule.name,
        enabled: newRule.enabled,
        priority: newRule.priority,
        metric: newRule.metric,
        operator: newRule.operator,
        threshold: newRule.threshold,
        programScope: newRule.programScope,
        targetStage: newRule.targetStage,
        regulationRef: newRule.regulationRef,
        ...(newRule.description ? { description: newRule.description } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.WRITE, ref.path));
    }

    recordAuditAction(
      resolveActorLabel(''),
      'اعتماد',
      `إضافة شرط إضافي للمحرك الأكاديمي (${newRule.name} — أولوية ${newRule.priority})`,
    );
    recordAcademicActivity({
      category: 'custom_rules',
      settingKey: `custom_add_${newRule.id}`,
      settingLabel: 'إضافة شرط أكاديمي إضافي',
      targetLabel: `${newRule.id} — ${newRule.name}`,
      previousValue: 'غير موجود',
      newValue: `${newRule.metric} ${newRule.operator} ${newRule.threshold} ← ${newRule.targetStage}`,
      summary: `إدراج الشرط الإضافي "${newRule.name}" بأولوية ${newRule.priority} (${newRule.regulationRef})`,
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    showToast(`تمت إضافة الشرط الإضافي "${newRule.name}" وتفعيله في المحرك الأكاديمي.`);
    return newRule;
  };

  const updateCustomAcademicRule = (
    ruleId: string,
    updates: Partial<Omit<CustomAcademicRule, 'id'>>,
  ) => {
    if (!checkEngineAdminOrLeadership('تعديل شرط إضافي في المحرك الأكاديمي')) {
      return;
    }
    const existing = customAcademicRules.find((r) => r.id === ruleId);
    if (!existing) return;
    const merged: CustomAcademicRule = {
      ...existing,
      ...updates,
      name: clampStr((updates.name ?? existing.name).trim(), 140) || existing.name,
      priority: Math.max(1, Math.min(10, Math.round(updates.priority ?? existing.priority))),
      threshold: Math.max(0, Math.min(100, Number(updates.threshold ?? existing.threshold))),
      regulationRef:
        clampStr((updates.regulationRef ?? existing.regulationRef).trim(), 120) ||
        existing.regulationRef,
      description:
        updates.description !== undefined
          ? clampStr(updates.description.trim(), 240) || undefined
          : existing.description,
    };

    setCustomAcademicRules((prev) =>
      prev.map((r) => (r.id === ruleId ? merged : r)).sort((a, b) => a.priority - b.priority),
    );

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const uid = firebaseUser.uid;
      const docId = customRuleDocIdMapRef.current.get(ruleId) || sanitizeDocId(`${uid}_${ruleId}`);
      const ref = doc(db, 'academic_custom_rules', docId);
      void updateDoc(ref, {
        name: merged.name,
        enabled: merged.enabled,
        priority: merged.priority,
        metric: merged.metric,
        operator: merged.operator,
        threshold: merged.threshold,
        programScope: merged.programScope,
        targetStage: merged.targetStage,
        regulationRef: merged.regulationRef,
        ...(merged.description ? { description: merged.description } : {}),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.WRITE, ref.path));
    }

    const isThresholdOnlyEdit =
      updates.threshold !== undefined &&
      Object.keys(updates).every((k) => k === 'threshold');
    if (isThresholdOnlyEdit) {
      if (!customRuleThresholdBaselineRef.current.has(ruleId)) {
        customRuleThresholdBaselineRef.current.set(ruleId, existing.threshold);
      }
      const prevTimer = customRuleThresholdTimerRef.current.get(ruleId);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      const nextThresh = merged.threshold;
      const timerId = window.setTimeout(() => {
        customRuleThresholdTimerRef.current.delete(ruleId);
        const baselineThresh = customRuleThresholdBaselineRef.current.get(ruleId);
        customRuleThresholdBaselineRef.current.delete(ruleId);
        if (baselineThresh === undefined || baselineThresh === nextThresh) return;
        recordAcademicActivity({
          category: 'custom_rules',
          settingKey: `custom_threshold_${ruleId}`,
          settingLabel: 'تعديل عتبة شرط إضافي',
          targetLabel: `${ruleId} — ${merged.name}`,
          previousValue: String(baselineThresh),
          newValue: String(nextThresh),
          summary: `تعديل عتبة الشرط "${merged.name}" من ${baselineThresh} إلى ${nextThresh}`,
          sourceScreen: 'حوكمة دورة الحياة والمحرك',
        });
      }, 900);
      customRuleThresholdTimerRef.current.set(ruleId, timerId);
    } else if (existing.enabled !== merged.enabled && Object.keys(updates).length === 1) {
      recordAcademicActivity({
        category: 'custom_rules',
        settingKey: `custom_toggle_${ruleId}`,
        settingLabel: 'تفعيل / تعطيل شرط إضافي',
        targetLabel: `${ruleId} — ${merged.name}`,
        previousValue: existing.enabled ? 'مفعّل' : 'معطل',
        newValue: merged.enabled ? 'مفعّل' : 'معطل',
        summary: `${merged.enabled ? 'تفعيل' : 'تعطيل'} الشرط الإضافي "${merged.name}"`,
        sourceScreen: 'حوكمة دورة الحياة والمحرك',
      });
    } else {
      recordAcademicActivity({
        category: 'custom_rules',
        settingKey: `custom_update_${ruleId}`,
        settingLabel: 'تعديل صياغة شرط إضافي',
        targetLabel: `${ruleId} — ${merged.name}`,
        previousValue: `${existing.metric} ${existing.operator} ${existing.threshold} (أولوية ${existing.priority})`,
        newValue: `${merged.metric} ${merged.operator} ${merged.threshold} (أولوية ${merged.priority})`,
        summary: `تحديث إعدادات الشرط الإضافي "${merged.name}"`,
        sourceScreen: 'حوكمة دورة الحياة والمحرك',
      });
    }

    recordAuditAction(
      resolveActorLabel(''),
      'تعديل',
      `تحديث الشرط الإضافي في المحرك الأكاديمي (${merged.name})`,
    );
    showToast(`تم تحديث الشرط "${merged.name}".`);
  };

  const toggleCustomAcademicRule = (ruleId: string) => {
    const existing = customAcademicRules.find((r) => r.id === ruleId);
    if (!existing) return;
    updateCustomAcademicRule(ruleId, { enabled: !existing.enabled });
  };

  const deleteCustomAcademicRule = (ruleId: string) => {
    if (!checkEngineAdminOrLeadership('حذف شرط إضافي من المحرك الأكاديمي')) {
      return;
    }
    const existing = customAcademicRules.find((r) => r.id === ruleId);
    if (!existing) return;

    setCustomAcademicRules((prev) => prev.filter((r) => r.id !== ruleId));

    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const uid = firebaseUser.uid;
      const docId = customRuleDocIdMapRef.current.get(ruleId) || sanitizeDocId(`${uid}_${ruleId}`);
      const ref = doc(db, 'academic_custom_rules', docId);
      void deleteDoc(ref).catch((err) => handleFirestoreError(err, OperationType.DELETE, ref.path));
      customRuleDocIdMapRef.current.delete(ruleId);
    }

    recordAuditAction(
      resolveActorLabel(''),
      'تعديل',
      `حذف الشرط الإضافي (${existing.name}) من المحرك الأكاديمي`,
    );
    recordAcademicActivity({
      category: 'custom_rules',
      settingKey: `custom_delete_${ruleId}`,
      settingLabel: 'حذف شرط إضافي',
      targetLabel: `${ruleId} — ${existing.name}`,
      previousValue: `${existing.metric} ${existing.operator} ${existing.threshold}`,
      newValue: 'محذوف',
      summary: `حذف الشرط الإضافي "${existing.name}" من المحرك الأكاديمي`,
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    showToast(`تم حذف الشرط الإضافي "${existing.name}".`);
  };

  const resetLifecycleTriggerRules = () => {
    if (!checkEngineAdminOrLeadership('استعادة قواعد المحفزات القياسية')) {
      return;
    }
    const prevSnapshot = `${academicEngineConfig.maxAllowedWarnings} إنذار · GPA ${academicEngineConfig.warningGpaThreshold.toFixed(2)} · نجاح ${academicEngineConfig.minPassScore}%`;
    setLifecycleTriggerRules(INITIAL_LIFECYCLE_TRIGGER_RULES);
    setAcademicEngineConfig(INITIAL_ACADEMIC_ENGINE_CONFIG);
    setAutoLifecycleTriggersEnabledState(true);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      const resetBatch: Array<{
        decisionType: AcademicDecisionType;
        targetId: string;
        statusValue: string;
        note?: string;
      }> = [
        {
          decisionType: 'trigger_rule',
          targetId: 'engine_active',
          statusValue: 'enabled',
        },
        ...INITIAL_LIFECYCLE_TRIGGER_RULES.map((rule) => ({
          decisionType: 'trigger_rule' as const,
          targetId: rule.id,
          statusValue: 'enabled',
          note: rule.name,
        })),
      ];
      void persistAcademicDecisionBatch(firebaseUser.uid, resetBatch);
      void persistAcademicEnginePolicyDoc(INITIAL_ACADEMIC_ENGINE_CONFIG, true);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'صلاحية',
      'استعادة قواعد وعتبات وحدّ إنذارات المحرك الأكاديمي الافتراضية للائحة 501',
    );
    recordAcademicActivity({
      category: 'warnings_thresholds',
      settingKey: 'reset_engine_defaults',
      settingLabel: 'استعادة القيم القياسية للائحة 501',
      targetLabel: 'المحرك الأكاديمي والعتبات',
      previousValue: prevSnapshot,
      newValue: `${INITIAL_ACADEMIC_ENGINE_CONFIG.maxAllowedWarnings} إنذار · GPA ${INITIAL_ACADEMIC_ENGINE_CONFIG.warningGpaThreshold.toFixed(2)} · نجاح ${INITIAL_ACADEMIC_ENGINE_CONFIG.minPassScore}%`,
      summary: 'استعادة كافة عتبات المحرك وحدّ الإنذارات والقواعد القياسية للائحة 501',
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    showToast('تمت استعادة القواعد والعتبات القياسية لمحرك دورة حياة الطلبة.');
  };

  const runLifecycleTriggerScan = (manualTriggerLabel = 'فحص حوكمة يدوي'): number => {
    if (
      !checkPermission(
        [
          PortalRole.Admin,
          PortalRole.Leadership,
          PortalRole.StudyExams,
          PortalRole.Department,
          PortalRole.Registrar,
        ],
        undefined,
        'تشغيل فحص محرك دورة الحياة',
      )
    ) {
      return 0;
    }
    const moved = applyLifecycleEvaluation(manualTriggerLabel, {
      forceRun: true,
      notifyOnTransition: true,
    });
    recordAcademicActivity({
      category: 'lifecycle_scan',
      settingKey: 'manual_lifecycle_scan',
      settingLabel: 'تشغيل فحص محرك دورة الحياة',
      targetLabel: manualTriggerLabel,
      previousValue: `${studentLifecycleCards.length} بطاقات مرصودة`,
      newValue: moved > 0 ? `انتقال ${moved} بطاقة` : 'تطابق كامل (0 انتقالات)',
      summary:
        moved > 0
          ? `فحص يدوي للمحرك أدى إلى نقل ${moved} بطاقة طالب إلى مراحلها المستحقة`
          : 'فحص يدوي للمحرك: جميع بطاقات الطلبة مطابقة حالياً للدرجات والعتبات المعتمدة',
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    if (moved > 0) {
      showToast(`اكتمل الفحص التلقائي: تم نقل ${moved} بطاقات حالة طلبة إلى مراحلها المستحقة.`);
    } else {
      showToast('اكتمل فحص المحفزات: جميع بطاقات الطلبة في مراحلها المطابقة للدرجات المقفلة.');
    }
    return moved;
  };

  const recordSnapshotExport = (params: {
    scope: 'config' | 'full';
    fileName: string;
    checksumPrefix: string;
  }) => {
    if (
      !checkPermission(
        [PortalRole.Admin],
        'rbac_audit_admin',
        'تصدير نسخة احتياطية مشفرة للمنظومة',
      )
    ) {
      return;
    }
    const scopeLabel =
      params.scope === 'full' ? 'لقطة نظام كاملة للتعافي من الكوارث' : 'إعدادات الحوكمة والمحرك الأكاديمي';
    recordAcademicActivity({
      category: params.scope === 'full' ? 'rbac_policy' : 'engine_parameters',
      settingKey: 'encrypted_snapshot_export',
      settingLabel: 'تصدير نسخة احتياطية مشفرة (AES-256-GCM)',
      targetLabel: `${scopeLabel} — ${params.fileName}`,
      previousValue: 'الحالة الحية للمنظومة',
      newValue: `ملف JSON مشفر (#${params.checksumPrefix})`,
      summary: `تم تشفير وتنزيل ${scopeLabel} بصيغة JSON محمية بعبارة مرور وبصمة SHA-256`,
      sourceScreen: 'حوكمة دورة الحياة والمحرك',
    });
    recordAuditAction(
      'مدير النظام',
      'صلاحية',
      `تصدير ${scopeLabel} كملف JSON مشفر (${params.fileName} · #${params.checksumPrefix})`,
    );
  };

  const persistSystemUserDoc = async (userRecord: SystemUserRecord) => {
    if (isDemoSession || !firebaseUser || !firebaseUser.emailVerified) return;
    const docId = sanitizeDocId(`${firebaseUser.uid}_${userRecord.id}`);
    const ref = doc(db, 'system_users', docId);
    try {
      const payload = {
        sysUserCode: clampStr(userRecord.id, 40),
        name: clampStr(userRecord.name, 120),
        portalRole: userRecord.role,
        departmentLabel: clampStr(userRecord.department, 140),
        email: clampStr(userRecord.email, 160),
        active: userRecord.active,
        lastLoginLabel: clampStr(userRecord.lastLogin, 64),
      };
      const alreadyExists = knownSysUserDocIdsRef.current.has(docId)
        ? true
        : (await getDoc(ref)).exists();
      if (!alreadyExists) {
        await setDoc(ref, {
          ownerId: firebaseUser.uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownSysUserDocIdsRef.current.add(docId);
      } else {
        knownSysUserDocIdsRef.current.add(docId);
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, ref.path);
    }
  };

  const addSystemUser = (
    userInput: Omit<SystemUserRecord, 'id' | 'active' | 'lastLogin'>,
  ): SystemUserRecord | null => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'إنشاء حساب مستخدم جديد')) {
      return null;
    }
    const normalizedEmail = userInput.email.trim().toLowerCase();
    const emailConflict = systemUsers.find(
      (u) => u.active && u.email.trim().toLowerCase() === normalizedEmail,
    );
    if (emailConflict) {
      showToast(
        `تعارض حسابات: البريد (${normalizedEmail}) مفعّل مسبقاً للحساب ${emailConflict.name} بدور ${emailConflict.role}؛ يمنع ازدواج الأدوار لنفس المستخدم.`,
      );
      return null;
    }
    const created: SystemUserRecord = {
      ...userInput,
      email: normalizedEmail,
      id: `USR-0${420 + systemUsers.length}`,
      active: true,
      lastLogin: 'مُنشأ حديثاً',
    };
    setSystemUsers((prev) => [created, ...prev]);
    void persistSystemUserDoc(created);
    recordAuditAction(
      '',
      'صلاحية',
      `إنشاء حساب مستخدم جديد: ${created.name} (${created.role})`,
    );
    showToast(`تم إنشاء وتفعيل حساب ${created.name} برقم ${created.id}`);
    return created;
  };

  const toggleSystemUserActive = (userId: string) => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'تعديل حالة تفعيل الحساب')) {
      return;
    }
    const target = systemUsers.find((u) => u.id === userId);
    if (!target) return;
    if (!target.active) {
      const normalizedEmail = target.email.trim().toLowerCase();
      const activeDuplicate = systemUsers.find(
        (u) => u.id !== userId && u.active && u.email.trim().toLowerCase() === normalizedEmail,
      );
      if (activeDuplicate) {
        showToast(
          `تعارض تفعيل الحسابات: يوجد حساب نشط آخر بالبريد (${normalizedEmail}) بدور ${activeDuplicate.role}؛ عطّل الحساب الآخر أولاً لمنع تضارب المهام.`,
        );
        return;
      }
    }
    if (target.active && target.role === PortalRole.Admin) {
      const activeAdminCount = systemUsers.filter(
        (u) => u.active && u.role === PortalRole.Admin,
      ).length;
      if (target.id === 'SYS-ADM-01' || activeAdminCount <= 1) {
        showToast('لا يمكن تعطيل حساب مدير النظم الأساسي أو آخر مدير نظام نشط في المنظومة.');
        return;
      }
    }
    const updated: SystemUserRecord = { ...target, active: !target.active };
    setSystemUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    void persistSystemUserDoc(updated);
    recordAuditAction(
      '',
      'صلاحية',
      `${updated.active ? 'تفعيل' : 'تعطيل'} حساب المستخدم ${target.name} (${userId})`,
    );
    showToast(`تم ${updated.active ? 'تفعيل' : 'تعطيل'} حساب ${target.name}.`);
  };

  const updateSystemUserRole = (userId: string, nextRole: PortalRole) => {
    if (!checkPermission([PortalRole.Admin], 'rbac_audit_admin', 'تعديل الدور الوظيفي للمستخدم')) {
      return;
    }
    const target = systemUsers.find((u) => u.id === userId);
    if (!target) return;
    if (target.role === nextRole) return;
    if (target.role === PortalRole.Admin && nextRole !== PortalRole.Admin) {
      const activeAdminCount = systemUsers.filter(
        (u) => u.active && u.role === PortalRole.Admin,
      ).length;
      if (target.id === 'SYS-ADM-01' || activeAdminCount <= 1) {
        showToast('لا يمكن سحب دور مدير النظم من الحساب السيادي أو آخر مدير نشط.');
        return;
      }
    }
    if (target.role === PortalRole.Student && nextRole !== PortalRole.Student) {
      showToast('فصل المهام (SoD): لا يمكن ترقية حساب طالب مباشرة إلى دور موظف دون إنشاء حساب وظيفي مستقل.');
      return;
    }
    if (target.role !== PortalRole.Student && nextRole === PortalRole.Student) {
      showToast('فصل المهام (SoD): لا يمكن تحويل حساب وظيفي إلى حساب طالب مباشر.');
      return;
    }
    const updated: SystemUserRecord = { ...target, role: nextRole };
    setSystemUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    void persistSystemUserDoc(updated);
    recordAuditAction(
      '',
      'صلاحية',
      `تعديل دور المستخدم ${target.name} (${userId}) من (${target.role}) إلى (${nextRole})`,
    );
    showToast(`تم تحديث الدور الوظيفي للحساب ${target.name}.`);
  };

  const addQualityEvaluation = (
    evaluation: Omit<QualityEvaluationRecord, 'id' | 'evaluatedAt'>,
  ): QualityEvaluationRecord | null => {
    if (
      !checkPermission(
        [PortalRole.QualityAssurance],
        'quality_audit_eval',
        'تسجيل تقييم أداء لمقرر أو عضو هيئة تدريس',
      )
    ) {
      return null;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextNum = qualityEvaluations.length + 1;
    const created: QualityEvaluationRecord = {
      ...evaluation,
      id: `QAE-2026-${String(nextNum).padStart(2, '0')}-${generateSecureHex(3)}`,
      evaluatedAt: todayIso,
    };
    setQualityEvaluations((prev) => {
      const next = [created, ...prev];
      try {
        window.localStorage.setItem('la_quality_evaluations', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    recordAuditAction(
      created.evaluatorName,
      'اعتماد',
      `تسجيل تقييم جودة المقرر ${created.courseCode} للأستاذ ${created.facultyName} (${created.overallScorePct}% — ${created.ratingLabel})`,
    );
    showToast(`تم اعتماد وحفظ تقييم الجودة للمقرر ${created.courseCode} (${created.overallScorePct}%).`);
    return created;
  };

  const addQualityFinding = (
    finding: Omit<QualityAuditFinding, 'id' | 'code' | 'status' | 'updatedAt'>,
  ): QualityAuditFinding | null => {
    if (
      !checkPermission(
        [PortalRole.QualityAssurance],
        'quality_audit_eval',
        'إصدار ملاحظة تدقيق وإجراء تصحيحي (CAPA)',
      )
    ) {
      return null;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const seq = qualityFindings.length + 1;
    const code = `QA-CAR-2026-${String(seq).padStart(2, '0')}`;
    const created: QualityAuditFinding = {
      ...finding,
      id: `CAR-${Date.now()}-${generateSecureHex(3)}`,
      code,
      status: 'open',
      updatedAt: todayIso,
    };
    setQualityFindings((prev) => {
      const next = [created, ...prev];
      try {
        window.localStorage.setItem('la_quality_findings', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    recordAuditAction(
      '',
      'اعتماد',
      `فتح طلب إجراء تصحيحي (${code}) لمدرسة ${created.school} — ${created.standardCode}`,
    );
    showToast(`تم إصدار طلب الإجراء التصحيحي ${code} بنجاح.`);
    return created;
  };

  const updateQualityFindingStatus = (
    findingId: string,
    nextStatus: QualityAuditFinding['status'],
  ) => {
    if (
      !checkPermission(
        [PortalRole.QualityAssurance],
        'quality_audit_eval',
        'تحديث حالة الإجراء التصحيحي (CAPA)',
      )
    ) {
      return;
    }
    const target = qualityFindings.find((f) => f.id === findingId);
    if (!target || target.status === nextStatus) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    setQualityFindings((prev) => {
      const next = prev.map((f) =>
        f.id === findingId ? { ...f, status: nextStatus, updatedAt: todayIso } : f,
      );
      try {
        window.localStorage.setItem('la_quality_findings', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    const statusLabel =
      nextStatus === 'closed' ? 'مغلق ومُتحقّق' : nextStatus === 'in_progress' ? 'قيد المعالجة' : 'مفتوح';
    recordAuditAction(
      '',
      'اعتماد',
      `تحديث حالة ملاحظة التدقيق ${target.code} إلى (${statusLabel})`,
    );
    showToast(`تم تحديث حالة الإجراء ${target.code} إلى: ${statusLabel}.`);
  };

  const liveProfessorApprovals: RegistrationApprovalRow[] = professorApprovals.map((row) => {
    const syncedFile = departmentStudentFiles.find((f) => f.studentId === row.studentId);
    return syncedFile ? { ...row, gpa: syncedFile.gpa } : row;
  });

  const liveAlumniCandidates: AlumniCandidate[] = alumniCandidates.map((cand) => {
    const syncedFile = departmentStudentFiles.find((f) => f.studentId === cand.studentId);
    const syncedGpa = syncedFile?.gpa || cand.gpa;
    if (cand.studentId !== 'LA-2025-1042') {
      return syncedGpa !== cand.gpa ? { ...cand, gpa: syncedGpa } : cand;
    }
    const checksDone = [
      tuitionPaid,
      Boolean(se612Sheet?.examsOfficeApproved),
      Boolean(vpDecisions['ahmed_defense']),
      libraryDeposited,
    ].filter(Boolean).length;
    const complete = checksDone === 4;
    return {
      ...cand,
      gpa: syncedGpa,
      clearanceComplete: complete,
      clearanceLabel: complete
        ? 'مكتملة (4/4)'
        : `قيد الاستكمال (${checksDone}/4 شروط)`,
    };
  });

  const smartCardBundles: SmartCardLinkedBundle[] = smartCards.map((card) => {
    if (card.cardType === 'student') {
      const studentFile = departmentStudentFiles.find((f) => f.studentId === card.holderId);
      const enrollmentReq = studentEnrollmentQueue.find((r) => r.studentId === card.holderId);
      const financeAcc = financeAccounts.find((a) => a.studentId === card.holderId);
      const alumniRec = liveAlumniCandidates.find((c) => c.studentId === card.holderId);
      const isPrimary = card.holderId === 'LA-2025-1042';

      const selectedCreditsCount = isPrimary
        ? offeredCourses.filter((c) => c.selected).reduce((s, c) => s + c.credits, 0)
        : enrollmentReq?.courses.reduce((s, c) => s + c.credits, 0) || 6;
      const pendingBal = isPrimary
        ? invoices
            .filter((i) => i.status !== 'paid')
            .reduce((s, i) => s + i.amount, 0)
        : financeAcc?.amountDue || 0;
      const holdActive = isPrimary
        ? !tuitionPaid || Boolean(financeAcc?.holdActive)
        : Boolean(financeAcc?.holdActive);

      const isEnrolledConfirmed = isPrimary
        ? registrationConfirmed || enrollmentReq?.deptStatus === 'approved'
        : enrollmentReq?.deptStatus === 'approved';
      const activeRenewal = isPrimary ? renewalStatus : 'renewed';
      const isEligible =
        card.status === 'active' && activeRenewal !== 'frozen' && !holdActive;

      const acadStatus =
        activeRenewal === 'frozen'
          ? 'إيقاف قيد مؤقت (المادة 18)'
          : studentFile?.academicStatus || 'قيد نشط ومفعّل';
      const gpaVal = studentFile?.gpa || 'جديد (قبول 2026)';
      const completedCredits = studentFile ? `${studentFile.completedCredits}/${studentFile.requiredCredits} س` : 'مسجل حديثاً';
      const finSummary =
        pendingBal > 0
          ? `${financeAcc?.paymentStatus === 'pending_transfer' ? 'حوالة قيد المطابقة' : 'مستحق'} (${pendingBal.toLocaleString('en-US')} د.ل)`
          : 'خالص الذمة — مسدد بالكامل';
      const enrollSummary = isEnrolledConfirmed
        ? `قيد معتمد (${selectedCreditsCount} س فصلياً)`
        : `قيد تنزيل ${selectedCreditsCount} س (${enrollmentReq?.advisorStatus || 'قيد المراجعة'})`;
      const examSummary = isPrimary
        ? holdActive
          ? `مقيد مالياً للجلوس (${exams.length} امتحانات مجدولة)`
          : `مؤهل لدخول القاعة (${exams.length} امتحانات — مقعد #14)`
        : holdActive
          ? 'محجوب مؤقتاً لحين تسوية القيد المالي'
          : 'مؤهل لدخول قاعات الامتحان';
      const thesisSummary = studentFile
        ? `${studentFile.researchStage} (${studentFile.researchProgress}%${studentFile.libraryDeposited ? ' · مودع بالمكتبة' : ''})`
        : 'المرحلة التمهيدية — المقررات';
      const alumSummary = alumniRec?.certificateIssued
        ? `شهادة صادرة (${alumniRec.qrCode})`
        : alumniRec
          ? alumniRec.clearanceLabel
          : 'قيد الدراسة المستمرة';

      const badges: SmartCardLinkedBundle['badges'] = [
        {
          label: card.status === 'active' ? 'البطاقة سارية' : card.status === 'suspended' ? 'بطاقة معلقة' : 'منتهية',
          variant: card.status === 'active' ? 'success' : 'error',
        },
        {
          label: holdActive ? 'قيد مالي نشط' : 'مالية مستوفاة',
          variant: holdActive ? 'warning' : 'success',
        },
        {
          label: isEnrolledConfirmed ? 'قيد فصلي مثبت' : 'بانتظار اعتماد القيد',
          variant: isEnrolledConfirmed ? 'success' : 'warning',
        },
      ];

      return {
        card,
        isLiveEligible: isEligible,
        eligibilitySummary:
          card.status !== 'active'
            ? `البطاقة غير فعالة (${card.statusReason || 'موقوفة إدارياً'})`
            : activeRenewal === 'frozen'
              ? 'القيد مجمد وفق المادة 18'
              : holdActive
                ? 'دخول الحرم ساري — الجلوس للامتحان مقيد بالرسوم'
                : 'كامل الصلاحيات (الدخول + المكتبة + الامتحانات)',
        academicStatus: acadStatus,
        gpaOrRank: `${gpaVal} (${completedCredits})`,
        creditsOrLoad: `${selectedCreditsCount} س مسجلة حالياً`,
        financialSummary: finSummary,
        financialHoldActive: holdActive,
        pendingBalance: pendingBal,
        enrollmentSummary: enrollSummary,
        examSummary,
        thesisOrSupervisionSummary: thesisSummary,
        alumniSummary: alumSummary,
        badges,
      };
    }

    const member = facultyMembers.find((f) => f.id === card.holderId);
    const supervisedCount =
      card.holderId === 'FAC-1084' ? supervisedStudents.length : member?.supervisionLoad || '0 / 8 رسائل';
    const pendingSheetsCount =
      card.holderId === 'FAC-1084'
        ? deptGradeSheets.filter((s) => !s.examsOfficeApproved).length
        : 0;
    const isEligible = card.status === 'active' && Boolean(member ? !member.status.includes('تقاعد') : true);
    const hasAdminRole = Boolean(member && member.adminRoleCategory !== 'none');
    const adminRoleLabel = hasAdminRole && member
      ? member.adminPositionTitle || ADMIN_ROLE_CATEGORY_LABELS[member.adminRoleCategory]
      : '';

    return {
      card,
      isLiveEligible: isEligible,
      eligibilitySummary:
        card.status === 'active'
          ? 'بطاقة عضو هيئة تدريس مفعّلة — دخول القاعات ولجان الإشراف'
          : `بطاقة موقوفة (${card.statusReason || 'قرار إداري'})`,
      academicStatus: member?.status || 'على رأس العمل',
      gpaOrRank: `${member?.rank || card.programOrRank} (${member?.type || 'قارّ'})`,
      creditsOrLoad: member ? `${member.teachingLoad} · ${member.supervisionLoad}` : '6 / 9 ساعات',
      financialSummary: member?.type === 'متعاون' ? 'مستحقات متعاون — عقد فصلي' : 'كادر قارّ — مالي مستقر',
      financialHoldActive: false,
      pendingBalance: 0,
      enrollmentSummary: hasAdminRole
        ? `${adminRoleLabel} · ${member?.adminAssignments || ''}`
        : member?.adminAssignments || 'مكلف بالتدريس والإشراف',
      examSummary:
        pendingSheetsCount > 0
          ? `${pendingSheetsCount} محاضر درجات بانتظار الإقفال`
          : 'كافة محاضر الدرجات معتمدة',
      thesisOrSupervisionSummary: `الإشراف الأكاديمي: ${supervisedCount}`,
      alumniSummary: hasAdminRole && member
        ? `تكليف إداري: ${ADMIN_ROLE_CATEGORY_LABELS[member.adminRoleCategory]}${member.adminAssignmentDecree ? ` (${member.adminAssignmentDecree})` : ''}`
        : 'توثيق اللجان العلمية والأقسام',
      badges: [
        {
          label: card.status === 'active' ? 'بطاقة سارية' : 'بطاقة معلقة',
          variant: card.status === 'active' ? 'success' : 'error',
        },
        {
          label: member?.type || 'قارّ',
          variant: 'success',
        },
        ...(hasAdminRole && member
          ? [
              {
                label: ADMIN_ROLE_CATEGORY_LABELS[member.adminRoleCategory],
                variant: 'warning' as const,
              },
            ]
          : []),
      ],
    };
  });

  const getSmartCardBundle = (holderId: string): SmartCardLinkedBundle | undefined =>
    smartCardBundles.find((b) => b.card.holderId === holderId);

  const rotateSmartCardQr = (holderId: string) => {
    const activeRole = resolveEffectiveRole();
    const isCardManager = [
      PortalRole.Registrar,
      PortalRole.StudyExams,
      PortalRole.Department,
      PortalRole.FacultyAffairs,
      PortalRole.Admin,
    ].includes(activeRole);
    const ownHolderFallback =
      activeRole === PortalRole.Professor || activeRole === PortalRole.Supervisor
        ? 'FAC-1084'
        : 'LA-2025-1042';
    const expectedOwnerHolderId = userProfile?.universityCode || ownHolderFallback;
    const isCardOwner =
      [PortalRole.Student, PortalRole.Professor, PortalRole.Supervisor].includes(activeRole) &&
      holderId === expectedOwnerHolderId;

    if (!isCardManager && !isCardOwner) {
      showToast('صلاحيات الدور النشط لا تخوّل تحديث رمز التحقق QR لهذه البطاقة.');
      return;
    }

    const target = smartCards.find((c) => c.holderId === holderId);
    if (!target) return;
    if (activeRole === PortalRole.FacultyAffairs && target.cardType !== 'faculty') {
      showToast('تختص إدارة شؤون هيئة التدريس بالبطاقات الوظيفية لأعضاء هيئة التدريس فقط.');
      return;
    }
    if (target.status !== 'active') {
      showToast('لا يمكن تجديد رمز QR لبطاقة موقوفة أو منتهية الصلاحية.');
      return;
    }
    const nextVersion = target.qrVersion + 1;
    const nextToken = buildQrToken(target.cardType, target.holderId, nextVersion);
    const updatedCard: SmartCardRecord = {
      ...target,
      qrVersion: nextVersion,
      qrToken: nextToken,
    };
    setSmartCards((prev) => prev.map((c) => (c.holderId === holderId ? updatedCard : c)));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistSmartCardDoc(firebaseUser.uid, updatedCard);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'تعديل',
      `تحديث رمز التحقق الرقمي QR للبطاقة ${target.holderName} (${holderId}) إلى الإصدار V${nextVersion}`,
    );
    showToast(`تم توليد رمز التحقق QR المحدّث (${nextToken}) وربطه بالسجل الفوري.`);
  };

  const toggleSmartCardStatus = (
    holderId: string,
    nextStatus: 'active' | 'suspended' | 'expired',
    reason?: string,
  ) => {
    if (
      !checkPermission(
        [
          PortalRole.Registrar,
          PortalRole.StudyExams,
          PortalRole.Department,
          PortalRole.Finance,
          PortalRole.FacultyAffairs,
          PortalRole.Admin,
        ],
        undefined,
        'تغيير حالة البطاقة الذكية',
      )
    ) {
      return;
    }
    const target = smartCards.find((c) => c.holderId === holderId);
    if (!target) return;

    const activeRole = resolveEffectiveRole();
    if (activeRole === PortalRole.FacultyAffairs && target.cardType !== 'faculty') {
      showToast('تختص إدارة شؤون هيئة التدريس بتعديل حالة بطاقات أعضاء هيئة التدريس فقط.');
      return;
    }

    if (nextStatus === 'active' && target.cardType === 'student') {
      const matchedBundle = smartCardBundles.find((b) => b.card.holderId === holderId);
      const hasFinancialHold = Boolean(matchedBundle?.financialHoldActive);
      if (hasFinancialHold && activeRole !== PortalRole.Finance) {
        showToast(
          'تعذر إعادة تفعيل البطاقة: يوجد قيد مالي نشط يتطلب مطابقة ورفع القيد من مكتب الشؤون المالية أولاً.',
        );
        return;
      }
    }

    const updatedCard: SmartCardRecord = {
      ...target,
      status: nextStatus,
      statusReason: clampStr(
        reason || (nextStatus === 'active' ? 'تفعيل رسمي ساري' : 'تعليق إداري / مالي مؤقت'),
        240,
      ),
    };
    setSmartCards((prev) => prev.map((c) => (c.holderId === holderId ? updatedCard : c)));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistSmartCardDoc(firebaseUser.uid, updatedCard);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'اعتماد',
      `تغيير حالة البطاقة الذكية لـ ${target.holderName} (${holderId}) إلى "${nextStatus}"`,
    );
    showToast(`تم تحديث حالة البطاقة (${holderId}) وحفظ التوثيق في السجل.`);
  };

  const renewSmartCardValidity = (holderId: string) => {
    if (
      !checkPermission(
        [PortalRole.Registrar, PortalRole.Department, PortalRole.FacultyAffairs, PortalRole.Admin],
        undefined,
        'تمديد صلاحية البطاقة الذكية',
      )
    ) {
      return;
    }
    const target = smartCards.find((c) => c.holderId === holderId);
    if (!target) return;
    if (resolveEffectiveRole() === PortalRole.FacultyAffairs && target.cardType !== 'faculty') {
      showToast('تختص إدارة شؤون هيئة التدريس بتمديد بطاقات أعضاء هيئة التدريس فقط.');
      return;
    }
    const yearMatch = target.validUntil.match(/^(\d{4})(.*)$/);
    const nextYear = yearMatch ? Number(yearMatch[1]) + 1 : 2028;
    const nextValidUntil = yearMatch ? `${nextYear}${yearMatch[2]}` : `${nextYear}/08/31`;
    const nextVersion = target.qrVersion + 1;
    const updatedCard: SmartCardRecord = {
      ...target,
      validUntil: nextValidUntil,
      status: target.status === 'expired' ? 'active' : target.status,
      qrVersion: nextVersion,
      qrToken: buildQrToken(target.cardType, target.holderId, nextVersion),
      statusReason: `تجديد صلاحية سنوي حتى ${nextValidUntil}`,
    };
    setSmartCards((prev) => prev.map((c) => (c.holderId === holderId ? updatedCard : c)));
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistSmartCardDoc(firebaseUser.uid, updatedCard);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'اعتماد',
      `تمديد صلاحية البطاقة الذكية لـ ${target.holderName} (${holderId}) حتى ${nextValidUntil}`,
    );
    showToast(`تم تجديد صلاحية البطاقة حتى ${nextValidUntil} وتحديث رمز QR.`);
  };

  const issueSmartCardForHolder = (holderId: string): SmartCardRecord | null => {
    if (
      !checkPermission(
        [PortalRole.Registrar, PortalRole.Department, PortalRole.FacultyAffairs, PortalRole.Admin],
        undefined,
        'إصدار بطاقة ذكية مرتبطة بالسجل',
      )
    ) {
      return null;
    }
    const existingCard = smartCards.find((c) => c.holderId === holderId);
    if (existingCard) {
      showToast(`البطاقة الذكية للرقم ${holderId} صادرة ومربوطة بالفعل.`);
      return existingCard;
    }
    const stuFile = departmentStudentFiles.find((f) => f.studentId === holderId);
    const facMember = facultyMembers.find((f) => f.id === holderId);
    const admApplicant = admissions.find((a) => a.assignedUniversityId === holderId);
    if (resolveEffectiveRole() === PortalRole.FacultyAffairs && !facMember) {
      showToast('تصدر إدارة شؤون هيئة التدريس البطاقات الوظيفية لأعضاء هيئة التدريس فقط.');
      return null;
    }
    if (!stuFile && !facMember && !admApplicant) {
      showToast('لم يتم العثور على سجل أكاديمي أو وظيفي مطابق لهذا الرقم لإصدار البطاقة.');
      return null;
    }
    const cardType: 'student' | 'faculty' = facMember ? 'faculty' : 'student';
    const created: SmartCardRecord = {
      cardId: holderId,
      cardType,
      holderId,
      holderName: facMember?.name || stuFile?.studentName || admApplicant?.name || holderId,
      department: facMember?.department || 'هندسة البرمجيات والدراسات العليا',
      programOrRank:
        facMember
          ? facMember.adminRoleCategory !== 'none'
            ? `${facMember.rank} — ${facMember.adminPositionTitle || ADMIN_ROLE_CATEGORY_LABELS[facMember.adminRoleCategory]}`
            : `${facMember.rank} — ${facMember.type}`
          : stuFile?.programName || admApplicant?.program || 'دراسات عليا',
      status: 'active',
      qrVersion: 1,
      qrToken: buildQrToken(cardType, holderId, 1),
      validUntil: cardType === 'faculty' ? '2028/12/31' : '2027/08/31',
      linkedRecordRef: facMember ? `HR-${holderId}` : `REG-${holderId}`,
    };
    setSmartCards((prev) => [created, ...prev]);
    if (!isDemoSession && firebaseUser && firebaseUser.emailVerified) {
      void persistSmartCardDoc(firebaseUser.uid, created);
    }
    recordAuditAction(
      resolveActorLabel(''),
      'اعتماد',
      `إصدار وتفعيل البطاقة الذكية (${created.qrToken}) وربطها بالسجل ${holderId}`,
    );
    showToast(`تم إصدار البطاقة الذكية لـ ${created.holderName} وربطها بالسجل الرسمي.`);
    return created;
  };

  const verifySmartCardToken = (tokenOrId: string): SmartCardVerificationResult => {
    const clean = tokenOrId.trim().toUpperCase();
    const isAuthenticatedSession = Boolean((firebaseUser && firebaseUser.emailVerified) || isDemoSession);
    if (!clean) {
      return {
        valid: false,
        kind: 'unknown',
        title: isAuthenticatedSession
          ? 'أدخل رمز QR أو الرقم الجامعي للتحقق'
          : 'أدخل رمز التحقق الكامل (QR) للبطاقة أو الشهادة',
        subtitle: 'بوابة التحقق الرقمي الفوري',
        statusLabel: 'بانتظار الإدخال',
        detail: isAuthenticatedSession
          ? 'يمكن التحقق برمز البطاقة الذكية (LA-STU-...) أو الرقم الجامعي أو رمز شهادة التخرج (QR-2026-991).'
          : 'للحفاظ على خصوصية البيانات، يتطلب التحقق العلني إدخال رمز البطاقة الذكية الكامل أو رمز الشهادة الرقمي.',
      };
    }

    const matchedBundle = smartCardBundles.find((b) =>
      isAuthenticatedSession
        ? b.card.qrToken.toUpperCase() === clean ||
          b.card.holderId.toUpperCase() === clean ||
          b.card.cardId.toUpperCase() === clean
        : b.card.qrToken.toUpperCase() === clean,
    );
    if (matchedBundle) {
      return {
        valid: matchedBundle.card.status === 'active',
        kind: 'smart_card',
        title: `${matchedBundle.card.holderName} (${matchedBundle.card.holderId})`,
        subtitle: `${matchedBundle.card.programOrRank} — ${matchedBundle.card.department}`,
        statusLabel:
          matchedBundle.card.status === 'active'
            ? matchedBundle.financialHoldActive
              ? 'بطاقة سارية (قيد مالي للامتحان)'
              : 'بطاقة ذكية موثقة وسارية'
            : 'بطاقة موقوفة / ملغاة',
        detail: isAuthenticatedSession
          ? `${matchedBundle.eligibilitySummary} · ${matchedBundle.enrollmentSummary} · ${matchedBundle.financialSummary}`
          : `${matchedBundle.eligibilitySummary} · صلاحية البطاقة حتى ${matchedBundle.card.validUntil}`,
        holderId: matchedBundle.card.holderId,
      };
    }

    const matchedAlumni = liveAlumniCandidates.find(
      (c) =>
        c.certificateIssued &&
        (isAuthenticatedSession
          ? (c.qrCode || '').toUpperCase() === clean || c.studentId.toUpperCase() === clean
          : (c.qrCode || '').toUpperCase() === clean),
    );
    if (matchedAlumni) {
      return {
        valid: true,
        kind: 'alumni_certificate',
        title: `${matchedAlumni.name} (${matchedAlumni.studentId})`,
        subtitle: matchedAlumni.program,
        statusLabel: isAuthenticatedSession
          ? `شهادة تخرج موثقة — المعدل ${matchedAlumni.gpa}`
          : 'شهادة تخرج موثقة وصادرة رسمياً',
        detail: isAuthenticatedSession
          ? `رمز التحقق الرسمي: ${matchedAlumni.qrCode || 'QR-2026-991'} · براءة الذمة: ${matchedAlumni.clearanceLabel}`
          : `رمز التحقق الرسمي: ${matchedAlumni.qrCode || 'QR-2026-991'} · حالة السجل: موثق ومعتمد`,
        holderId: matchedAlumni.studentId,
      };
    }

    return {
      valid: false,
      kind: 'unknown',
      title: 'رمز غير مطابق في سجلات الأكاديمية',
      subtitle: clean,
      statusLabel: 'غير موثق / مرفوض',
      detail: 'لم يتم العثور على بطاقة ذكية أو شهادة تخرج صادرة بهذا الرمز في السجل الموحد.',
    };
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <PortalContext.Provider
      value={{
        activeScreen,
        navigate,
        canGoBack: screenHistory.length > 0 && activeScreen !== ScreenId.UnifiedLogin,
        goBack,
        printDocKey,
        setPrintDocKey,
        printStudentId,
        setPrintStudentId,
        selectedStudentFileId,
        setSelectedStudentFileId,
        studentFileReturnScreen,
        studentFileInitialTab,
        openStudentFilePage,
        clearStudentFileReturn,
        toastMessage,
        showToast,
        dismissToast,
        darkMode,
        toggleDarkMode,
        firebaseUser,
        userProfile,
        sessionRole,
        isDemoSession,
        isPortalAdmin,
        canAccessRole,
        authLoading,
        enterDemoPortal,
        signInWithGoogle,
        signOutUser,
        requests,
        addRequest,
        processElectronicRequest,
        offeredCourses,
        toggleCourseSelection,
        switchCourseGroup,
        registrationConfirmed,
        confirmRegistration,
        transcript: liveStudentTranscript,
        exams,
        thesisTitle,
        updateThesisTitle,
        thesisProgress,
        uploadThesisDraft,
        libraryDeposited,
        invoices,
        studentInvoicesById,
        financeAccounts,
        tuitionPaid,
        renewalStatus,
        selectedReceiptId,
        setSelectedReceiptId,
        payCurrentInvoice,
        requestFinancialDeferment,
        verifyFinancePayment,
        issueStudentFeeInvoice,
        feeCatalog,
        upsertFeePolicyItem,
        toggleFeePolicyActive,
        imposeFeeAssessment,
        toggleFinancialHold,
        reviewFinancialDefermentRequest,
        completeEnrollmentRenewal,
        professorApprovals: liveProfessorApprovals,
        handleProfessorApproval,
        gradeRows,
        updateGradeRow,
        gradesSubmittedToDept,
        submitGradesToDepartment,
        coTaughtScores,
        submittedCoTaughtKeys,
        getStudentCoTaughtScores,
        updateCoTaughtGradeScore,
        submitCoTaughtGradeSheet,
        getStudentSectionAttendanceEligibility,
        attendanceSessions,
        getCourseGroupStudents,
        saveCourseGroupAttendanceSession,
        supervisedStudents,
        recommendStudentForDefense,
        supervisionTrack,
        setSupervisionTrack,
        supervisionReports,
        addSupervisionReport,
        committeeProposals,
        approveCommitteeProposal,
        deptGradeSheets,
        approveDeptGradeSheet,
        approveExamsOfficeGradeSheet,
        batchSealReadyGradeSheets,
        coordinatorAssignments,
        assignProgramCoordinator,
        coordinatorSyllabi,
        recommendSyllabusToDept,
        approveSyllabusByDept,
        coordinatorEquivalencies,
        recommendEquivalencyToDept,
        approveEquivalencyByDept,
        departmentStudentFiles,
        approvedSemesterSchedule,
        upsertScheduleSection,
        updateScheduleSectionInstructors,
        studentEnrollmentQueue,
        isEnrollmentCalendarWindowOpen,
        getEnrollmentEligibility,
        approveStudentCourseEnrollment,
        approveAllEligibleEnrollments,
        coordinatorAlerts,
        autoNotifyCoordinators,
        setAutoNotifyCoordinators,
        notifyCoordinatorForEnrollment,
        acknowledgeCoordinatorAlert,
        acknowledgeAllCoordinatorAlerts,
        programCourses,
        addProgramCourse,
        facultyMembers,
        addFacultyMember,
        updateFacultyMemberProfile,
        addFacultyAssignment,
        promoteFacultyMember,
        transferFacultySchool,
        updateFacultyStatus,
        renewCollaboratorContract,
        alumniCandidates: liveAlumniCandidates,
        issueAlumniCertificate,
        admissions,
        issueAdmissionUniversityId,
        semesterPhases,
        toggleSemesterPhase,
        academicTerms,
        addAcademicTerm,
        vpDecisions,
        approveVpDecision,
        rbacMatrix,
        toggleRbacGate,
        resetRbacMatrix,
        saveRbacMatrix,
        systemUsers,
        addSystemUser,
        toggleSystemUserActive,
        updateSystemUserRole,
        lifecycleTriggerRules,
        academicEngineConfig,
        customAcademicRules,
        autoLifecycleTriggersEnabled,
        setAutoLifecycleTriggersEnabled,
        toggleLifecycleTriggerRule,
        updateLifecycleRuleThreshold,
        updateAcademicEngineConfig,
        addCustomAcademicRule,
        updateCustomAcademicRule,
        toggleCustomAcademicRule,
        deleteCustomAcademicRule,
        resetLifecycleTriggerRules,
        studentLifecycleCards,
        lifecycleTransitionHistory,
        lifecycleLastRunAt,
        runLifecycleTriggerScan,
        recordSnapshotExport,
        smartCards,
        smartCardBundles,
        getSmartCardBundle,
        rotateSmartCardQr,
        toggleSmartCardStatus,
        renewSmartCardValidity,
        issueSmartCardForHolder,
        verifySmartCardToken,
        academicActions,
        submitAcademicAction,
        updateAcademicActionStatus,
        sendStudentActionNotification,
        studentInboxMessages,
        markStudentMessageRead,
        markAllStudentMessagesRead,
        supportTickets,
        createSupportTicket,
        closeSupportTicket,
        auditEntries,
        academicActivityLogs,
        recordAuditAction,
        qualityEvaluations,
        qualityFindings,
        addQualityEvaluation,
        addQualityFinding,
        updateQualityFindingStatus,
        notifications,
        markAllNotificationsRead,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
