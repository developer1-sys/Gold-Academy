import { useEffect, useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { GpaIntegrityNotice } from '../components/GpaIntegrityNotice';
import { AcademyLogo, PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { SmartQrMatrix } from '../components/SmartQrMatrix';
import { usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { LIFECYCLE_STAGES } from '../data/lifecycleGovernance';
import { PortalRole, ScreenId, TranscriptRecord } from '../types/portal';
import {
  buildTranscriptRecordKey,
  calculateOfficialGpa,
  getGpaStandingLabel,
  GPA_INTEGRITY_POLICY,
} from '../utils/gpaCalculator';
import { evaluateGraduateDocumentEligibility } from '../utils/graduationEligibility';

type StudentFileTab = 'overview' | 'transcript' | 'progress' | 'clearance' | 'certificate';

interface UnifiedStudentProfile {
  id: string;
  label: string;
  name: string;
  program: string;
  programKey: 'msc' | 'phd' | 'diploma';
  statusLabel: string;
  statusVariant: 'success' | 'warning';
  gpa: string;
  gpaNote: string;
  completedCredits: number;
  requiredCredits: number;
  completedHours: string;
  totalHours: string;
  courseHoursProgress: number;
  thesisHoursProgress: number;
  thesisStatus: string;
  thesisSubtitle: string;
  supervisorName: string;
  plagiarismRate: number;
  reportsCompleted: number;
  libraryDeposited: boolean;
  isGraduated: boolean;
  verificationCode: string;
  courses: TranscriptRecord[];
  milestones: Array<{
    title: string;
    detail: string;
    done: boolean;
  }>;
}

const RETURN_SCREEN_LABELS: Partial<Record<ScreenId, string>> = {
  [ScreenId.DepartmentSchoolDashboard]: 'لوحة رئيس القسم العلمي',
  [ScreenId.ProgramCoordinatorPortal]: 'بوابة منسق البرنامج العلمي',
  [ScreenId.SchoolDashboard]: 'لوحة مجلس المدرسة العلمية',
  [ScreenId.DepartmentCourseEnrollment]: 'اعتماد القيد وتقارير التسجيل',
  [ScreenId.RegistrarAlumniPortal]: 'مكتب المسجل العام والخريجين',
  [ScreenId.AlumniManagement]: 'إدارة الخريجين والتحقق',
  [ScreenId.ExamsAndGrades]: 'الامتحانات والسجل الأكاديمي',
  [ScreenId.StudentDashboard]: 'بوابة الطالب الرئيسية',
  [ScreenId.StudyExamsOffice]: 'مكتب الدراسة والامتحانات 501',
  [ScreenId.FinanceOfficePortal]: 'مكتب الشؤون المالية والخزينة',
  [ScreenId.SmartIdCards]: 'البطاقات الذكية والتحقق',
};

function SvgProgressBar({
  percent,
  fillClass,
  label,
}: {
  percent: number;
  fillClass: string;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className="w-full h-2.5 rounded-full overflow-hidden bg-light-surface-container-high block"
    >
      <rect x={0} y={0} width={clamped} height={6} rx={3} className={fillClass} />
    </svg>
  );
}

export function TranscriptProgressAlumni() {
  const {
    sessionRole,
    userProfile,
    navigate,
    setPrintDocKey,
    setPrintStudentId,
    selectedStudentFileId,
    setSelectedStudentFileId,
    studentFileReturnScreen,
    studentFileInitialTab,
    clearStudentFileReturn,
    departmentStudentFiles,
    studentLifecycleCards,
    getSmartCardBundle,
    financeAccounts,
    invoices,
    tuitionPaid,
    offeredCourses,
    studentEnrollmentQueue,
    academicActions,
    requests,
    supervisionReports,
    alumniCandidates,
    deptGradeSheets,
    academicEngineConfig,
    libraryDeposited,
    transcript: livePrimaryTranscript,
    notifyCoordinatorForEnrollment,
    recordAuditAction,
    showToast,
  } = usePortal();

  const effectiveRole: PortalRole = sessionRole || userProfile?.portalRole || PortalRole.Registrar;
  const isStudentLocked = effectiveRole === PortalRole.Student;
  const canIssueOfficialDocs =
    effectiveRole === PortalRole.Registrar || effectiveRole === PortalRole.Admin;
  const canRecordAdvisingNote =
    effectiveRole === PortalRole.Coordinator ||
    effectiveRole === PortalRole.Department ||
    effectiveRole === PortalRole.Supervisor ||
    effectiveRole === PortalRole.Admin;

  const [activeTab, setActiveTab] = useState<StudentFileTab>(studentFileInitialTab || 'overview');
  const [issuedTranscriptIds, setIssuedTranscriptIds] = useState<Record<string, boolean>>({});
  const [issuedCertificateIds, setIssuedCertificateIds] = useState<Record<string, boolean>>({});
  const [englishPreview, setEnglishPreview] = useState(false);
  const [advisingNoteText, setAdvisingNoteText] = useState('');
  const [advisingNotesLog, setAdvisingNotesLog] = useState<
    Record<string, Array<{ author: string; date: string; text: string }>>
  >({});

  useEffect(() => {
    setActiveTab(studentFileInitialTab || 'overview');
  }, [studentFileInitialTab, selectedStudentFileId]);

  const mergedProfiles: UnifiedStudentProfile[] = useMemo(() => {
    const activeIds = new Set(departmentStudentFiles.map((f) => f.studentId));
    const combinedFiles = [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !activeIds.has(g.studentId)),
    ];

    const activeFiles: UnifiedStudentProfile[] = combinedFiles.map((file) => {
      const courseworkPct = Math.min(
        100,
        Math.round((file.completedCredits / Math.max(1, file.requiredCredits)) * 100),
      );
      const alumniMatch = alumniCandidates.find((a) => a.studentId === file.studentId);
      const isGrad =
        Boolean(alumniMatch?.certificateIssued) || file.academicStatus.includes('متخرج');
      return {
        id: file.studentId,
        label: `${file.studentId} — ${file.studentName} (${isGrad ? 'خريج' : file.programName})`,
        name: file.studentName,
        program: file.programName,
        programKey: file.programKey,
        statusLabel: isGrad ? 'متخرج — مستوفي اللائحة 501' : file.academicStatus,
        statusVariant: isGrad || file.researchProgress >= 80 ? 'success' : 'warning',
        gpa: file.gpa,
        gpaNote: `التقدير العام: ${getGpaStandingLabel(Number(file.gpa))}`,
        completedCredits: file.completedCredits,
        requiredCredits: file.requiredCredits,
        completedHours: `${file.completedCredits} / ${file.requiredCredits}`,
        totalHours: `الحد الأدنى للدرجة: ${file.requiredCredits} ساعة معتمدة`,
        courseHoursProgress: courseworkPct,
        thesisHoursProgress: file.researchProgress,
        thesisStatus: file.researchStage,
        thesisSubtitle: file.thesisTitle,
        supervisorName: file.supervisorName,
        plagiarismRate: file.plagiarismRate,
        reportsCompleted: file.reportsCompleted,
        libraryDeposited: file.libraryDeposited,
        isGraduated: isGrad,
        verificationCode: alumniMatch?.qrCode || `VER-${file.studentId}`,
        courses: file.transcript,
        milestones: [
          {
            title: 'استيفاء المقررات التخصصية والمنهجية',
            detail: `تم إنجاز ${file.completedCredits} من أصل ${file.requiredCredits} ساعة معتمدة (${courseworkPct}%)`,
            done: courseworkPct >= 75,
          },
          {
            title: 'الرسالة العلمية وتقارير الإشراف وفحص الاستلال',
            detail: `${file.researchStage} · المشرف: ${file.supervisorName} · التشابه العلمي ${file.plagiarismRate}%`,
            done: file.researchProgress >= 85 && file.plagiarismRate <= 20,
          },
          {
            title: 'الإيداع بالمكتبة المركزية وبراءة الذمة النهائية',
            detail: file.libraryDeposited
              ? 'تم إيداع النسخة المعتمدة بالمكتبة المركزية'
              : 'مجدول بعد إجازة المناقشة العلنية',
            done: file.libraryDeposited,
          },
        ],
      };
    });

    const existingIds = new Set(activeFiles.map((f) => f.id));

    const alumniOnly: UnifiedStudentProfile[] = alumniCandidates
      .filter((a) => !existingIds.has(a.studentId))
      .map((a) => ({
        id: a.studentId,
        label: `${a.studentId} — ${a.name} (${a.clearanceLabel})`,
        name: a.name,
        program: a.program,
        programKey: a.program.includes('دكتوراه') ? 'phd' : 'msc',
        statusLabel: a.certificateIssued ? 'متخرج — شهادة صادرة' : a.clearanceLabel,
        statusVariant: a.clearanceComplete || a.certificateIssued ? 'success' : 'warning',
        gpa: a.gpa,
        gpaNote: `التقدير العام: ${getGpaStandingLabel(Number(a.gpa))}`,
        completedCredits: a.program.includes('دكتوراه') ? 48 : 36,
        requiredCredits: a.program.includes('دكتوراه') ? 48 : 36,
        completedHours: a.program.includes('دكتوراه') ? '48 / 48' : '36 / 36',
        totalHours: 'مقررات + رسالة علمية',
        courseHoursProgress: 100,
        thesisHoursProgress: a.clearanceComplete ? 100 : 85,
        thesisStatus: a.certificateIssued ? 'مُجازة ومعتمدة' : 'قيد استكمال براءة الذمة',
        thesisSubtitle: a.program,
        supervisorName: 'لجنة الإشراف المعتمدة',
        plagiarismRate: 10,
        reportsCompleted: 4,
        libraryDeposited: a.clearanceComplete,
        isGraduated: a.certificateIssued || a.clearanceComplete,
        verificationCode: a.qrCode || `VER-${a.studentId}`,
        courses: [
          {
            term: '2025/2026',
            code: 'GRAD-RES',
            name: 'متطلبات المقررات والرسالة المعتمدة',
            credits: a.program.includes('دكتوراه') ? 48 : 36,
            score: 91,
            letter: 'A',
            status: 'مستوفي',
          },
        ],
        milestones: [
          { title: 'اجتياز كافة المقررات الدراسية', detail: 'معدل تراكمي مستوفي', done: true },
          { title: 'المناقشة العلمية وبراءة الذمة', detail: a.clearanceLabel, done: a.clearanceComplete },
        ],
      }));

    return [...activeFiles, ...alumniOnly];
  }, [alumniCandidates, departmentStudentFiles]);

  const rawStudentFiles = useMemo(() => {
    const activeIds = new Set(departmentStudentFiles.map((f) => f.studentId));
    return [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !activeIds.has(g.studentId)),
    ];
  }, [departmentStudentFiles]);

  const ownStudentId =
    userProfile?.universityCode &&
    mergedProfiles.some((p) => p.id === userProfile.universityCode)
      ? userProfile.universityCode
      : 'LA-2025-1042';

  const activeId = isStudentLocked ? ownStudentId : selectedStudentFileId;
  const student = mergedProfiles.find((s) => s.id === activeId) ?? mergedProfiles[0];
  const transcriptGpaMeta = useMemo(() => calculateOfficialGpa(student.courses), [student.courses]);

  const isPrimaryStudent = student.id === 'LA-2025-1042';
  const lifecycleCard = useMemo(
    () => studentLifecycleCards.find((c) => c.studentId === student.id),
    [student.id, studentLifecycleCards],
  );
  const lifecycleStage = useMemo(
    () =>
      lifecycleCard
        ? LIFECYCLE_STAGES.find((stage) => stage.id === lifecycleCard.currentStage)
        : undefined,
    [lifecycleCard],
  );
  const smartBundle = getSmartCardBundle(student.id);
  const financeAccount = useMemo(
    () => financeAccounts.find((a) => a.studentId === student.id),
    [financeAccounts, student.id],
  );
  const enrollmentReq = useMemo(
    () => studentEnrollmentQueue.find((r) => r.studentId === student.id),
    [student.id, studentEnrollmentQueue],
  );
  const alumniRecord = useMemo(
    () => alumniCandidates.find((a) => a.studentId === student.id),
    [alumniCandidates, student.id],
  );
  const studentActions = useMemo(
    () =>
      academicActions.filter(
        (a) => a.studentId === student.id || (isPrimaryStudent && !a.studentId),
      ),
    [academicActions, isPrimaryStudent, student.id],
  );

  const currentCourses = useMemo(() => {
    if (isPrimaryStudent) {
      return offeredCourses
        .filter((c) => c.selected)
        .map((c) => ({
          id: c.id,
          code: c.code,
          groupCode: c.groupCode,
          name: c.name,
          credits: c.credits,
          schedule: c.schedule,
          room: c.room,
          instructor: c.instructor,
        }));
    }
    return enrollmentReq?.courses || [];
  }, [enrollmentReq?.courses, isPrimaryStudent, offeredCourses]);

  const pendingAmount = isPrimaryStudent
    ? invoices.filter((i) => i.status !== 'paid').reduce((sum, i) => sum + i.amount, 0)
    : financeAccount?.amountDue || 0;
  const hasFinancialHold = isPrimaryStudent
    ? !tuitionPaid || Boolean(financeAccount?.holdActive)
    : Boolean(financeAccount?.holdActive);

  const rawStudentFile = useMemo(
    () => rawStudentFiles.find((f) => f.studentId === student.id),
    [rawStudentFiles, student.id],
  );

  const gradDocEligibility = useMemo(
    () =>
      evaluateGraduateDocumentEligibility({
        studentId: student.id,
        studentFile: rawStudentFile,
        alumniRecord,
        financeAccount,
        lifecycleCard,
        deptGradeSheets,
        engineConfig: academicEngineConfig,
        isPrimaryStudent,
        primaryInvoices: invoices,
        primaryTuitionPaid: tuitionPaid,
        primaryLibraryDeposited: libraryDeposited,
        primaryTranscript: livePrimaryTranscript,
      }),
    [
      student.id,
      rawStudentFile,
      alumniRecord,
      financeAccount,
      lifecycleCard,
      deptGradeSheets,
      academicEngineConfig,
      isPrimaryStudent,
      invoices,
      tuitionPaid,
      libraryDeposited,
      livePrimaryTranscript,
    ],
  );

  const isActualGraduate = gradDocEligibility.eligible;

  const transcriptIssued = isActualGraduate && Boolean(issuedTranscriptIds[student.id]);
  const certificateIssued =
    isActualGraduate &&
    (Boolean(issuedCertificateIds[student.id]) || Boolean(alumniRecord?.certificateIssued));

  const isHeaderPdfLocked =
    (activeTab === 'certificate' || activeTab === 'transcript') && !isActualGraduate;

  const handleIssueTranscript = () => {
    if (!gradDocEligibility.eligible) {
      showToast(gradDocEligibility.blockingSummaryAr);
      return;
    }
    setIssuedTranscriptIds((prev) => ({ ...prev, [student.id]: true }));
    recordAuditAction(
      userProfile?.displayName || 'مكتب المسجل العام',
      'اعتماد',
      `إصدار كشف درجات الخريج الرسمي للطالب ${student.name} (${student.id}) برمز ${student.verificationCode}`,
    );
    showToast(`تم اعتماد وإصدار كشف درجات الخريج الرسمي لـ ${student.name} برمز ${student.verificationCode}`);
  };

  const handleIssueCertificate = () => {
    if (!gradDocEligibility.eligible) {
      showToast(gradDocEligibility.blockingSummaryAr);
      return;
    }
    setIssuedCertificateIds((prev) => ({ ...prev, [student.id]: true }));
    recordAuditAction(
      userProfile?.displayName || 'مكتب المسجل العام',
      'اعتماد',
      `اعتماد وإصدار الإفادة النهائية للتخرج للطالب ${student.name} (${student.id}) برمز ${student.verificationCode}`,
    );
    showToast(`تم اعتماد الإفادة النهائية للتخرج وإرسالها لمركز الطباعة برمز ${student.verificationCode}`);
  };

  const handleSaveAdvisingNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = advisingNoteText.trim();
    if (!trimmed) return;
    const authorLabel = userProfile?.displayName || 'الإشراف / منسق البرنامج';
    const stamp = new Date().toLocaleDateString('ar-LY');
    setAdvisingNotesLog((prev) => ({
      ...prev,
      [student.id]: [{ author: authorLabel, date: stamp, text: trimmed }, ...(prev[student.id] || [])],
    }));
    if (enrollmentReq) {
      notifyCoordinatorForEnrollment(student.id, trimmed);
    } else {
      recordAuditAction(authorLabel, 'تعديل', `تسجيل توصية إرشادية على ملف ${student.name} (${student.id}): ${trimmed}`);
      showToast(`تم حفظ التوصية الإرشادية وتوثيقها في ملف الطالب ${student.name}.`);
    }
    setAdvisingNoteText('');
  };

  const returnLabel =
    studentFileReturnScreen && studentFileReturnScreen !== ScreenId.TranscriptProgressAlumni
      ? RETURN_SCREEN_LABELS[studentFileReturnScreen] || 'الشاشة السابقة'
      : null;

  return (
    <PortalLayout
      role={effectiveRole}
      title="ملف الطالب الشامل والسجل الأكاديمي"
      subtitle="عرض موحّد للبيانات الأكاديمية، القيد الفصلي، البحث العلمي، الموقف المالي، البطاقة الذكية، والإفادات الرسمية"
    >
      {/* Contextual Back Bar when opened from another portal */}
      {returnLabel && studentFileReturnScreen && (
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              const dest = studentFileReturnScreen;
              clearStudentFileReturn();
              navigate(dest, effectiveRole);
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة إلى {returnLabel}</span>
          </button>

          <span className="font-body text-body-sm text-light-on-surface-variant">
            ملف الطالب النشط: <span className="font-mono tabular-nums text-light-primary">{student.id}</span>
          </span>
        </div>
      )}

      {/* Student Identity & Master Selector Bar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="font-mono text-mono-md text-light-primary tabular-nums">{student.id}</span>
            <h2 className="font-headline text-title-lg text-light-on-surface">{student.name}</h2>
            <Badge variant={student.statusVariant}>{student.statusLabel}</Badge>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {student.program} · المشرف العلمي: {student.supervisorName}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-sm w-full lg:w-auto">
          {!isStudentLocked && (
            <>
              <label
                htmlFor="transcript-student-select"
                className="font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
              >
                ملف الطالب:
              </label>
              <SearchableSelect
                id="transcript-student-select"
                value={student.id}
                onChange={(e) => setSelectedStudentFileId(e.target.value)}
                searchPlaceholder="ابحث باسم الطالب أو رقمه الجامعي..."
                className="w-full sm:w-auto sm:min-w-[280px]"
              >
                {mergedProfiles.map((item) => (
                  <option key={item.id} value={item.id} data-keywords={item.program}>
                    {item.label}
                  </option>
                ))}
              </SearchableSelect>
            </>
          )}
          <button
            type="button"
            disabled={isHeaderPdfLocked}
            onClick={() => {
              if (isHeaderPdfLocked) {
                showToast(gradDocEligibility.blockingSummaryAr);
                return;
              }
              setPrintStudentId(student.id);
              setPrintDocKey(
                activeTab === 'progress'
                  ? 'progress'
                  : activeTab === 'certificate'
                    ? 'certificate'
                    : activeTab === 'transcript'
                      ? 'transcript'
                      : 'progress',
              );
              navigate(ScreenId.PrintingPdfViewer, effectiveRole);
            }}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[42px] rounded border font-label text-label-md whitespace-nowrap shrink-0 ${
              isHeaderPdfLocked
                ? 'border-light-outline-variant text-light-on-surface-variant cursor-not-allowed opacity-70'
                : 'border-light-outline-variant text-light-primary hover:bg-light-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isHeaderPdfLocked ? 'lock' : 'picture_as_pdf'}
            </span>
            <span>
              {isHeaderPdfLocked ? 'طباعة الخريجين مقفلة' : 'معاينة التصدير PDF'}
            </span>
          </button>
        </div>
      </section>

      {/* Single-Elevation 4-Column Cross-System Dossier Strip (Hairline Divided) */}
      <section
        aria-label="الملخص الأكاديمي والمالي لملف الطالب"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-light-outline-variant"
      >
        <article className="p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <header className="flex items-center justify-between">
            <h3 className="font-label text-label-md text-light-on-surface-variant">المعدل التراكمي العام</h3>
            <span
              className="inline-flex items-center gap-1 text-light-primary"
              title={GPA_INTEGRITY_POLICY.statementAr}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                lock
              </span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                school
              </span>
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">{student.gpa}</span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">/ 4.00</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="font-body text-body-sm text-success">{student.gpaNote}</p>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              {GPA_INTEGRITY_POLICY.shortNoteAr}
            </p>
          </div>
        </article>

        <article className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t sm:border-t-0 border-light-outline-variant">
          <header className="flex items-center justify-between">
            <h3 className="font-label text-label-md text-light-on-surface-variant">الساعات المعتمدة المنجزة</h3>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              hourglass_full
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {student.completedHours}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            إنجاز الخطة: {student.courseHoursProgress}% · {student.totalHours}
          </p>
        </article>

        <article className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t xl:border-t-0 border-light-outline-variant">
          <header className="flex items-center justify-between">
            <h3 className="font-label text-label-md text-light-on-surface-variant">البحث والاستلال العلمي</h3>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              workspace_premium
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {student.thesisHoursProgress}%
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              استلال {student.plagiarismRate}% (الحد 20%)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant truncate">
            {student.thesisStatus}
          </p>
        </article>

        <article className="p-gutter-lg flex flex-col justify-between gap-gutter-xs border-t xl:border-t-0 border-light-outline-variant">
          <header className="flex items-center justify-between">
            <h3 className="font-label text-label-md text-light-on-surface-variant">الذمة المالية والبطاقة الذكية</h3>
            <span
              className={`material-symbols-outlined text-[20px] ${
                hasFinancialHold ? 'text-warning' : 'text-success'
              }`}
              aria-hidden="true"
            >
              qr_code_2
            </span>
          </header>
          <span
            className={`font-title text-title-lg tabular-nums ${
              hasFinancialHold ? 'text-warning' : 'text-success'
            }`}
          >
            {hasFinancialHold
              ? `مستحق ${pendingAmount.toLocaleString('en-US')} د.ل`
              : 'خالص الذمة المالية'}
          </span>
          <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
            {smartBundle ? `${smartBundle.card.qrToken} · حتى ${smartBundle.card.validUntil}` : student.verificationCode}
          </p>
        </article>
      </section>

      {/* Main 5-Tab Workspace */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام ملف الطالب الشامل"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          {[
            { id: 'overview', label: 'الملف الشامل والقيد الفصلي' },
            { id: 'transcript', label: 'السجل الأكاديمي وكشف الدرجات' },
            { id: 'progress', label: 'التقدم البحثي ومحرك 501' },
            { id: 'clearance', label: 'المالية والبطاقة والمعاملات' },
            { id: 'certificate', label: 'الإفادة الرسمية والتوثيق QR' },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id as StudentFileTab)}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === tab.id
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview, Current Semester Registration & Inline Advising Recommendation */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-7 flex flex-col gap-gutter-md">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                  <div>
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      تسجيل المقررات للفصل الحالي
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {enrollmentReq
                        ? `${enrollmentReq.advisorStatus} · ${
                            enrollmentReq.deptStatus === 'approved'
                              ? 'معتمد من رئيس القسم العلمي'
                              : enrollmentReq.deptStatus === 'returned'
                                ? 'مُرجع للمراجعة الإرشادية'
                                : 'بانتظار اعتماد القسم العلمي'
                          }`
                        : 'المقررات المعتمدة في الخطة الفصلية النشطة'}
                    </p>
                  </div>
                  <span className="font-mono text-label-md text-light-primary tabular-nums">
                    {currentCourses.reduce((s, c) => s + c.credits, 0)} ساعات مسجلة
                  </span>
                </div>

                {currentCourses.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    لا توجد مقررات فصلية مسجلة حالياً؛ الطالب في مرحلة استكمال الرسالة أو التخرج.
                  </p>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-right border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                            الرمز
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                            المقرر الدراسي
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                            الساعات
                          </th>
                          <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                            الأستاذ والموعد
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {currentCourses.map((c, idx) => (
                          <tr
                            key={`${'id' in c && c.id ? c.id : c.code}-${c.groupCode || 'single'}-${idx}`}
                            className="hover:bg-light-surface-container-low"
                          >
                            <td className="px-gutter-sm py-gutter-sm font-mono text-mono-md text-light-primary tabular-nums whitespace-nowrap">
                              {c.code}
                            </td>
                            <td className="px-gutter-sm py-gutter-sm font-body text-body-md text-light-on-surface">
                              {c.name}
                            </td>
                            <td className="px-gutter-sm py-gutter-sm font-mono text-mono-md tabular-nums">
                              {c.credits}
                            </td>
                            <td className="px-gutter-sm py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                              {c.instructor} · {c.schedule} ({c.room})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="xl:col-span-5 flex flex-col gap-gutter-md">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  بطاقة البيانات الإدارية والأكاديمية
                </h3>
                <dl className="divide-y divide-light-outline-variant">
                  <div className="py-2 flex items-center justify-between gap-gutter-sm">
                    <dt className="font-label text-label-md text-light-on-surface-variant">المرحلة باللائحة 501</dt>
                    <dd className="font-body text-body-md text-light-on-surface text-left">
                      {lifecycleStage?.title || student.statusLabel}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-gutter-sm">
                    <dt className="font-label text-label-md text-light-on-surface-variant">المشرف العلمي</dt>
                    <dd className="font-body text-body-md text-light-on-surface">{student.supervisorName}</dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-gutter-sm">
                    <dt className="font-label text-label-md text-light-on-surface-variant">إيداع المكتبة المركزية</dt>
                    <dd className="font-label text-label-md text-light-on-surface">
                      {student.libraryDeposited ? 'تم الإيداع المعتمد' : 'غير مودع بعد'}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-gutter-sm">
                    <dt className="font-label text-label-md text-light-on-surface-variant">ملف الخريجين</dt>
                    <dd className="font-body text-body-sm text-light-on-surface">
                      {alumniRecord ? alumniRecord.clearanceLabel : 'قيد الدراسة المستمرة'}
                    </dd>
                  </div>
                </dl>
                {lifecycleCard &&
                  (lifecycleCard.sealedFailedCount > 0 ||
                    lifecycleCard.pendingExamCount > 0 ||
                    Boolean(lifecycleCard.lastTriggerReason)) && (
                    <p
                      className={`font-body text-body-sm pt-gutter-xs border-t border-light-outline-variant ${
                        lifecycleCard.sealedFailedCount > 0
                          ? 'text-light-error'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      حالة الترقية 501: {lifecycleCard.lastTriggerReason}
                      {lifecycleCard.pendingExamCount > 0
                        ? ` (${lifecycleCard.pendingExamCount} مقررات قيد الاعتماد)`
                        : ''}
                    </p>
                  )}
              </article>

              {canRecordAdvisingNote && (
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    التوصيات الإرشادية ومتابعة الملف
                  </h3>
                  <form onSubmit={handleSaveAdvisingNote} className="flex flex-col gap-gutter-sm">
                    <textarea
                      rows={3}
                      required
                      value={advisingNoteText}
                      onChange={(e) => setAdvisingNoteText(e.target.value)}
                      placeholder={`أضف توصية إرشادية أو ملاحظة متابعة لملف ${student.name}...`}
                      aria-label="نص التوصية الإرشادية على ملف الطالب"
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                    <button
                      type="submit"
                      className="self-start inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        rate_review
                      </span>
                      <span>حفظ وتوثيق التوصية في الملف</span>
                    </button>
                  </form>
                  {(advisingNotesLog[student.id] || []).length > 0 && (
                    <ul className="divide-y divide-light-outline-variant pt-gutter-xs border-t border-light-outline-variant">
                      {(advisingNotesLog[student.id] || []).map((entry, idx) => (
                        <li key={`${entry.date}-${idx}`} className="py-2">
                          <p className="font-body text-body-sm text-light-on-surface">{entry.text}</p>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            {entry.author} · {entry.date}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Official Cumulative Transcript */}
        {activeTab === 'transcript' && (
          <div className="flex flex-col gap-gutter-md">
            <GpaIntegrityNotice supersededCount={transcriptGpaMeta.supersededCount} />

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                السجل التراكمي لجميع الفصول وفق سلم التقديرات المعتمد في اللائحة 501.
              </p>
              <div className="flex items-center gap-gutter-sm">
                {!isActualGraduate ? (
                  <Badge variant="warning">
                    سجل مرحلي ({gradDocEligibility.passedCount}/5 شروط لطباعة كشف الخريج)
                  </Badge>
                ) : (
                  canIssueOfficialDocs &&
                  (transcriptIssued ? (
                    <Badge variant="success">تم إصدار كشف درجات الخريج بنجاح</Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={handleIssueTranscript}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        verified
                      </span>
                      <span className="font-label text-label-md">إصدار كشف درجات خريج موثق</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {!isActualGraduate && (
              <div
                role="alert"
                className="p-gutter-md rounded border border-light-error/40 bg-light-error-container/70 text-light-on-error-container flex flex-col gap-gutter-xs"
              >
                <span className="font-label text-label-md">
                  طباعة كشف درجات الخريج مقيدة بالخريجين الفعليين فقط ({gradDocEligibility.passedCount}/5 شروط متحققة)
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                  {gradDocEligibility.checks.map((chk) => (
                    <div
                      key={chk.key}
                      className="flex items-start gap-1.5 text-body-xs bg-light-surface-container-lowest text-light-on-surface p-2 rounded border border-light-outline-variant"
                    >
                      <span
                        className={`material-symbols-outlined text-[16px] shrink-0 ${
                          chk.passed ? 'text-success' : 'text-light-error'
                        }`}
                        aria-hidden="true"
                      >
                        {chk.passed ? 'check_circle' : 'cancel'}
                      </span>
                      <span>
                        <strong>{chk.labelAr}:</strong> {chk.detailAr}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الفصل
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرمز
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المقرر
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الساعات
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدرجة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التقدير
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {student.courses.map((c, idx) => {
                    const isSuperseded = transcriptGpaMeta.supersededKeys.has(
                      buildTranscriptRecordKey(c, idx),
                    );
                    return (
                      <tr
                        key={`${c.term}-${c.code}-${idx}`}
                        className={isSuperseded ? 'bg-light-surface-container-low/50 opacity-85' : 'hover:bg-light-surface-container-low'}
                      >
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                          {c.term}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums whitespace-nowrap">
                          {c.code}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md">
                          <span>{c.name}</span>
                          {isSuperseded && (
                            <span className="block font-body text-label-sm text-light-on-surface-variant">
                              (محاولة سابقة مستبدلة بالأحدث)
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                          {c.credits}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                          {c.score}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md font-bold text-light-primary tabular-nums">
                          {c.letter}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={isSuperseded ? 'secondary' : c.score >= 70 ? 'success' : 'warning'}>
                            {isSuperseded ? 'مستبدلة بالأحدث' : c.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {lifecycleCard && lifecycleCard.examSummaries.length > 0 && (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  حالة محاضر الامتحانات المعتمدة والمعلقة (محرك اللائحة 501)
                </h3>
                <div className="divide-y divide-light-outline-variant">
                  {lifecycleCard.examSummaries.map((ex) => (
                    <div key={ex.courseCode} className="py-2 flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-md text-light-on-surface">
                        <span className="font-mono text-light-primary">{ex.courseCode}</span> — {ex.courseName}
                      </span>
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-mono text-body-sm tabular-nums">
                          {ex.score}% ({ex.letter})
                        </span>
                        <Badge variant={ex.sealedByExamsOffice ? 'success' : 'warning'}>
                          {ex.sealedByExamsOffice ? 'محضر مقفل ومعتمد' : 'قيد الاعتماد الفصلي'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Research Progress & Regulation 501 Lifecycle */}
        {activeTab === 'progress' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تقرير متابعة استيفاء المقررات والمرحلة البحثية للطالب {student.name} ({student.id}).
              </p>
              <button
                type="button"
                onClick={() => {
                  setPrintStudentId(student.id);
                  setPrintDocKey('progress');
                  navigate(ScreenId.PrintingPdfViewer, effectiveRole);
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span className="font-label text-label-md">تصدير تقرير التقدم PDF</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  تقدم متطلبات الخطة الدراسية والرسالة
                </h3>
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex justify-between font-body text-body-sm">
                    <span>المقررات الإجبارية والتخصصية</span>
                    <span className="font-mono font-bold tabular-nums">{student.courseHoursProgress}%</span>
                  </div>
                  <SvgProgressBar
                    percent={student.courseHoursProgress}
                    fillClass={student.courseHoursProgress >= 100 ? 'fill-success' : 'fill-light-primary'}
                    label="نسبة إنجاز المقررات"
                  />

                  <div className="flex justify-between font-body text-body-sm pt-gutter-sm">
                    <span>الرسالة العلمية والمناقشة</span>
                    <span className="font-mono font-bold tabular-nums">{student.thesisHoursProgress}%</span>
                  </div>
                  <SvgProgressBar
                    percent={student.thesisHoursProgress}
                    fillClass={student.thesisHoursProgress >= 100 ? 'fill-success' : 'fill-light-secondary'}
                    label="نسبة إنجاز الرسالة العلمية"
                  />

                  <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-1">
                    <span className="font-label text-label-md text-light-on-surface">
                      عنوان الرسالة / الأطروحة:
                    </span>
                    <p className="font-body text-body-md text-light-on-surface">{student.thesisSubtitle}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      فحص الاقتباس: {student.plagiarismRate}% (الحد الأقصى 20%) · تقارير الإشراف المعتمدة:{' '}
                      {student.reportsCompleted}
                    </p>
                  </div>
                </div>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-title-lg text-light-on-surface">سجل المراحل البحثية 501</h3>
                <ol className="flex flex-col gap-gutter-sm">
                  {student.milestones.map((m) => (
                    <li
                      key={m.title}
                      className={`p-gutter-sm rounded border ${
                        m.done
                          ? 'bg-light-surface-container-low border-light-outline-variant'
                          : 'bg-light-surface-container-lowest border-dashed border-light-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-lg text-light-on-surface">{m.title}</span>
                        <Badge variant={m.done ? 'success' : 'warning'}>
                          {m.done ? 'مكتمل' : 'قيد التنفيذ'}
                        </Badge>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-1">{m.detail}</p>
                    </li>
                  ))}
                </ol>

                {isPrimaryStudent && supervisionReports.length > 0 && (
                  <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-primary">
                      التقارير الإشرافية المسجلة ({supervisionReports.length})
                    </span>
                    {supervisionReports.slice(0, 3).map((rep) => (
                      <div key={rep.id} className="text-body-sm text-light-on-surface-variant">
                        • {rep.title} ({rep.date}) — {rep.progress}%
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </div>
          </div>
        )}

        {/* Tab 4: Financial Position, Smart Card & Regulation 501 Actions */}
        {activeTab === 'clearance' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    الموقف المالي وبراءة الذمة والرسوم
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    ربط مباشر مع مكتب الشؤون المالية والخزينة
                  </p>
                </div>
                <Badge variant={hasFinancialHold ? 'warning' : 'success'}>
                  {hasFinancialHold
                    ? `مستحق ${pendingAmount.toLocaleString('en-US')} د.ل`
                    : 'خالص الذمة'}
                </Badge>
              </div>

              {isPrimaryStudent ? (
                <div className="divide-y divide-light-outline-variant">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between gap-gutter-sm">
                      <div>
                        <span className="font-body text-body-md text-light-on-surface block">
                          {inv.description}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {inv.id} · {inv.issuedDate || inv.dueDate || inv.term || 'الفصل الحالي'}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-mono text-mono-md tabular-nums">
                          {inv.amount.toLocaleString('en-US')} د.ل
                        </span>
                        <Badge variant={inv.status === 'paid' ? 'success' : 'warning'}>
                          {inv.status === 'paid' ? 'مسددة' : 'مستحقة'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-md text-light-on-surface">
                  {financeAccount
                    ? `${financeAccount.programName} — الرصيد المستحق: ${financeAccount.amountDue.toLocaleString('en-US')} د.ل (${
                        financeAccount.paymentStatus === 'paid'
                          ? 'مسدد بالكامل'
                          : financeAccount.paymentStatus === 'pending_transfer'
                            ? 'حوالة قيد المطابقة'
                            : 'قيد التحصيل'
                      })`
                    : 'لا توجد مستحقات مالية مفتوحة في السجل.'}
                </p>
              )}

              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                <h4 className="font-label text-label-lg text-light-on-surface">
                  الإجراءات الأكاديمية والمعاملات 501 ({studentActions.length})
                </h4>
                {studentActions.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    لا توجد طلبات انسحاب أو تجميد قيد أو تظلمات مسجلة.
                  </p>
                ) : (
                  <ul className="divide-y divide-light-outline-variant">
                    {studentActions.map((act) => (
                      <li key={act.id} className="py-2 flex items-center justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <span className="font-body text-body-sm text-light-on-surface block truncate">
                            {act.title}
                            {act.courseCode ? ` (${act.courseCode})` : ''}
                          </span>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            {act.date}
                            {act.notes || act.decisionNote
                              ? ` · ${act.decisionNote || act.notes}`
                              : ''}
                          </span>
                        </div>
                        <Badge
                          variant={
                            act.status === 'approved'
                              ? 'success'
                              : act.status === 'rejected'
                                ? 'error'
                                : 'warning'
                          }
                        >
                          {act.statusLabel}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}

                {isPrimaryStudent && requests.length > 0 && (
                  <p className="font-body text-body-sm text-light-on-surface-variant pt-1">
                    المعاملات الإلكترونية المفتوحة: {requests.map((r) => `${r.title} (${r.statusLabel})`).join(' · ')}
                  </p>
                )}
              </div>
            </div>

            <div className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    البطاقة الجامعية الذكية (QR)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    مرتبطة لحظياً ببوابات الدخول والامتحانات
                  </p>
                </div>
                {smartBundle && (
                  <Badge variant={smartBundle.card.status === 'active' ? 'success' : 'error'}>
                    {smartBundle.card.status === 'active' ? 'سارية' : 'موقوفة'}
                  </Badge>
                )}
              </div>

              {smartBundle ? (
                <div className="flex flex-col items-center gap-gutter-sm text-center">
                  <SmartQrMatrix
                    token={smartBundle.card.qrToken}
                    version={smartBundle.card.qrVersion}
                    status={smartBundle.card.status}
                    size={136}
                  />
                  <p className="font-title text-title-md text-light-on-surface">
                    {smartBundle.eligibilitySummary}
                  </p>
                  <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    {smartBundle.card.qrToken} · صالحة حتى {smartBundle.card.validUntil}
                  </p>
                </div>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد بطاقة ذكية صادرة لهذا السجل حتى الآن.
                </p>
              )}

              {(effectiveRole === PortalRole.Student ||
                effectiveRole === PortalRole.Registrar ||
                effectiveRole === PortalRole.Department ||
                effectiveRole === PortalRole.StudyExams ||
                effectiveRole === PortalRole.Admin) && (
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.SmartIdCards, effectiveRole)}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    badge
                  </span>
                  <span>فتح بوابة البطاقة الذكية وماسح NFC</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Official Verification & Certificate Statement (Replaces old Registrar QR Modal) */}
        {activeTab === 'certificate' && (
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg max-w-4xl">
            <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
              <div className="flex items-center gap-gutter-sm">
                <AcademyLogo sizeClass="w-12 h-12" />
                <div>
                  <h3 className="font-headline text-title-lg text-light-primary">
                    {englishPreview
                      ? 'Official Final Graduation Statement'
                      : 'الإفادة النهائية للتخرج'}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {englishPreview
                      ? 'Libyan Academy for Graduate Studies — Office of the General Registrar'
                      : 'الأكاديمية الليبية للدراسات العليا — مكتب المسجل العام'}
                  </p>
                </div>
              </div>
              <Badge variant={certificateIssued ? 'success' : isActualGraduate ? 'success' : 'error'}>
                {certificateIssued
                  ? 'معتمدة ومصدّرة'
                  : isActualGraduate
                    ? 'جاهزة للاعتماد والطباعة (5/5)'
                    : `مقفلة (${gradDocEligibility.passedCount}/5 شروط)`}
              </Badge>
            </header>

            {!isActualGraduate ? (
              <div
                role="alert"
                className="flex flex-col gap-gutter-md p-gutter-md rounded border border-light-error/50 bg-light-error-container text-light-on-error-container"
              >
                <div className="flex items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-[24px] shrink-0" aria-hidden="true">
                    lock
                  </span>
                  <div className="flex flex-col gap-1">
                    <h4 className="font-headline text-title-md">
                      لا يمكن إصدار أو طباعة الإفادة النهائية للتخرج قبل استيفاء الشروط الخمسة
                    </h4>
                    <p className="font-body text-body-sm">
                      تُمنح الإفادة النهائية حصراً للخريجين الفعليين الذين استكملوا متطلبات التخرج، واعتُمدت نتائجهم نهائياً، وتحولت حالتهم إلى "خريج"، ودفعوا الرسوم كاملة، وتم إخلاء طرفهم بالكامل.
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
                        <span className="font-label text-label-md block">{chk.labelAr}</span>
                        <span className="font-body text-body-xs text-light-on-surface-variant block">
                          {chk.detailAr}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col md:flex-row items-center md:items-start gap-gutter-lg">
                <div className="shrink-0">
                  <SmartQrMatrix
                    token={student.verificationCode}
                    version={1}
                    status="active"
                    size={132}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  {englishPreview ? (
                    <div dir="ltr" className="text-left flex flex-col gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <p>
                        The General Registrar of the Libyan Academy for Graduate Studies certifies that{' '}
                        <strong>{student.name}</strong> (University ID:{' '}
                        <span className="font-mono">{student.id}</span>) has graduated from{' '}
                        <strong>{student.program}</strong> under Academic Regulation No. 501 with a cumulative GPA of{' '}
                        <strong className="font-mono">{student.gpa} / 4.00</strong> ({student.completedHours} credits), all fees paid in full and institutional clearance completed.
                      </p>
                      <p className="font-mono text-body-sm text-light-on-surface-variant">
                        Verification Code: {student.verificationCode}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <p>
                        يشهد مكتب المسجل العام بالأكاديمية الليبية للدراسات العليا بأن الخريج/ة{' '}
                        <strong>{student.name}</strong> صاحب/ة الرقم الجامعي{' '}
                        <span className="font-mono tabular-nums">{student.id}</span> قد استوفى كافة متطلبات التخرج في برنامج ({student.program}) وفق أحكام اللائحة 501 بمعدل تراكمي{' '}
                        <strong className="font-mono tabular-nums">{student.gpa} / 4.00</strong> وإنجاز{' '}
                        <strong className="font-mono tabular-nums">{student.completedHours}</strong> ساعة معتمدة وسداد الرسوم وإخلاء الطرف بالكامل.
                      </p>
                      <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        رمز التحقق الإلكتروني: {student.verificationCode} · الحالة: {student.statusLabel}
                      </p>
                    </div>
                  )}
                  <GpaIntegrityNotice
                    variant="compact"
                    lang={englishPreview ? 'en' : 'ar'}
                    className="mt-gutter-sm"
                  />
                </div>
              </div>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
              <button
                type="button"
                disabled={!isActualGraduate}
                onClick={() => setEnglishPreview((prev) => !prev)}
                className={`px-gutter-md py-2 min-h-[40px] rounded border font-label text-label-md whitespace-nowrap ${
                  isActualGraduate
                    ? 'border-light-outline-variant text-light-primary hover:bg-light-surface-container-low'
                    : 'border-light-outline-variant text-light-on-surface-variant cursor-not-allowed opacity-70'
                }`}
              >
                {englishPreview ? 'معاينة الإفادة بالعربية' : 'معاينة الإفادة بالإنجليزية'}
              </button>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={!isActualGraduate}
                  onClick={() => {
                    if (!isActualGraduate) {
                      showToast(gradDocEligibility.blockingSummaryAr);
                      return;
                    }
                    setPrintStudentId(student.id);
                    setPrintDocKey('certificate');
                    navigate(ScreenId.PrintingPdfViewer, effectiveRole);
                  }}
                  className={`px-gutter-md py-2 min-h-[40px] rounded border font-label text-label-md whitespace-nowrap ${
                    isActualGraduate
                      ? 'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                      : 'border-light-outline-variant text-light-on-surface-variant cursor-not-allowed opacity-70'
                  }`}
                >
                  {isActualGraduate ? 'عرض في مركز الطباعة PDF' : 'الطباعة مقفلة حتى التخرج'}
                </button>
                {canIssueOfficialDocs && (
                  <button
                    type="button"
                    disabled={!isActualGraduate}
                    onClick={handleIssueCertificate}
                    className={`px-gutter-lg py-2 min-h-[40px] rounded font-label text-label-md transition-colors duration-state-change whitespace-nowrap ${
                      isActualGraduate
                        ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                        : 'bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant cursor-not-allowed opacity-70'
                    }`}
                  >
                    {isActualGraduate ? 'اعتماد وإصدار الإفادة الفورية' : 'الإصدار مقفل'}
                  </button>
                )}
              </div>
            </footer>
          </article>
        )}
      </section>
    </PortalLayout>
  );
}
