import {
  AcademicEngineConfig,
  AlumniCandidate,
  DepartmentGradeSheet,
  DepartmentStudentFile,
  FinanceStudentAccount,
  InvoiceItem,
  StudentLifecycleCardState,
  TranscriptRecord,
} from '../types/portal';
import { getLatestAttemptTranscriptRecords } from './gpaCalculator';

export type GraduationGateKey =
  | 'requirements_complete'
  | 'results_approved'
  | 'graduated_status'
  | 'fees_paid_full'
  | 'clearance_complete';

export interface GraduationEligibilityCheckItem {
  key: GraduationGateKey;
  labelAr: string;
  labelEn: string;
  passed: boolean;
  detailAr: string;
  detailEn: string;
}

export interface GraduateDocumentEligibilityResult {
  studentId: string;
  eligible: boolean;
  isActualGraduate: boolean;
  passedCount: number;
  totalGates: number;
  checks: GraduationEligibilityCheckItem[];
  blockingReasonsAr: string[];
  blockingReasonsEn: string[];
  blockingSummaryAr: string;
}

export interface EvaluateGraduateEligibilityInput {
  studentId: string;
  studentFile?: DepartmentStudentFile;
  alumniRecord?: AlumniCandidate;
  financeAccount?: FinanceStudentAccount;
  lifecycleCard?: StudentLifecycleCardState;
  deptGradeSheets?: DepartmentGradeSheet[];
  engineConfig?: Pick<AcademicEngineConfig, 'minPassScore' | 'minGpa'>;
  // Optional primary-student live overrides for LA-2025-1042
  isPrimaryStudent?: boolean;
  primaryInvoices?: InvoiceItem[];
  primaryTuitionPaid?: boolean;
  primaryLibraryDeposited?: boolean;
  primaryTranscript?: TranscriptRecord[];
}

export function evaluateGraduateDocumentEligibility(
  input: EvaluateGraduateEligibilityInput,
): GraduateDocumentEligibilityResult {
  const {
    studentId,
    studentFile,
    alumniRecord,
    financeAccount,
    lifecycleCard,
    deptGradeSheets = [],
    engineConfig,
    isPrimaryStudent = studentId === 'LA-2025-1042',
    primaryInvoices,
    primaryTuitionPaid,
    primaryLibraryDeposited,
    primaryTranscript,
  } = input;

  const minPassScore = engineConfig?.minPassScore ?? 70;
  const minGpa = engineConfig?.minGpa ?? 2.0;

  const completedCredits = studentFile?.completedCredits ?? 0;
  const requiredCredits = studentFile?.requiredCredits ?? (studentFile?.programKey === 'phd' ? 48 : 36);
  const researchProgress = studentFile?.researchProgress ?? 0;
  const libraryDeposited = isPrimaryStudent
    ? Boolean(primaryLibraryDeposited ?? studentFile?.libraryDeposited)
    : Boolean(studentFile?.libraryDeposited);

  const academicStatus = studentFile?.academicStatus ?? '';
  const gpaNum = Number.parseFloat(studentFile?.gpa ?? alumniRecord?.gpa ?? '0') || 0;
  const transcriptRows =
    isPrimaryStudent && primaryTranscript && primaryTranscript.length > 0
      ? primaryTranscript
      : studentFile?.transcript ?? [];

  // 1. استكمال متطلبات التخرج (الساعات المعتمدة + إنجاز الرسالة 100% + إيداع المكتبة)
  const creditsMet = requiredCredits > 0 && completedCredits >= requiredCredits;
  const researchMet = researchProgress >= 100;
  const requirementsPassed = creditsMet && researchMet && libraryDeposited;

  const reqFailPartsAr: string[] = [];
  if (!creditsMet) {
    reqFailPartsAr.push(`الساعات المنجزة ${completedCredits}/${requiredCredits}`);
  }
  if (!researchMet) {
    reqFailPartsAr.push(`إنجاز الرسالة ${researchProgress}%`);
  }
  if (!libraryDeposited) {
    reqFailPartsAr.push('لم يودع النسخة بالمكتبة');
  }

  // 2. اعتماد النتائج نهائياً (خلو السجل من مواد معلقة/غير مقفلة، نجاح آخر المحاولات، واستيفاء المعدل)
  const { latestRecords: latestAttempts } = getLatestAttemptTranscriptRecords(transcriptRows);
  const failedLatestCourses = latestAttempts.filter((rec) => rec.score < minPassScore);
  const unapprovedLatestCourses = latestAttempts.filter(
    (rec) =>
      rec.status.includes('انتظار') ||
      rec.status.includes('معلق') ||
      rec.status.includes('غير مكمل') ||
      rec.status.includes('راسب'),
  );
  const pendingSheetForPrimary =
    isPrimaryStudent &&
    deptGradeSheets.some((sheet) => sheet.code === 'SE-612' && !sheet.examsOfficeApproved);
  const hasLifecyclePendingOrFail = Boolean(
    lifecycleCard &&
      (lifecycleCard.pendingExamCount > 0 || lifecycleCard.sealedFailedCount > 0),
  );
  const gpaMet = gpaNum >= minGpa;
  const hasAnyTranscript = latestAttempts.length > 0;
  const resultsPassed =
    hasAnyTranscript &&
    failedLatestCourses.length === 0 &&
    unapprovedLatestCourses.length === 0 &&
    !pendingSheetForPrimary &&
    !hasLifecyclePendingOrFail &&
    gpaMet;

  const resultsFailPartsAr: string[] = [];
  if (!hasAnyTranscript) {
    resultsFailPartsAr.push('لا توجد نتائج مقررات معتمدة');
  }
  if (failedLatestCourses.length > 0 || unapprovedLatestCourses.length > 0) {
    resultsFailPartsAr.push('توجد مقررات غير مجتازة أو قيد المراجعة');
  }
  if (pendingSheetForPrimary || (lifecycleCard && lifecycleCard.pendingExamCount > 0)) {
    resultsFailPartsAr.push('محاضر درجات غير مقفلة نهائياً من الدراسة والامتحانات');
  }
  if (!gpaMet) {
    resultsFailPartsAr.push(`المعدل التراكمي (${gpaNum.toFixed(2)}) أقل من الحد الأدنى (${minGpa.toFixed(2)})`);
  }

  // 3. أصبحت حالته "خريج"
  const isGraduatedStatus =
    academicStatus.includes('متخرج') ||
    academicStatus.includes('خريج') ||
    lifecycleCard?.currentStage === 'graduation_cleared' ||
    Boolean(alumniRecord?.clearanceLabel?.includes('خريج')) ||
    Boolean(alumniRecord?.certificateIssued);
  const graduatedPassed = isGraduatedStatus && requirementsPassed;

  // 4. دفع الرسوم كاملة وخلو الذمة المالية
  const unpaidInvoicesCount =
    isPrimaryStudent && primaryInvoices
      ? primaryInvoices.filter((inv) => inv.status !== 'paid').length
      : 0;
  const primaryInvoicesPaid =
    isPrimaryStudent && primaryInvoices
      ? unpaidInvoicesCount === 0 && Boolean(primaryTuitionPaid)
      : true;
  const accountAmountDue = financeAccount?.amountDue ?? 0;
  const accountHold = Boolean(financeAccount?.holdActive);
  const accountPaid = financeAccount
    ? accountAmountDue <= 0 && !accountHold && financeAccount.paymentStatus === 'paid'
    : false;
  const feesPassed = isPrimaryStudent
    ? primaryInvoicesPaid && (!financeAccount || (accountAmountDue <= 0 && !accountHold))
    : accountPaid;

  let feesDetailAr = 'الرسوم مسددة بالكامل ولا توجد قيود مالية';
  let feesDetailEn = 'All tuition & graduation fees paid in full with zero financial holds';
  if (!feesPassed) {
    if (!financeAccount && !isPrimaryStudent) {
      feesDetailAr = 'لم يؤكد السداد النهائي وبراءة الذمة المالية في السجل المالي';
      feesDetailEn = 'Final financial payment clearance is not confirmed in ledger';
    } else if (accountAmountDue > 0) {
      feesDetailAr = `توجد رسوم غير مسددة بقيمة ${accountAmountDue.toLocaleString('en-US')} د.ل`;
      feesDetailEn = `Outstanding balance of ${accountAmountDue.toLocaleString('en-US')} LYD`;
    } else if (unpaidInvoicesCount > 0 || (isPrimaryStudent && !primaryTuitionPaid)) {
      feesDetailAr = 'توجد فواتير دراسية غير مسددة بالكامل';
      feesDetailEn = 'Unpaid semester tuition/graduation invoices remain open';
    } else if (accountHold) {
      feesDetailAr = 'يوجد قيد مالي مفعّل على الملف يتطلب رفعه من الشؤون المالية';
      feesDetailEn = 'Active financial hold must be cleared by Finance Office';
    } else {
      feesDetailAr = 'بانتظار تأكيد المطابقة المالية النهائية';
      feesDetailEn = 'Awaiting final financial payment verification';
    }
  }

  // 5. إخلاء الطرف وبراءة الذمة
  const alumniCleared = alumniRecord ? alumniRecord.clearanceComplete : false;
  const clearancePassed =
    libraryDeposited &&
    !accountHold &&
    feesPassed &&
    (alumniRecord ? alumniCleared : isGraduatedStatus);

  const clearanceFailPartsAr: string[] = [];
  if (!libraryDeposited) clearanceFailPartsAr.push('المكتبة المركزية');
  if (!feesPassed || accountHold) clearanceFailPartsAr.push('براءة الذمة المالية');
  if (alumniRecord && !alumniCleared) {
    clearanceFailPartsAr.push(alumniRecord.clearanceLabel);
  } else if (!alumniRecord && !isGraduatedStatus) {
    clearanceFailPartsAr.push('مكتب المسجل والقسم العلمي');
  }

  const checks: GraduationEligibilityCheckItem[] = [
    {
      key: 'requirements_complete',
      labelAr: 'استكمال متطلبات التخرج',
      labelEn: 'Completion of Graduation Requirements',
      passed: requirementsPassed,
      detailAr: requirementsPassed
        ? `استوفى ${completedCredits}/${requiredCredits} ساعة وإنجاز الرسالة 100% وإيداع المكتبة`
        : `غير مكتمل: ${reqFailPartsAr.join(' · ')}`,
      detailEn: requirementsPassed
        ? `Completed ${completedCredits}/${requiredCredits} credits, thesis 100%, and library deposit`
        : 'Pending required credits, thesis completion, or library deposit',
    },
    {
      key: 'results_approved',
      labelAr: 'اعتماد النتائج نهائياً',
      labelEn: 'Final Approval of Academic Results',
      passed: resultsPassed,
      detailAr: resultsPassed
        ? `جميع النتائج مقفلة ومعتمدة بمعدل ${gpaNum.toFixed(2)} / 4.00`
        : resultsFailPartsAr.join(' · '),
      detailEn: resultsPassed
        ? `All exam records sealed & approved (GPA ${gpaNum.toFixed(2)} / 4.00)`
        : 'Pending final sealed exam grades or passing requirements',
    },
    {
      key: 'graduated_status',
      labelAr: 'تحول الحالة إلى "خريج"',
      labelEn: 'Academic Status Set to Graduated',
      passed: graduatedPassed,
      detailAr: graduatedPassed
        ? academicStatus || 'خريج معتمد — مستوفي اللائحة 501'
        : `الحالة الحالية (${academicStatus || 'طالب مقيد'}) لم تتحول إلى خريج بعد`,
      detailEn: graduatedPassed
        ? 'Graduated — Regulation 501 Cleared'
        : 'Current academic standing is not yet Graduated',
    },
    {
      key: 'fees_paid_full',
      labelAr: 'دفع الرسوم كاملة',
      labelEn: 'Full Payment of Tuition & Fees',
      passed: feesPassed,
      detailAr: feesDetailAr,
      detailEn: feesDetailEn,
    },
    {
      key: 'clearance_complete',
      labelAr: 'إخلاء الطرف وبراءة الذمة',
      labelEn: 'Full Institutional Clearance',
      passed: clearancePassed,
      detailAr: clearancePassed
        ? 'تم إخلاء الطرف بالكامل (المكتبة، المالية، القسم، المسجل العام)'
        : `إخلاء الطرف غير مكتمل (${clearanceFailPartsAr.join(' · ')})`,
      detailEn: clearancePassed
        ? 'Institutional clearance completed (4/4)'
        : 'Institutional clearance incomplete',
    },
  ];

  const blockingReasonsAr = checks.filter((c) => !c.passed).map((c) => `${c.labelAr}: ${c.detailAr}`);
  const blockingReasonsEn = checks.filter((c) => !c.passed).map((c) => `${c.labelEn}: ${c.detailEn}`);
  const passedCount = checks.filter((c) => c.passed).length;
  const eligible = passedCount === checks.length;

  return {
    studentId,
    eligible,
    isActualGraduate: eligible,
    passedCount,
    totalGates: checks.length,
    checks,
    blockingReasonsAr,
    blockingReasonsEn,
    blockingSummaryAr: eligible
      ? 'مستوفٍ لكافة شروط طباعة وثائق التخرج (5/5)'
      : `ممنوع طباعة الإفادة النهائية وكشف درجات الخريج (${passedCount}/5 شروط متحققة): ${blockingReasonsAr.join(' | ')}`,
  };
}
