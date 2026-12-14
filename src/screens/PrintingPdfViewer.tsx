import { useMemo, useState } from 'react';
import { AccreditationComplianceReportSheet } from '../components/AccreditationComplianceReportSheet';
import { GpaIntegrityNotice } from '../components/GpaIntegrityNotice';
import { AcademyLogo, PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { computeAccreditationComplianceReport } from '../utils/accreditationCompliance';
import { buildTranscriptRecordKey, calculateOfficialGpa } from '../utils/gpaCalculator';
import { evaluateGraduateDocumentEligibility } from '../utils/graduationEligibility';
import {
  DepartmentStudentFile,
  PortalRole,
  PrintDocKey,
  ScreenId,
  StudentCourseEnrollmentRequest,
} from '../types/portal';
import { getMultiGroupCourseCodes } from '../utils/courseSchedule';

const DOC_TYPE_CATALOG: Array<{
  key: PrintDocKey;
  arLabel: string;
  enLabel: string;
  arTitle: string;
  enTitle: string;
  subtitleAr: string;
}> = [
  {
    key: 'registration',
    arLabel: 'تقرير التسجيل وقيد المواد الفصلي',
    enLabel: 'Course Registration & Enrollment Report',
    arTitle: 'التقرير الرسمي لتسجيل وقيد المواد الدراسية',
    enTitle: 'Official Semester Course Registration Report',
    subtitleAr: 'معتمد وفق الجدول الفصلي والمواعيد الأكاديمية — المادة 12 (اللائحة 501)',
  },
  {
    key: 'progress',
    arLabel: 'تقرير التقدم الدراسي والبحثي',
    enLabel: 'Academic & Research Progress Report',
    arTitle: 'تقرير متابعة التقدم الدراسي والمرحلة البحثية',
    enTitle: 'Comprehensive Academic & Research Progress Report',
    subtitleAr: 'بيان استيفاء الساعات المعتمدة، السجل التراكمي، وإنجاز الرسالة العلمية',
  },
  {
    key: 'transcript',
    arLabel: 'كشف درجات خريج رسمي',
    enLabel: 'Official Graduate Academic Transcript',
    arTitle: 'كشف درجات خريج رسمي — الدراسات العليا',
    enTitle: 'Official Graduate Academic Transcript',
    subtitleAr: 'مقصور على الخريجين المستوفين للشروط الخمسة وبراءة الذمة',
  },
  {
    key: 'certificate',
    arLabel: 'الإفادة النهائية للتخرج',
    enLabel: 'Verified Final Graduation Statement',
    arTitle: 'الإفادة النهائية للتخرج وإتمام المتطلبات',
    enTitle: 'Verified Final Graduation Statement',
    subtitleAr: 'صادرة للخريجين الفعليين فقط بعد اعتماد النتائج والسداد وبراءة الذمة',
  },
  {
    key: 'receipt',
    arLabel: 'إيصال سداد الرسوم وتجديد القيد',
    enLabel: 'Tuition & Enrollment Renewal Receipt',
    arTitle: 'إيصال سداد الرسوم الدراسية وتجديد القيد',
    enTitle: 'Tuition & Enrollment Renewal Receipt',
    subtitleAr: 'إيصال مالي إلكتروني معتمد لفصل الخريف 2026',
  },
  {
    key: 'accreditation_compliance',
    arLabel: 'تقرير الاعتماد الأكاديمي والامتثال المؤسسي',
    enLabel: 'Academic Accreditation & Institutional Compliance Report',
    arTitle: 'تقرير الاعتماد الأكاديمي والامتثال المؤسسي الشامل',
    enTitle: 'Academic Accreditation & Institutional Compliance Report',
    subtitleAr: 'مؤشرات الجودة واللائحة 501، ختم المحاضر، الحضور، والفصل بين المهام — لوكيل الشؤون العلمية',
  },
];

function getReturnScreenForRole(role: PortalRole | null): { screen: ScreenId; label: string } {
  switch (role) {
    case PortalRole.Student:
      return { screen: ScreenId.StudentDashboard, label: 'العودة لبوابة الطالب' };
    case PortalRole.Professor:
      return { screen: ScreenId.ProfessorDashboard, label: 'العودة لبوابة الأستاذ' };
    case PortalRole.Supervisor:
      return { screen: ScreenId.SupervisorPortal, label: 'العودة لبوابة المشرف العلمي' };
    case PortalRole.Coordinator:
      return { screen: ScreenId.ProgramCoordinatorPortal, label: 'العودة لبوابة منسق البرنامج' };
    case PortalRole.Department:
      return { screen: ScreenId.DepartmentCourseEnrollment, label: 'العودة لاعتماد القيد والتقارير' };
    case PortalRole.School:
      return { screen: ScreenId.SchoolDashboard, label: 'العودة للوحة المدرسة العلمية' };
    case PortalRole.Finance:
      return { screen: ScreenId.FinanceOfficePortal, label: 'العودة لبوابة الشؤون المالية' };
    case PortalRole.StudyExams:
      return { screen: ScreenId.StudyExamsOffice, label: 'العودة لمكتب الدراسة والامتحانات' };
    case PortalRole.Leadership:
      return { screen: ScreenId.VicePresidentAcademic, label: 'العودة لبوابة وكيل الشؤون العلمية' };
    case PortalRole.QualityAssurance:
      return { screen: ScreenId.QualityAssuranceOffice, label: 'العودة لمكتب الجودة وتقييم الأداء' };
    case PortalRole.Admin:
      return { screen: ScreenId.ReportsAnalyticsBI, label: 'العودة لمركز التقارير المؤسسية' };
    case PortalRole.Registrar:
    default:
      return { screen: ScreenId.TranscriptProgressAlumni, label: 'العودة لكشف الدرجات والتقدم' };
  }
}

function getDeptDecisionLabel(status: StudentCourseEnrollmentRequest['deptStatus'], lang: 'ar' | 'en'): string {
  if (status === 'approved') return lang === 'en' ? 'Approved by Department' : 'معتمد من رئيس القسم';
  if (status === 'returned') return lang === 'en' ? 'Returned for Revision' : 'مرفوض / مُرجع للمراجعة';
  return lang === 'en' ? 'Pending Department Approval' : 'بانتظار اعتماد القسم';
}

export function PrintingPdfViewer() {
  const {
    printDocKey,
    setPrintDocKey,
    printStudentId,
    setPrintStudentId,
    navigate,
    recordAuditAction,
    showToast,
    sessionRole,
    departmentStudentFiles,
    studentEnrollmentQueue,
    approvedSemesterSchedule,
    isEnrollmentCalendarWindowOpen,
    semesterPhases,
    offeredCourses,
    registrationConfirmed,
    supervisionReports,
    tuitionPaid,
    renewalStatus,
    invoices,
    selectedReceiptId,
    vpDecisions,
    alumniCandidates,
    userProfile,
    academicTerms,
    academicEngineConfig,
    programCourses,
    coordinatorSyllabi,
    coordinatorEquivalencies,
    facultyMembers,
    studentLifecycleCards,
    deptGradeSheets,
    gradeRows,
    attendanceSessions,
    getCourseGroupStudents,
    supervisedStudents,
    committeeProposals,
    financeAccounts,
    smartCards,
    rbacMatrix,
    auditEntries,
    academicActivityLogs,
    libraryDeposited,
    transcript: livePrimaryTranscript,
  } = usePortal();

  const [includeQr, setIncludeQr] = useState(true);
  const [includeSeal, setIncludeSeal] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);
  const [docLang, setDocLang] = useState<'ar' | 'en'>('ar');
  const [registrationScope, setRegistrationScope] = useState<'individual' | 'department'>('individual');
  const [accreditationSchoolScope, setAccreditationSchoolScope] = useState<string>('all');
  const [accreditationTermId, setAccreditationTermId] = useState<string>(
    academicTerms[0]?.id || 'fall26',
  );
  const [zoomPercent, setZoomPercent] = useState(100);
  const [printedCount, setPrintedCount] = useState(14);

  const isStudentSession = sessionRole === PortalRole.Student;
  const activeRole = sessionRole || PortalRole.Registrar;
  const returnTarget = getReturnScreenForRole(sessionRole);

  // Build unified directory merging live DepartmentStudentFiles with graduate profiles
  const unifiedStudentFiles: DepartmentStudentFile[] = useMemo(() => {
    const baseIds = new Set(departmentStudentFiles.map((f) => f.studentId));
    return [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !baseIds.has(g.studentId)),
    ];
  }, [departmentStudentFiles]);

  const profileStudentId =
    userProfile?.universityCode &&
    unifiedStudentFiles.some((f) => f.studentId === userProfile.universityCode)
      ? userProfile.universityCode
      : 'LA-2025-1042';
  const effectiveStudentId = isStudentSession
    ? profileStudentId
    : printStudentId || 'LA-2025-1042';

  const selectedStudentFile = useMemo(() => {
    return (
      unifiedStudentFiles.find((f) => f.studentId === effectiveStudentId) ??
      unifiedStudentFiles[0]
    );
  }, [unifiedStudentFiles, effectiveStudentId]);

  const selectedTranscriptMeta = useMemo(
    () => calculateOfficialGpa(selectedStudentFile.transcript),
    [selectedStudentFile.transcript],
  );

  const selectedEnrollment: StudentCourseEnrollmentRequest | undefined = useMemo(() => {
    return studentEnrollmentQueue.find((r) => r.studentId === selectedStudentFile.studentId);
  }, [studentEnrollmentQueue, selectedStudentFile.studentId]);

  const activeDocMeta = useMemo(() => {
    return DOC_TYPE_CATALOG.find((d) => d.key === printDocKey) ?? DOC_TYPE_CATALOG[0];
  }, [printDocKey]);

  const effectiveScope: 'individual' | 'department' =
    printDocKey === 'registration' && !isStudentSession ? registrationScope : 'individual';

  const activeReceiptInvoice = useMemo(() => {
    return (
      invoices.find((i) => i.receiptId === selectedReceiptId) ??
      invoices.find((i) => i.status === 'paid') ??
      invoices[0]
    );
  }, [invoices, selectedReceiptId]);

  const selectedAccreditationTerm =
    academicTerms.find((t) => t.id === accreditationTermId) ?? academicTerms[0];
  const selectedAccreditationTermLabel = selectedAccreditationTerm
    ? `${selectedAccreditationTerm.label} (${selectedAccreditationTerm.year})`
    : 'فصل الخريف 2026 (2026-2027)';

  const accreditationReport = useMemo(
    () =>
      computeAccreditationComplianceReport({
        schoolScope: accreditationSchoolScope,
        academicTermLabel: selectedAccreditationTermLabel,
        academicEngineConfig,
        vpDecisions,
        programCourses,
        coordinatorSyllabi,
        coordinatorEquivalencies,
        facultyMembers,
        departmentStudentFiles: unifiedStudentFiles,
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
      }),
    [
      accreditationSchoolScope,
      selectedAccreditationTermLabel,
      academicEngineConfig,
      vpDecisions,
      programCourses,
      coordinatorSyllabi,
      coordinatorEquivalencies,
      facultyMembers,
      unifiedStudentFiles,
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
    ],
  );

  const docRefCode = useMemo(() => {
    if (printDocKey === 'accreditation_compliance') {
      return accreditationReport.refCode;
    }
    const suffix = selectedStudentFile.studentId.split('-').pop() || '1042';
    if (printDocKey === 'registration') {
      return effectiveScope === 'department' ? 'REG-DEPT-FALL26-501' : `REG-2026-${suffix}`;
    }
    if (printDocKey === 'progress') return `PRG-2026-${suffix}`;
    if (printDocKey === 'certificate') return `VER-LA-2026-${suffix}`;
    if (printDocKey === 'receipt') {
      return activeReceiptInvoice?.status === 'paid'
        ? activeReceiptInvoice.receiptId || 'RCP-2026-4090'
        : activeReceiptInvoice?.id || `INV-2026-${suffix}`;
    }
    return `TRN-2026-${suffix}`;
  }, [
    printDocKey,
    accreditationReport.refCode,
    effectiveScope,
    selectedStudentFile.studentId,
    activeReceiptInvoice,
  ]);

  const pdfFilename = useMemo(() => {
    if (printDocKey === 'accreditation_compliance') {
      return `Academic_Accreditation_Compliance_${accreditationReport.refCode}.pdf`;
    }
    if (printDocKey === 'registration' && effectiveScope === 'department') {
      return 'Department_Course_Registration_Report_Fall_2026.pdf';
    }
    const prefixMap: Record<PrintDocKey, string> = {
      registration: 'Student_Registration_Report',
      progress: 'Academic_Progress_Report',
      transcript: 'Official_Transcript',
      certificate: 'Graduation_Statement',
      receipt: 'Payment_Receipt',
      accreditation_compliance: 'Academic_Accreditation_Compliance',
    };
    return `${prefixMap[printDocKey]}_${selectedStudentFile.studentId}.pdf`;
  }, [
    printDocKey,
    accreditationReport.refCode,
    effectiveScope,
    selectedStudentFile.studentId,
  ]);

  const departmentSummary = useMemo(() => {
    const totalStudents = studentEnrollmentQueue.length;
    const approved = studentEnrollmentQueue.filter((r) => r.deptStatus === 'approved');
    const pending = studentEnrollmentQueue.filter((r) => r.deptStatus === 'pending');
    const returned = studentEnrollmentQueue.filter((r) => r.deptStatus === 'returned');
    const totalCredits = studentEnrollmentQueue.reduce(
      (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
      0,
    );
    const approvedCredits = approved.reduce(
      (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
      0,
    );
    return {
      totalStudents,
      approvedCount: approved.length,
      pendingCount: pending.length,
      returnedCount: returned.length,
      totalCredits,
      approvedCredits,
    };
  }, [studentEnrollmentQueue]);

  const selectedCoursesCredits = useMemo(() => {
    if (selectedEnrollment) {
      return selectedEnrollment.courses.reduce((sum, c) => sum + c.credits, 0);
    }
    if (selectedStudentFile.studentId === 'LA-2025-1042') {
      return offeredCourses.filter((c) => c.selected).reduce((sum, c) => sum + c.credits, 0);
    }
    return 0;
  }, [selectedEnrollment, selectedStudentFile.studentId, offeredCourses]);

  const courseworkProgressPct = Math.min(
    100,
    Math.round(
      (selectedStudentFile.completedCredits / Math.max(1, selectedStudentFile.requiredCredits)) * 100,
    ),
  );

  const studentAlumniRecord = alumniCandidates.find(
    (c) => c.studentId === selectedStudentFile.studentId,
  );
  const studentFinanceAccount = financeAccounts.find(
    (a) => a.studentId === selectedStudentFile.studentId,
  );
  const studentLifecycleCard = studentLifecycleCards.find(
    (c) => c.studentId === selectedStudentFile.studentId,
  );

  const gradDocEligibility = useMemo(
    () =>
      evaluateGraduateDocumentEligibility({
        studentId: selectedStudentFile.studentId,
        studentFile: selectedStudentFile,
        alumniRecord: studentAlumniRecord,
        financeAccount: studentFinanceAccount,
        lifecycleCard: studentLifecycleCard,
        deptGradeSheets,
        engineConfig: academicEngineConfig,
        isPrimaryStudent: selectedStudentFile.studentId === 'LA-2025-1042',
        primaryInvoices: invoices,
        primaryTuitionPaid: tuitionPaid,
        primaryLibraryDeposited: libraryDeposited,
        primaryTranscript: livePrimaryTranscript,
      }),
    [
      selectedStudentFile,
      studentAlumniRecord,
      studentFinanceAccount,
      studentLifecycleCard,
      deptGradeSheets,
      academicEngineConfig,
      invoices,
      tuitionPaid,
      libraryDeposited,
      livePrimaryTranscript,
    ],
  );

  const isGraduateProtectedDoc =
    printDocKey === 'certificate' || printDocKey === 'transcript';
  const canPrintCurrentDoc = !isGraduateProtectedDoc || gradDocEligibility.eligible;

  const isDefenseApproved =
    selectedStudentFile.studentId === 'LA-2025-1042'
      ? Boolean(vpDecisions['ahmed_defense'])
      : selectedStudentFile.researchProgress >= 95;

  const visibleDocTypes = isStudentSession
    ? DOC_TYPE_CATALOG.filter((d) => d.key !== 'accreditation_compliance')
    : DOC_TYPE_CATALOG;

  const triggerSystemPrint = (mode: 'print' | 'pdf') => {
    if (!canPrintCurrentDoc) {
      recordAuditAction(
        userProfile?.displayName || 'مركز الطباعة والوثائق (REG-PRT-01)',
        'صلاحية',
        `منع طباعة ${activeDocMeta.arLabel} للطالب ${selectedStudentFile.studentName} (${selectedStudentFile.studentId}) لعدم استيفاء شروط الخريجين (${gradDocEligibility.passedCount}/5)`,
      );
      showToast(gradDocEligibility.blockingSummaryAr);
      return;
    }

    const previousTitle = document.title;
    document.title = pdfFilename.replace(/\.pdf$/i, '');
    setPrintedCount((prev) => prev + 1);

    const actorLabel = isStudentSession
      ? `${selectedStudentFile.studentName} (${selectedStudentFile.studentId})`
      : sessionRole === PortalRole.Leadership
        ? userProfile?.displayName || 'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)'
        : 'مركز الطباعة والوثائق (REG-PRT-01)';

    recordAuditAction(
      actorLabel,
      'اعتماد',
      mode === 'pdf'
        ? `تصدير ملف PDF منسق للطباعة: ${activeDocMeta.arLabel} (${pdfFilename})`
        : `طباعة وثيقة أكاديمية رسمية: ${activeDocMeta.arLabel} (${docRefCode})`,
    );

    showToast(
      mode === 'pdf'
        ? `جهزت الوثيقة للتصدير (${pdfFilename}) — اختر "حفظ كـ PDF" في نافذة الطباعة.`
        : `تم تجهيز الوثيقة (${docRefCode}) وإرسالها للطباعة بتنسيق A4.`,
    );

    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.setTimeout(() => {
      document.title = previousTitle;
    }, 3000);

    window.print();
  };

  const registrationPhase = semesterPhases.find((p) => p.id === 2);

  return (
    <PortalLayout
      role={activeRole}
      title="مركز التصدير والطباعة الأكاديمية (PDF / A4)"
      subtitle="معاينة وتصدير تقارير تسجيل المواد، التقدم الدراسي والبحثي، وكشوف الدرجات بتنسيق طباعة معتمد وفق اللائحة 501"
    >
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Left Controls & Queue (Hidden in print) */}
        <aside className="print:hidden xl:col-span-4 flex flex-col gap-gutter-md">
          {/* Quick Return + Print Count */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                نوع الوثيقة والتقرير
              </h2>
              <button
                type="button"
                onClick={() => navigate(returnTarget.screen)}
                className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                {returnTarget.label}
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              {visibleDocTypes.map((doc) => {
                const selected = doc.key === activeDocMeta.key;
                return (
                  <button
                    key={doc.key}
                    type="button"
                    onClick={() => setPrintDocKey(doc.key)}
                    className={`w-full text-right p-gutter-sm rounded border transition-colors duration-state-change flex items-center justify-between gap-gutter-sm ${
                      selected
                        ? 'bg-light-surface-container-low border-light-primary text-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-md truncate">
                        {docLang === 'en' ? doc.enLabel : doc.arLabel}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {doc.subtitleAr}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      picture_as_pdf
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student or Institutional Accreditation Scope Controls */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {printDocKey === 'accreditation_compliance'
                ? 'نطاق تقرير الاعتماد والامتثال'
                : 'نطاق التقرير والطالب المستهدف'}
            </h2>

            {printDocKey === 'accreditation_compliance' ? (
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="pdf-accreditation-school"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    المدرسة العلمية
                  </label>
                  <SearchableSelect
                    id="pdf-accreditation-school"
                    value={accreditationSchoolScope}
                    onChange={(e) => setAccreditationSchoolScope(e.target.value)}
                    searchPlaceholder="ابحث عن المدرسة العلمية..."
                    className="w-full"
                  >
                    <option value="all">كافة المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
                    {ACADEMY_SCHOOLS.map((school) => (
                      <option key={school} value={school}>
                        {school}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="pdf-accreditation-term"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    الفصل والعام الجامعي
                  </label>
                  <SearchableSelect
                    id="pdf-accreditation-term"
                    value={accreditationTermId}
                    onChange={(e) => setAccreditationTermId(e.target.value)}
                    searchPlaceholder="اختر الفصل..."
                    className="w-full"
                  >
                    {academicTerms.map((term) => (
                      <option key={term.id} value={term.id}>
                        {term.label} · {term.year}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    مؤشر الامتثال الحي
                  </span>
                  <span className="font-mono text-title-md text-light-primary tabular-nums">
                    {accreditationReport.overallScore}%
                  </span>
                </div>
              </div>
            ) : !isStudentSession ? (
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="pdf-student-select" className="font-label text-label-md text-light-on-surface">
                  ملف الطالب
                </label>
                <SearchableSelect
                  id="pdf-student-select"
                  value={selectedStudentFile.studentId}
                  onChange={(e) => {
                    setPrintStudentId(e.target.value);
                    if (printDocKey === 'registration') {
                      setRegistrationScope('individual');
                    }
                  }}
                  searchPlaceholder="ابحث باسم الطالب أو الرقم الجامعي..."
                  className="w-full"
                >
                  {unifiedStudentFiles.map((file) => (
                    <option key={file.studentId} value={file.studentId} data-keywords={file.programName}>
                      {file.studentId} — {file.studentName}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
            ) : (
              <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  ملف الطالب النشط
                </span>
                <span className="font-body text-body-md text-light-on-surface block">
                  {selectedStudentFile.studentName}
                </span>
                <span className="font-mono text-body-sm text-light-primary tabular-nums">
                  {selectedStudentFile.studentId}
                </span>
              </div>
            )}

            {printDocKey === 'registration' && !isStudentSession && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  نطاق تقرير التسجيل
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => setRegistrationScope('individual')}
                    className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap transition-colors ${
                      registrationScope === 'individual'
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    استمارة قيد طالب
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegistrationScope('department')}
                    className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap transition-colors ${
                      registrationScope === 'department'
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    تقرير القسم الشامل
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="pdf-lang" className="font-label text-label-md text-light-on-surface">
                لغة الطباعة
              </label>
              <SearchableSelect
                id="pdf-lang"
                value={docLang}
                onChange={(e) => setDocLang(e.target.value as 'ar' | 'en')}
                searchPlaceholder="ابحث في لغة الطباعة..."
                className="w-full"
              >
                <option value="ar">العربية (الصيغة المعتمدة)</option>
                <option value="en">الإنجليزية (للمراسلات والمعادلة)</option>
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
              <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">
                  تضمين رمز التحقق الرقمي (QR)
                </span>
                <input
                  type="checkbox"
                  checked={includeQr}
                  onChange={(e) => setIncludeQr(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">
                  تضمين ختم الاعتماد المؤسسي
                </span>
                <input
                  type="checkbox"
                  checked={includeSeal}
                  onChange={(e) => setIncludeSeal(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface">
                  تضمين حقول التوقيع والاعتماد
                </span>
                <input
                  type="checkbox"
                  checked={includeSignatures}
                  onChange={(e) => setIncludeSignatures(e.target.checked)}
                />
              </label>
            </div>

            {isGraduateProtectedDoc && !gradDocEligibility.eligible && (
              <div
                role="alert"
                className="p-gutter-sm rounded border border-light-error/50 bg-light-error-container text-light-on-error-container flex flex-col gap-1.5"
              >
                <div className="flex items-center gap-1.5 font-label text-label-md">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    lock
                  </span>
                  <span>
                    الطباعة مقفلة ({gradDocEligibility.passedCount}/{gradDocEligibility.totalGates} شروط متحققة)
                  </span>
                </div>
                <p className="font-body text-body-xs leading-relaxed">
                  لا يمكن طباعة الإفادة النهائية أو كشف درجات الخريج إلا للخريجين الفعليين المستوفين لجميع الضوابط.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                disabled={!canPrintCurrentDoc}
                onClick={() => triggerSystemPrint('pdf')}
                className={`w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
                  canPrintCurrentDoc
                    ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    : 'bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant cursor-not-allowed opacity-70'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {canPrintCurrentDoc ? 'picture_as_pdf' : 'lock'}
                </span>
                <span>
                  {canPrintCurrentDoc ? 'تصدير كملف PDF منسق (A4)' : 'التصدير مقفل حتى التخرج والبراءة'}
                </span>
              </button>
              <button
                type="button"
                disabled={!canPrintCurrentDoc}
                onClick={() => triggerSystemPrint('print')}
                className={`w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border font-label text-label-md whitespace-nowrap ${
                  canPrintCurrentDoc
                    ? 'border-light-outline-variant text-light-primary hover:bg-light-surface-container-low'
                    : 'border-light-outline-variant text-light-on-surface-variant cursor-not-allowed opacity-70'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {canPrintCurrentDoc ? 'print' : 'block'}
                </span>
                <span>{canPrintCurrentDoc ? 'طباعة الوثيقة مباشرة' : 'الطباعة المباشرة محظورة'}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Live A4 Preview & Printable Sheet */}
        <div className="xl:col-span-8 print:col-span-12 flex flex-col gap-gutter-sm">
          {/* Toolbar */}
          <div className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-light-primary text-[20px] shrink-0" aria-hidden="true">
                description
              </span>
              <span className="font-mono text-mono-md text-light-on-surface truncate">
                {pdfFilename}
              </span>
            </div>
            <div className="flex items-center gap-gutter-md shrink-0">
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                A4 عمودي · إصدارات اليوم: {printedCount}
              </span>
              <div className="flex items-center gap-gutter-xs bg-light-surface-container-low rounded px-gutter-xs py-0.5 border border-light-outline-variant">
                <button
                  type="button"
                  aria-label="تصغير المعاينة"
                  onClick={() => setZoomPercent((z) => Math.max(85, z - 10))}
                  className="px-1.5 font-mono text-body-md text-light-on-surface hover:text-light-primary"
                >
                  -
                </button>
                <span className="font-mono text-body-sm tabular-nums">{zoomPercent}%</span>
                <button
                  type="button"
                  aria-label="تكبير المعاينة"
                  onClick={() => setZoomPercent((z) => Math.min(115, z + 10))}
                  className="px-1.5 font-mono text-body-md text-light-on-surface hover:text-light-primary"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Paper Canvas Container */}
          <div className="bg-light-surface-container-high print:bg-transparent border border-light-outline-variant print:border-0 rounded-md p-gutter-lg print:p-0 flex justify-center">
            {printDocKey === 'accreditation_compliance' ? (
              <AccreditationComplianceReportSheet
                report={accreditationReport}
                docLang={docLang}
                includeQr={includeQr}
                includeSeal={includeSeal}
                includeSignatures={includeSignatures}
                zoomPercent={zoomPercent}
              />
            ) : (
              <article
                dir={docLang === 'en' ? 'ltr' : 'rtl'}
                className={`print-a4-sheet w-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-xl flex flex-col gap-gutter-lg transition-all ${
                  zoomPercent <= 90 ? 'max-w-2xl' : zoomPercent >= 110 ? 'max-w-5xl' : 'max-w-4xl'
                }`}
              >
              {/* Official Institutional A4 Letterhead */}
              <header className="print-avoid-break flex items-start justify-between gap-gutter-md pb-gutter-md border-b-2 border-light-primary">
                <div className="flex items-center gap-gutter-sm">
                  <AcademyLogo sizeClass="w-16 h-16" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {docLang === 'en' ? 'State of Libya · Ministry of Higher Education' : 'دولة ليبيا · وزارة التعليم العالي والبحث العلمي'}
                    </span>
                    <h3 className="font-headline text-title-lg text-light-primary leading-tight">
                      {docLang === 'en'
                        ? 'Libyan Academy for Graduate Studies'
                        : 'الأكاديمية الليبية للدراسات العليا — جنزور'}
                    </h3>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {docLang === 'en'
                        ? 'Academic Regulation No. 501 — General Registrar & Scientific Departments'
                        : 'منظومة اللائحة 501 — الأقسام العلمية ومكتب المسجل العام'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 text-left">
                  <span className={`font-label text-label-sm ${canPrintCurrentDoc ? 'text-success' : 'text-light-error'}`}>
                    {canPrintCurrentDoc
                      ? docLang === 'en'
                        ? 'OFFICIAL VERIFIED DOCUMENT'
                        : 'وثيقة رسمية معتمدة للطباعة'
                      : docLang === 'en'
                        ? 'LOCKED — INELIGIBLE FOR GRADUATE PRINT'
                        : 'وثيقة مقفلة — غير مؤهل لطباعة وثائق التخرج'}
                  </span>
                  <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                    {docRefCode}
                  </span>
                  <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    {docLang === 'en' ? 'Term: Fall 2026 · 2026-12-03' : 'خريف 2026 · 2026/12/03'}
                  </span>
                </div>
              </header>

              {/* Document Title Banner */}
              <div className="print-avoid-break flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
                  <h4 className="font-headline text-headline-md text-light-on-surface">
                    {docLang === 'en' ? activeDocMeta.enTitle : activeDocMeta.arTitle}
                  </h4>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {docLang === 'en'
                      ? 'A4 Official Export Format'
                      : 'نموذج التصدير والطباعة القياسي A4'}
                  </span>
                </div>

                {/* Metadata Grid (Shown for individual reports or department summary header) */}
                {effectiveScope === 'department' && printDocKey === 'registration' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Academic Department' : 'القسم العلمي'}
                      </span>
                      <span className="font-body text-title-md text-light-on-surface">
                        {docLang === 'en' ? 'Software Engineering & CS' : 'هندسة البرمجيات وعلوم الحاسوب'}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Total Requests' : 'إجمالي الطلبات'}
                      </span>
                      <span className="font-mono text-title-md text-light-primary tabular-nums">
                        {departmentSummary.totalStudents}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Approved Credits' : 'الساعات المعتمدة'}
                      </span>
                      <span className="font-mono text-title-md text-success tabular-nums">
                        {departmentSummary.approvedCredits} / {departmentSummary.totalCredits}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Enrollment Window' : 'نافذة التسجيل'}
                      </span>
                      <span className="font-label text-label-md text-light-on-surface">
                        {isEnrollmentCalendarWindowOpen
                          ? docLang === 'en'
                            ? 'Open (Active)'
                            : 'مفتوحة ضمن المواعيد'
                          : docLang === 'en'
                            ? 'Closed'
                            : 'مغلقة'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Student Full Name' : 'اسم الطالب الرباعي'}
                      </span>
                      <span className="font-body text-title-md text-light-on-surface">
                        {selectedStudentFile.studentName}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'University ID' : 'الرقم الجامعي'}
                      </span>
                      <span className="font-mono text-mono-md text-light-primary tabular-nums">
                        {selectedStudentFile.studentId}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Cumulative GPA' : 'المعدل التراكمي'}
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {selectedStudentFile.gpa} / 4.00
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Graduate Program' : 'البرنامج العلمي والتخصص'}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface">
                        {selectedStudentFile.programName}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Academic Standing' : 'الوضع الأكاديمي'}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface">
                        {selectedStudentFile.academicStatus}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* ===================== REPORT BODY 1A: INDIVIDUAL STUDENT REGISTRATION ===================== */}
              {printDocKey === 'registration' && effectiveScope === 'individual' && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm border border-light-outline-variant rounded p-gutter-md">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Enrolled Credits' : 'الساعات المسجلة'}
                      </span>
                      <span className="font-mono text-title-md text-light-primary tabular-nums">
                        {selectedCoursesCredits} / 12
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Advisor Approval' : 'اعتماد المشرف'}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface">
                        {selectedEnrollment?.advisorStatus ||
                          (registrationConfirmed ? 'تم الإرسال للمشرف' : 'معتمد أكاديمياً')}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Department Decision' : 'قرار رئيس القسم'}
                      </span>
                      <span
                        className={`font-label text-label-sm ${
                          selectedEnrollment?.deptStatus === 'approved'
                            ? 'text-success'
                            : selectedEnrollment?.deptStatus === 'returned'
                              ? 'text-light-error'
                              : 'text-warning'
                        }`}
                      >
                        {selectedEnrollment
                          ? getDeptDecisionLabel(selectedEnrollment.deptStatus, docLang)
                          : docLang === 'en'
                            ? 'Registered'
                            : 'مسجل بالسجل العام'}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Schedule Verification' : 'مطابقة الجدول الفصلي'}
                      </span>
                      <span
                        className={`font-body text-body-sm ${
                          selectedEnrollment?.hasScheduleConflict ? 'text-light-error' : 'text-success'
                        }`}
                      >
                        {selectedEnrollment?.hasScheduleConflict
                          ? docLang === 'en'
                            ? 'Conflict Detected'
                            : 'تعارض زمني يتطلب معالجة'
                          : docLang === 'en'
                            ? 'Zero Time Conflicts'
                            : 'متوافق (0 تعارضات)'}
                      </span>
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                    <table className="w-full text-right border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                            {docLang === 'en' ? 'Code' : 'الرمز'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                            {docLang === 'en' ? 'Course Title' : 'اسم المقرر الدراسي'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                            {docLang === 'en' ? 'Cr.' : 'الساعات'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                            {docLang === 'en' ? 'Schedule' : 'التوقيت المعتمد'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                            {docLang === 'en' ? 'Room & Instructor' : 'القاعة وأستاذ المادة'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {(selectedEnrollment?.courses && selectedEnrollment.courses.length > 0
                          ? selectedEnrollment.courses
                          : offeredCourses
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
                              }))
                        ).map((course, idx) => {
                          const multiCodes = getMultiGroupCourseCodes(approvedSemesterSchedule);
                          const showGroup = multiCodes.has(course.code) && Boolean(course.groupCode);
                          return (
                            <tr key={`${course.code}-${course.groupCode || 'single'}-${idx}`}>
                              <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-primary tabular-nums whitespace-nowrap">
                                {course.code}
                                {showGroup ? ` (${course.groupCode})` : ''}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface">
                                {course.name}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                {course.credits}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm tabular-nums">
                                {course.schedule}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                {course.room} · {course.instructor}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="print-avoid-break p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1 font-body text-body-sm text-light-on-surface">
                    <span className="font-label text-label-md text-light-primary">
                      {docLang === 'en'
                        ? 'Regulation 501 Enrollment Verification Notes'
                        : 'إقرار وضوابط القيد وفق اللائحة 501'}
                    </span>
                    <p>
                      {docLang === 'en'
                        ? `Credit load (${selectedCoursesCredits} credits) complies with Article 12 limits (6–12 credits per semester). Calendar phase: ${
                            registrationPhase?.name || 'Semester Registration'
                          }.`
                        : `النصاب المسجل (${selectedCoursesCredits} ساعات معتمدة) خاضع لأحكام المادة 12 من اللائحة 501 (6–12 ساعة). حالة السداد والتجديد: ${
                            tuitionPaid ? 'مسدد ومجدد' : renewalStatus === 'frozen' ? 'إيقاف قيد مؤقت' : 'قيد استكمال السداد'
                          }.`}
                    </p>
                  </div>
                </div>
              )}

              {/* ===================== REPORT BODY 1B: DEPARTMENT FULL REGISTRATION SUMMARY ===================== */}
              {printDocKey === 'registration' && effectiveScope === 'department' && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="print-avoid-break grid grid-cols-4 gap-gutter-sm border border-light-outline-variant rounded p-gutter-md">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        معتمدة نهائياً
                      </span>
                      <span className="font-mono text-title-md text-success tabular-nums">
                        {departmentSummary.approvedCount}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        بانتظار القسم
                      </span>
                      <span className="font-mono text-title-md text-warning tabular-nums">
                        {departmentSummary.pendingCount}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        مُرجعة للمراجعة
                      </span>
                      <span className="font-mono text-title-md text-light-error tabular-nums">
                        {departmentSummary.returnedCount}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        مقررات الجدول الفصلي
                      </span>
                      <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                        {approvedSemesterSchedule.length}
                      </span>
                    </div>
                  </div>

                  {/* Roster Table */}
                  <div className="flex flex-col gap-1">
                    <h5 className="font-label text-label-md text-light-primary">
                      {docLang === 'en'
                        ? 'Department Student Enrollment Roster — Fall 2026'
                        : 'كشف حصر قيد الطلبة في المواد الدراسية — فصل الخريف 2026'}
                    </h5>
                    <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              الرقم الجامعي
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              اسم الطالب والبرنامج
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              المقررات المقيدة
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              الساعات
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              حالة القرار
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {studentEnrollmentQueue.map((req) => {
                            const cr = req.courses.reduce((sum, c) => sum + c.credits, 0);
                            return (
                              <tr key={req.studentId}>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-primary tabular-nums">
                                  {req.studentId}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                                  <span className="block text-light-on-surface">{req.studentName}</span>
                                  <span className="text-light-on-surface-variant">{req.programName}</span>
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                  {req.courses.map((c) => c.code).join('، ')}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                  {cr}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  <span
                                    className={
                                      req.deptStatus === 'approved'
                                        ? 'text-success'
                                        : req.deptStatus === 'returned' || req.hasScheduleConflict
                                          ? 'text-light-error'
                                          : 'text-warning'
                                    }
                                  >
                                    {getDeptDecisionLabel(req.deptStatus, docLang)}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Schedule Occupancy Table */}
                  <div className="print-avoid-break flex flex-col gap-1">
                    <h5 className="font-label text-label-md text-light-primary">
                      {docLang === 'en'
                        ? 'Approved Semester Schedule Capacity Summary'
                        : 'ملخص إشغال المقررات في الجدول الفصلي المعتمد'}
                    </h5>
                    <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              المقرر
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              التوقيت والقاعة
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              أستاذ المادة
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              السعة
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {approvedSemesterSchedule.slice(0, 8).map((slot, idx) => {
                            const multiCodes = getMultiGroupCourseCodes(approvedSemesterSchedule);
                            const showGroup = multiCodes.has(slot.code) && Boolean(slot.groupCode);
                            return (
                              <tr key={`${slot.id || `${slot.code}-${slot.groupCode || 'single'}`}-${idx}`}>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                                  <span className="font-mono text-light-primary tabular-nums">
                                    {slot.code}
                                    {showGroup ? ` (${slot.groupCode})` : ''}
                                  </span>{' '}
                                  — {slot.name}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm tabular-nums">
                                  {slot.scheduleLabel} · {slot.room}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                  {slot.instructor}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                  {slot.baseEnrolled} / {slot.maxSeats}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ===================== REPORT BODY 2: ACADEMIC & RESEARCH PROGRESS REPORT ===================== */}
              {printDocKey === 'progress' && (
                <div className="flex flex-col gap-gutter-md">
                  {/* Academic & Research Progress KPIs */}
                  <div className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm border border-light-outline-variant rounded p-gutter-md">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Completed Credits' : 'الساعات المنجزة'}
                      </span>
                      <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                        {selectedStudentFile.completedCredits} / {selectedStudentFile.requiredCredits}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Coursework Completion' : 'إنجاز المقررات'}
                      </span>
                      <span className="font-mono text-title-md text-light-primary tabular-nums">
                        {courseworkProgressPct}%
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Research Progress' : 'تقدم المرحلة البحثية'}
                      </span>
                      <span className="font-mono text-title-md text-success tabular-nums">
                        {selectedStudentFile.researchProgress}%
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Plagiarism Similarity' : 'فحص الاقتباس'}
                      </span>
                      <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                        {selectedStudentFile.plagiarismRate}%
                      </span>
                    </div>
                  </div>

                  {/* Progress Bars */}
                  <div className="print-avoid-break border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between font-body text-body-sm">
                        <span>
                          {docLang === 'en'
                            ? 'Required & Elective Coursework Credits'
                            : 'متطلبات المقررات الإجبارية والتخصصية'}
                        </span>
                        <span className="font-mono font-bold tabular-nums">{courseworkProgressPct}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-light-surface-container-low border border-light-outline-variant rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-light-primary"
                          style={{ width: `${courseworkProgressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between font-body text-body-sm">
                        <span>
                          {docLang === 'en'
                            ? 'Scientific Thesis / Dissertation Milestone Completion'
                            : 'نسبة إنجاز الرسالة العلمية ومتطلبات المناقشة'}
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {selectedStudentFile.researchProgress}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-light-surface-container-low border border-light-outline-variant rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-success"
                          style={{ width: `${selectedStudentFile.researchProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Thesis & Supervision Summary */}
                  <div className="print-avoid-break bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary">
                        {docLang === 'en'
                          ? 'Research Track & Thesis Metadata'
                          : 'بيانات الرسالة العلمية والإشراف'}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        {selectedStudentFile.libraryDeposited
                          ? docLang === 'en'
                            ? 'Deposited at Central Library'
                            : 'تم الإيداع بالمكتبة المركزية'
                          : docLang === 'en'
                            ? 'Under Active Supervision'
                            : 'قيد الإعداد والمتابعة العلمية'}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface">
                      <strong>{docLang === 'en' ? 'Thesis Title: ' : 'عنوان البحث: '}</strong>
                      {selectedStudentFile.thesisTitle}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {docLang === 'en' ? 'Supervisor: ' : 'المشرف العلمي: '}
                      {selectedStudentFile.supervisorName} ·{' '}
                      {docLang === 'en' ? 'Current Stage: ' : 'المرحلة الحالية: '}
                      {selectedStudentFile.researchStage} ·{' '}
                      {docLang === 'en' ? 'Approved Periodic Reports: ' : 'تقارير المتابعة المعتمدة: '}
                      {selectedStudentFile.reportsCompleted}
                      {isDefenseApproved
                        ? docLang === 'en'
                          ? ' · Defense Approved'
                          : ' · معتمدة للمناقشة'
                        : ''}
                    </p>
                  </div>

                  {/* Completed Courses Table */}
                  <div className="flex flex-col gap-1">
                    <h5 className="font-label text-label-md text-light-primary">
                      {docLang === 'en'
                        ? 'Completed Coursework & Recorded Grades'
                        : 'سجل المقررات المنجزة والتقديرات الفصلية'}
                    </h5>
                    <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              {docLang === 'en' ? 'Term' : 'الفصل'}
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              {docLang === 'en' ? 'Course' : 'المقرر'}
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              {docLang === 'en' ? 'Credits' : 'الساعات'}
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              {docLang === 'en' ? 'Score / Grade' : 'الدرجة والتقدير'}
                            </th>
                            <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                              {docLang === 'en' ? 'Status' : 'الحالة'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {selectedStudentFile.transcript.map((rec, idx) => {
                            const isSuperseded = selectedTranscriptMeta.supersededKeys.has(
                              buildTranscriptRecordKey(rec, idx),
                            );
                            return (
                              <tr key={`${rec.term}-${rec.code}-${idx}`} className={isSuperseded ? 'opacity-75' : ''}>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                  {rec.term}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                                  <span className="font-mono text-light-primary tabular-nums">
                                    {rec.code}
                                  </span>{' '}
                                  — {rec.name}
                                  {isSuperseded && (
                                    <span className="block font-body text-label-sm text-light-on-surface-variant">
                                      {docLang === 'en'
                                        ? '(Prior attempt superseded by latest grade)'
                                        : '(محاولة سابقة مستبدلة بالأحدث)'}
                                    </span>
                                  )}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                  {rec.credits}
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm font-bold tabular-nums">
                                  {rec.score} ({rec.letter})
                                </td>
                                <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-success">
                                  {isSuperseded
                                    ? docLang === 'en'
                                      ? 'Superseded'
                                      : 'مستبدلة بالأحدث'
                                    : rec.status}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <GpaIntegrityNotice
                      variant="compact"
                      lang={docLang}
                      className="mt-gutter-xs print-avoid-break"
                    />
                  </div>

                  {/* Periodic Supervision Reports for LA-2025-1042 or Milestone Summary */}
                  {selectedStudentFile.studentId === 'LA-2025-1042' &&
                    supervisionReports.length > 0 && (
                      <div className="print-avoid-break flex flex-col gap-1">
                        <h5 className="font-label text-label-md text-light-primary">
                          {docLang === 'en'
                            ? 'Approved Periodic Supervision Reports'
                            : 'تقارير المتابعة الدورية المعتمدة من المشرف'}
                        </h5>
                        <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                          <table className="w-full text-right border-collapse">
                            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                              <tr>
                                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  الرمز
                                </th>
                                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  عنوان التقرير المرحلي
                                </th>
                                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  التاريخ
                                </th>
                                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  نسبة الإنجاز
                                </th>
                                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                                  الاعتماد
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant">
                              {supervisionReports.map((rep) => (
                                <tr key={rep.id}>
                                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-primary tabular-nums">
                                    {rep.id}
                                  </td>
                                  <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                                    {rep.title}
                                  </td>
                                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                    {rep.date}
                                  </td>
                                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                    {rep.progress}%
                                  </td>
                                  <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-success">
                                    {rep.status}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* ===================== GRADUATE DOCUMENT LOCK GUARD (REPORT BODY 3 & 4) ===================== */}
              {isGraduateProtectedDoc && !gradDocEligibility.eligible && (
                <div className="print:hidden flex flex-col gap-gutter-md p-gutter-lg rounded border border-light-error/50 bg-light-error-container text-light-on-error-container">
                  <div className="flex items-start gap-gutter-sm">
                    <span className="material-symbols-outlined text-[24px] shrink-0 mt-0.5" aria-hidden="true">
                      gpp_bad
                    </span>
                    <div className="flex flex-col gap-1">
                      <h5 className="font-headline text-title-md">
                        {docLang === 'en'
                          ? 'Printing Locked — Strict Graduate Verification Required'
                          : 'تعذر إصدار وطباعة الوثيقة — الطالب غير مستوفٍ لشروط الخريجين الخمسة'}
                      </h5>
                      <p className="font-body text-body-sm leading-relaxed">
                        {docLang === 'en'
                          ? 'Final Graduation Statements and Official Graduate Transcripts can only be printed for actual graduates who have completed all requirements, received final approved results, hold Graduated status, paid all fees in full, and completed institutional clearance.'
                          : 'تنص الضوابط المعتمدة على أنه لا يمكن طباعة الإفادة النهائية أو كشف درجات الخريج إلا للخريجين الفعليين الذين استكملوا متطلبات التخرج، وتم اعتماد نتائجهم، وأصبحت حالتهم "خريج"، ودفعوا الرسوم كاملة، وتم إخلاء طرفهم بالكامل.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xs bg-light-surface-container-lowest text-light-on-surface p-gutter-md rounded border border-light-outline-variant">
                    {gradDocEligibility.checks.map((chk) => (
                      <div
                        key={chk.key}
                        className="flex items-start gap-2 p-2 rounded border border-light-outline-variant bg-light-surface-container-low"
                      >
                        <span
                          className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                            chk.passed ? 'text-success' : 'text-light-error'
                          }`}
                          aria-hidden="true"
                        >
                          {chk.passed ? 'check_circle' : 'cancel'}
                        </span>
                        <div className="min-w-0">
                          <span className="font-label text-label-md block">
                            {docLang === 'en' ? chk.labelEn : chk.labelAr}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant block">
                            {docLang === 'en' ? chk.detailEn : chk.detailAr}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ===================== REPORT BODY 3: OFFICIAL TRANSCRIPT ===================== */}
              {printDocKey === 'transcript' && gradDocEligibility.eligible && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                    <table className="w-full text-right border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Term' : 'الفصل'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Code' : 'الرمز'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Course' : 'المقرر'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Credits' : 'الساعات'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Grade' : 'التقدير'}
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-md">
                            {docLang === 'en' ? 'Status' : 'الحالة'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {selectedStudentFile.transcript.map((rec, idx) => {
                          const isSuperseded = selectedTranscriptMeta.supersededKeys.has(
                            buildTranscriptRecordKey(rec, idx),
                          );
                          return (
                            <tr key={`${rec.term}-${rec.code}-${idx}`} className={isSuperseded ? 'opacity-75' : ''}>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                {rec.term}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-primary tabular-nums">
                                {rec.code}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                                <span>{rec.name}</span>
                                {isSuperseded && (
                                  <span className="block font-body text-label-sm text-light-on-surface-variant">
                                    {docLang === 'en'
                                      ? '(Prior attempt superseded by latest grade)'
                                      : '(محاولة سابقة مستبدلة بالأحدث)'}
                                  </span>
                                )}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                                {rec.credits}
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm font-bold tabular-nums">
                                {rec.letter} ({rec.score})
                              </td>
                              <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-success">
                                {isSuperseded
                                  ? docLang === 'en'
                                    ? 'Superseded'
                                    : 'مستبدلة بالأحدث'
                                  : rec.status}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface">
                    {docLang === 'en'
                      ? `Cumulative GPA: ${selectedStudentFile.gpa} / 4.00 — Completed Credits: ${selectedStudentFile.completedCredits} of ${selectedStudentFile.requiredCredits} required credits under Regulation 501 (Minimum graduate passing grade: 70% / B-).`
                      : `المعدل التراكمي العام: ${selectedStudentFile.gpa} / 4.00 — إجمالي الساعات المنجزة: ${selectedStudentFile.completedCredits} من أصل ${selectedStudentFile.requiredCredits} ساعة معتمدة وفق اللائحة 501 (الحد الأدنى للنجاح 70% بتقدير B-).`}
                  </p>
                  <GpaIntegrityNotice
                    variant="banner"
                    lang={docLang}
                    supersededCount={selectedTranscriptMeta.supersededCount}
                    className="print-avoid-break"
                  />
                </div>
              )}

              {/* ===================== REPORT BODY 4: DEGREE CERTIFICATE STATEMENT ===================== */}
              {printDocKey === 'certificate' && gradDocEligibility.eligible && (
                <div className="print-avoid-break flex flex-col gap-gutter-md p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low">
                  <p className="font-body text-body-lg text-light-on-surface leading-relaxed">
                    {docLang === 'en'
                      ? `The Office of the General Registrar of the Libyan Academy for Graduate Studies certifies that ${selectedStudentFile.studentName} (University ID: ${selectedStudentFile.studentId}) has fulfilled all graduation requirements and earned the degree in ${selectedStudentFile.programName} with a cumulative GPA of ${selectedStudentFile.gpa} / 4.00 under Academic Regulation No. 501, with full financial and institutional clearance.`
                      : `يشهد مكتب المسجل العام بالأكاديمية الليبية للدراسات العليا بأن الخريج/ة ${selectedStudentFile.studentName}، صاحب/ة الرقم الجامعي (${selectedStudentFile.studentId})، قد استوفى كافة متطلبات التخرج والدرجة العلمية في برنامج (${selectedStudentFile.programName}) بمعدل تراكمي قدره (${selectedStudentFile.gpa} / 4.00) وفق أحكام اللائحة 501، وتم اعتماد نتائجه النهائية وسداد كامل الرسوم وإخلاء طرفه (${
                          studentAlumniRecord?.clearanceLabel || selectedStudentFile.academicStatus
                        }).`}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {docLang === 'en' ? 'Thesis Title: ' : 'عنوان الرسالة العلمية: '}
                    {selectedStudentFile.thesisTitle}
                  </p>
                  <GpaIntegrityNotice variant="compact" lang={docLang} />
                </div>
              )}

              {/* ===================== REPORT BODY 5: PAYMENT RECEIPT ===================== */}
              {printDocKey === 'receipt' && (
                <div className="print-avoid-break flex flex-col gap-gutter-sm">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low text-body-sm">
                    <div>
                      <span className="text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Invoice Ref' : 'رقم الفاتورة'}
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {activeReceiptInvoice?.id || 'INV-2026-409'}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Payment Date' : 'تاريخ السداد'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {activeReceiptInvoice?.paidDate || '2026-12-04'}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Payment Method' : 'وسيلة السداد'}
                      </span>
                      <span className="font-body">
                        {activeReceiptInvoice?.paymentMethod || 'سداد إلكتروني'}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">
                        {docLang === 'en' ? 'Bank Ref' : 'المرجع المصرفي'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {activeReceiptInvoice?.referenceNumber || 'TXN-2026-4090'}
                      </span>
                    </div>
                  </div>

                  <div className="border border-light-outline-variant rounded divide-y divide-light-outline-variant">
                    {(activeReceiptInvoice?.breakdown || [
                      { label: 'رسوم تجديد القيد والتسجيل', amount: 250 },
                      {
                        label:
                          docLang === 'en'
                            ? `${selectedCoursesCredits || 9} Credit Hours Tuition`
                            : `رسوم الساعات المعتمدة (${selectedCoursesCredits || 9} ساعات)`,
                        amount: (selectedCoursesCredits || 9) * 120,
                      },
                      { label: 'الخدمات الإلكترونية والمكتبة', amount: 120 },
                    ]).map((line, idx) => (
                      <div key={idx} className="p-gutter-sm flex justify-between font-body text-body-sm">
                        <span>{line.label}</span>
                        <span className="font-mono tabular-nums">
                          {line.amount.toLocaleString('en-US')} د.ل
                        </span>
                      </div>
                    ))}
                    <div className="p-gutter-sm flex justify-between font-headline text-title-md bg-light-surface-container-low">
                      <span>
                        {docLang === 'en'
                          ? activeReceiptInvoice?.status === 'paid' || tuitionPaid
                            ? 'Total Paid & Cleared'
                            : 'Total Due'
                          : activeReceiptInvoice?.status === 'paid' || tuitionPaid
                            ? 'الإجمالي المسدد وخالص الذمة (رُفع القيد المالي)'
                            : 'إجمالي الرسوم المستحقة'}
                      </span>
                      <span className="font-mono text-light-primary tabular-nums">
                        {(activeReceiptInvoice?.amount ?? 1450).toLocaleString('en-US')} د.ل
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Multi-Role Signatories Block (Print-ready, hidden when graduate doc is locked) */}
              {includeSignatures && canPrintCurrentDoc && (
                <section
                  aria-label="حقول التوقيع والاعتماد الرسمي"
                  className="print-avoid-break grid grid-cols-3 gap-gutter-md pt-gutter-md border-t border-light-outline-variant text-center"
                >
                  <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {printDocKey === 'progress'
                        ? docLang === 'en'
                          ? 'Scientific Supervisor'
                          : 'المشرف العلمي'
                        : docLang === 'en'
                          ? 'Academic Advisor'
                          : 'المرشد / المنسق العلمي'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
                      {printDocKey === 'progress'
                        ? selectedStudentFile.supervisorName
                        : 'التوقيع والاعتماد'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {docLang === 'en' ? 'Head of Scientific Department' : 'رئيس القسم العلمي'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
                      د. علي المبروك الترهوني
                    </span>
                  </div>

                  <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {docLang === 'en' ? 'Office of General Registrar' : 'مكتب المسجل العام'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
                      أ. مروان عبد السلام القماطي
                    </span>
                  </div>
                </section>
              )}

              {/* Document Footer with QR & Official Stamp (hidden seal/QR when graduate doc is locked) */}
              {canPrintCurrentDoc && (
                <footer className="print-avoid-break pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-md">
                  {includeQr ? (
                    <div className="flex items-center gap-gutter-sm">
                      <div className="p-2 rounded border border-light-outline-variant bg-light-surface-container-low">
                        <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
                          qr_code_2
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {docLang === 'en' ? 'Digital QR Verification' : 'التحقق الإلكتروني الفوري (QR)'}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {docRefCode}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      نسخة مطبوعة للعرض الرسمي — اللائحة 501
                    </span>
                  )}

                  {includeSeal && (
                    <div className="px-gutter-md py-gutter-xs rounded-sm border-2 border-light-primary/70 text-light-primary text-center">
                      <span className="font-label text-label-md block">
                        {docLang === 'en'
                          ? 'General Registrar Official Seal'
                          : 'ختم الاعتماد — مكتب المسجل العام'}
                      </span>
                      <span className="font-mono text-label-sm tabular-nums">
                        {docLang === 'en' ? 'Janzour · 2026' : 'جنزور · 2026'}
                      </span>
                    </div>
                  )}
                </footer>
              )}
              </article>
            )}
          </div>
        </div>
      </section>
    </PortalLayout>
  );
}
