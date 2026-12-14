import React, { useMemo, useRef, useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { NumericThresholdInput } from '../components/NumericThresholdInput';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { buildSafeCsvContent } from '../utils/csv';
import {
  createEncryptedSnapshotFile,
  SnapshotScope,
  validateBackupPassphrase,
} from '../utils/encryptedSnapshot';
import { GPA_INTEGRITY_POLICY } from '../utils/gpaCalculator';
import { INITIAL_DEPT_STUDENT_FILES } from '../data/initialData';
import {
  ACADEMIC_ACTIVITY_CATEGORY_LABELS,
  CUSTOM_RULE_METRIC_LABELS,
  CUSTOM_RULE_OPERATOR_LABELS,
  LIFECYCLE_EPISODES,
  LIFECYCLE_STAGES,
  PORTAL_ROLE_LABELS,
  RBAC_GATES,
  SYSTEM_PLAYERS,
  checkRbacGateConflict,
  evaluateStudentLifecycleCards,
  formatCustomRuleCondition,
} from '../data/lifecycleGovernance';
import {
  AcademicActivityCategory,
  AcademicActivityLogEntry,
  AcademicLifecycleStageId,
  CustomAcademicRule,
  CustomAcademicRuleMetric,
  CustomAcademicRuleOperator,
  PortalRole,
  ScreenId,
  StudentLifecycleCardState,
  StudentLifecycleTransitionEvent,
} from '../types/portal';

interface EpisodeLiveTelemetry {
  episodeNumber: number;
  state: 'completed' | 'active' | 'pending';
  stateLabel: string;
  progressText: string;
  checkpoints: Array<{ label: string; met: boolean }>;
}

interface SandboxGradeOverrides {
  enabled: boolean;
  sealSe612: boolean;
  sealSe624: boolean;
  sealCs604: boolean;
  approveMariamIc: boolean;
  salemFinalExamScore: number; // default 38 (28+38=66) vs e.g. 48 (28+48=76)
  ahmedThesisProgress: number; // default 65 vs e.g. 88
}

export function SystemLifecycleGovernance() {
  const {
    sessionRole,
    isPortalAdmin,
    navigate,
    academicTerms,
    isEnrollmentCalendarWindowOpen,
    coordinatorSyllabi,
    coordinatorEquivalencies,
    admissions,
    offeredCourses,
    tuitionPaid,
    registrationConfirmed,
    professorApprovals,
    studentEnrollmentQueue,
    coordinatorAlerts,
    deptGradeSheets,
    gradeRows,
    supervisionReports,
    supervisedStudents,
    committeeProposals,
    libraryDeposited,
    thesisTitle,
    thesisProgress,
    vpDecisions,
    alumniCandidates,
    requests,
    academicActions,
    smartCards,
    rbacMatrix,
    systemUsers,
    semesterPhases,
    programCourses,
    toggleRbacGate,
    resetRbacMatrix,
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
    academicActivityLogs,
    openStudentFilePage,
    showToast,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<
    'triggers' | 'activity_log' | 'timeline' | 'cast' | 'matrix'
  >('triggers');
  const [episodeFilter, setEpisodeFilter] = useState<'all' | 'completed' | 'active'>('all');
  const [castSearch, setCastSearch] = useState('');
  const [castRoleFilter, setCastRoleFilter] = useState<'all' | PortalRole>('all');

  // Automated Triggers Board local UI state
  const [cardSearch, setCardSearch] = useState('');
  const [programFilter, setProgramFilter] = useState<'all' | 'msc' | 'phd' | 'diploma'>('all');
  const [selectedStageId, setSelectedStageId] = useState<AcademicLifecycleStageId | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const stageResultsRef = useRef<HTMLDivElement | null>(null);

  // Admin Detailed Activity Log local filter & inspection state
  const [activitySearch, setActivitySearch] = useState('');
  const [activityCategoryFilter, setActivityCategoryFilter] = useState<
    'all' | AcademicActivityCategory
  >('all');
  const [activityRoleFilter, setActivityRoleFilter] = useState<'all' | PortalRole>('all');
  const [selectedActivityEntry, setSelectedActivityEntry] =
    useState<AcademicActivityLogEntry | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { kind: 'delete_custom_rule'; ruleId: string; ruleName: string }
    | { kind: 'reset_engine_rules' }
    | { kind: 'reset_rbac' }
  >(null);

  // Encrypted Disaster Recovery Snapshot Modal state
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [snapshotScope, setSnapshotScope] = useState<SnapshotScope>('config');
  const [snapshotPassphrase, setSnapshotPassphrase] = useState('');
  const [snapshotPassphraseConfirm, setSnapshotPassphraseConfirm] = useState('');
  const [showSnapshotPassphrase, setShowSnapshotPassphrase] = useState(false);
  const [snapshotExporting, setSnapshotExporting] = useState(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  // Custom Academic Rule Modal state
  const [customRuleModalOpen, setCustomRuleModalOpen] = useState(false);
  const [editingCustomRuleId, setEditingCustomRuleId] = useState<string | null>(null);
  const [customRuleName, setCustomRuleName] = useState('');
  const [customRuleMetric, setCustomRuleMetric] = useState<CustomAcademicRuleMetric>('gpa');
  const [customRuleOperator, setCustomRuleOperator] = useState<CustomAcademicRuleOperator>('<');
  const [customRuleThreshold, setCustomRuleThreshold] = useState<string>('2.75');
  const [customRuleProgramScope, setCustomRuleProgramScope] =
    useState<CustomAcademicRule['programScope']>('all');
  const [customRuleTargetStage, setCustomRuleTargetStage] =
    useState<AcademicLifecycleStageId>('academic_review_hold');
  const [customRulePriority, setCustomRulePriority] = useState<string>('1');
  const [customRuleRegulationRef, setCustomRuleRegulationRef] = useState('قرار إداري — اللائحة 501');
  const [customRuleDescription, setCustomRuleDescription] = useState('');

  const [sandbox, setSandbox] = useState<SandboxGradeOverrides>({
    enabled: false,
    sealSe612: false,
    sealSe624: false,
    sealCs604: false,
    approveMariamIc: false,
    salemFinalExamScore: 38,
    ahmedThesisProgress: 65,
  });

  const currentRole = isPortalAdmin ? PortalRole.Admin : sessionRole || PortalRole.Leadership;
  const isAdminSession = currentRole === PortalRole.Admin || isPortalAdmin;
  const isLeadershipSession = currentRole === PortalRole.Leadership && !isPortalAdmin;
  const canToggleEngine = isAdminSession || isLeadershipSession;
  const canEditEngine = isAdminSession || isLeadershipSession;
  const currentPlayerSpec = SYSTEM_PLAYERS.find((p) => p.role === currentRole);

  // Live state evaluation for all 6 Episodes from real PortalContext state
  const se612Sheet = deptGradeSheets.find((s) => s.code === 'SE-612');
  const ahmedSupervised = supervisedStudents.find((s) => s.id === 'LA-2025-1042');
  const ahmedAlumni = alumniCandidates.find((a) => a.studentId === 'LA-2025-1042');

  const ep1Done =
    academicTerms.length > 0 &&
    isEnrollmentCalendarWindowOpen &&
    coordinatorSyllabi.some((s) => s.status === 'approved');
  const ep2Done = admissions.some((a) => Boolean(a.assignedUniversityId));
  const approvedEnrollCount = studentEnrollmentQueue.filter(
    (r) => r.deptStatus === 'approved',
  ).length;
  const ackAlertsCount = coordinatorAlerts.filter((a) => a.acknowledged).length;
  const processedRequestsCount = requests.filter((r) => r.status !== 'pending').length;
  const approvedActionsCount = academicActions.filter((a) => a.status === 'approved').length;
  const ep3Done = approvedEnrollCount > 0 && ackAlertsCount > 0;
  const ep4Done = Boolean(
    se612Sheet?.submittedByProfessor &&
      se612Sheet?.approved &&
      se612Sheet?.examsOfficeApproved,
  );
  const ep5Done = Boolean(
    ahmedSupervised?.recommendedForDefense &&
      committeeProposals.some((p) => p.approved) &&
      vpDecisions['ahmed_defense'] &&
      libraryDeposited,
  );
  const issuedAlumniCount = alumniCandidates.filter((c) => c.certificateIssued).length;
  const ep6Done = Boolean(ahmedAlumni?.certificateIssued) || issuedAlumniCount > 0;

  const episodeTelemetryMap: Record<number, EpisodeLiveTelemetry> = {
    1: {
      episodeNumber: 1,
      state: ep1Done ? 'completed' : 'active',
      stateLabel: ep1Done ? 'مكتملة ومفعّلة' : 'قيد التنفيذ',
      progressText: `${academicTerms.length} فصل · ${
        coordinatorSyllabi.filter((s) => s.status === 'approved').length
      }/${coordinatorSyllabi.length} توصيفات معتمدة`,
      checkpoints: [
        { label: `توفر فصل دراسي مفعّل (${academicTerms.length})`, met: academicTerms.length > 0 },
        {
          label: 'نافذة التسجيل أو الإضافة والحذف مفتوحة في التقويم',
          met: isEnrollmentCalendarWindowOpen,
        },
        {
          label: 'اعتماد القسم لتوصيفات/معادلات مرفوعة من المنسق',
          met:
            coordinatorSyllabi.some((s) => s.status === 'approved') ||
            coordinatorEquivalencies.some((e) => e.status === 'approved'),
        },
        {
          label: 'تصديق مجلس المدرسة واعتماد الشؤون العلمية للخطط',
          met:
            Boolean(vpDecisions['school_curriculum_ratification']) ||
            Boolean(vpDecisions['vp_curriculum_final']),
        },
      ],
    },
    2: {
      episodeNumber: 2,
      state: ep2Done ? 'completed' : 'active',
      stateLabel: ep2Done ? 'تم إصدار القيد' : 'بانتظار المسجل العام',
      progressText: `${admissions.filter((a) => Boolean(a.assignedUniversityId)).length}/${
        admissions.length
      } مقبولاً برقم جامعي`,
      checkpoints: [
        { label: `ملفات تنسيب مستوفية لشروط 501 (${admissions.length})`, met: admissions.length > 0 },
        {
          label: 'إصدار الرقم الجامعي وتفعيل بوابة الطالب',
          met: ep2Done,
        },
      ],
    },
    3: {
      episodeNumber: 3,
      state: ep3Done
        ? 'completed'
        : approvedEnrollCount > 0 || registrationConfirmed || tuitionPaid
          ? 'active'
          : 'pending',
      stateLabel: ep3Done ? 'قيد معتمد ومخطَر' : 'تفاعل نشط',
      progressText: `${approvedEnrollCount}/${studentEnrollmentQueue.length} قيد معتمد · ${ackAlertsCount}/${coordinatorAlerts.length} تنبيه مؤكّد · ${processedRequestsCount}/${requests.length} معاملة`,
      checkpoints: [
        {
          label: `اختيار المقررات (${offeredCourses.filter((c) => c.selected).length}) وسداد الرسوم وتأكيد التسجيل`,
          met: tuitionPaid || registrationConfirmed,
        },
        {
          label: 'موافقة الأستاذ المرشد الأولية على الطلبات',
          met: professorApprovals.some((a) => a.status === 'approved'),
        },
        {
          label: 'اعتماد رئيس القسم للقيد وفق الجدول الفصلي والتقويم',
          met: approvedEnrollCount > 0,
        },
        {
          label: 'استلام وتأكيد اطلاع منسق البرنامج على التنبيه',
          met: ackAlertsCount > 0,
        },
        {
          label: `البت في معاملات الطلبة وإجراءات المادة 18 (${processedRequestsCount}/${requests.length} طلب · ${approvedActionsCount}/${academicActions.length} إجراء)`,
          met: processedRequestsCount > 0 && approvedActionsCount > 0,
        },
      ],
    },
    4: {
      episodeNumber: 4,
      state: ep4Done
        ? 'completed'
        : se612Sheet?.submittedByProfessor || se612Sheet?.approved
          ? 'active'
          : 'pending',
      stateLabel: ep4Done
        ? 'مُقفل في السجل النهائي'
        : se612Sheet?.approved
          ? 'بانتظار الدراسة والامتحانات'
          : se612Sheet?.submittedByProfessor
            ? 'بانتظار القسم العلمي'
            : 'بانتظار رفع الأستاذ',
      progressText: `SE-612: ${
        ep4Done
          ? '3/3 حلقات اعتماد'
          : se612Sheet?.approved
            ? '2/3 (معتمد من القسم)'
            : se612Sheet?.submittedByProfessor
              ? '1/3 (مرفوع من الأستاذ)'
              : '0/3'
      }`,
      checkpoints: [
        { label: 'رصد الأستاذ للدرجات ورفع الكشف (قفل التعديل)', met: Boolean(se612Sheet?.submittedByProfessor) },
        { label: 'الاعتماد الأول من مجلس القسم العلمي', met: Boolean(se612Sheet?.approved) },
        { label: 'الاعتماد النهائي من قسم الدراسة والامتحانات', met: Boolean(se612Sheet?.examsOfficeApproved) },
        {
          label: 'تنفيذ التظلمات واعتماد امتحانات غير المكمل (IC) بالدراسة والامتحانات',
          met:
            Boolean(vpDecisions['appeal_salem']) ||
            academicActions.some((a) => a.category === 'ic_exam' && a.status === 'approved'),
        },
      ],
    },
    5: {
      episodeNumber: 5,
      state: ep5Done
        ? 'completed'
        : supervisionReports.length > 0 || libraryDeposited || ahmedSupervised?.recommendedForDefense
          ? 'active'
          : 'pending',
      stateLabel: ep5Done ? 'مُجاز ومودع بالمكتبة' : 'قيد المتابعة البحثية',
      progressText: `${supervisionReports.length} تقارير إشراف · نسبة التقدم ${
        ahmedSupervised?.progress || 65
      }%`,
      checkpoints: [
        { label: `تقارير الإشراف الدورية (${supervisionReports.length})`, met: supervisionReports.length > 0 },
        { label: 'إجازة المشرف العلمي للمناقشة', met: Boolean(ahmedSupervised?.recommendedForDefense) },
        {
          label: 'تصديق مجلس المدرسة واعتماد البحث العلمي للجان المناقشة',
          met:
            Boolean(vpDecisions['ahmed_defense']) ||
            committeeProposals.some(
              (c) =>
                Boolean(vpDecisions[`school_committee_${c.id}`]) &&
                Boolean(vpDecisions[`vp_committee_${c.id}`]),
            ),
        },
        { label: 'الإيداع الإلكتروني للرسالة بالمكتبة', met: libraryDeposited },
      ],
    },
    6: {
      episodeNumber: 6,
      state: ep6Done ? 'completed' : ahmedAlumni?.clearanceComplete ? 'active' : 'pending',
      stateLabel: ep6Done ? 'شهادة موثقة بـ QR' : ahmedAlumni?.clearanceLabel || 'قيد الاستكمال',
      progressText: `${issuedAlumniCount} شهادة صادرة · طالب LA-2025-1042: ${
        ahmedAlumni?.clearanceLabel || 'قيد الاستكمال'
      }`,
      checkpoints: [
        { label: 'سداد الرسوم واعتماد كشف الدرجات النهائي', met: tuitionPaid && ep4Done },
        { label: 'اكتمال براءة الذمة النهائية (4/4)', met: Boolean(ahmedAlumni?.clearanceComplete) },
        { label: 'إصدار شهادة التخرج برمز التحقق QR', met: ep6Done },
      ],
    },
  };

  const completedEpisodesCount = Object.values(episodeTelemetryMap).filter(
    (e) => e.state === 'completed',
  ).length;

  const filteredEpisodes = LIFECYCLE_EPISODES.filter((ep) => {
    if (episodeFilter === 'all') return true;
    const telemetry = episodeTelemetryMap[ep.episodeNumber];
    return episodeFilter === 'completed'
      ? telemetry?.state === 'completed'
      : telemetry?.state !== 'completed';
  });

  const filteredPlayers = SYSTEM_PLAYERS.filter((player) => {
    const matchesRole = castRoleFilter === 'all' || player.role === castRoleFilter;
    const q = castSearch.trim();
    const matchesQuery =
      q === '' ||
      player.actorName.includes(q) ||
      player.actorCode.toLowerCase().includes(q.toLowerCase()) ||
      player.stageTitle.includes(q) ||
      player.mandate.includes(q);
    return matchesRole && matchesQuery;
  });

  // Compute active cards & simulated sandbox cards
  const sandboxEvaluation = useMemo(() => {
    if (!sandbox.enabled) return null;

    const simSheets = deptGradeSheets.map((s) => {
      if (s.code === 'SE-612' && sandbox.sealSe612) {
        return { ...s, submittedByProfessor: true, approved: true, examsOfficeApproved: true };
      }
      if (s.code === 'SE-624' && sandbox.sealSe624) {
        return { ...s, submittedByProfessor: true, approved: true, examsOfficeApproved: true };
      }
      if (s.code === 'CS-604' && sandbox.sealCs604) {
        return { ...s, submittedByProfessor: true, approved: true, examsOfficeApproved: true };
      }
      return s;
    });

    const simRows = gradeRows.map((r) =>
      r.studentId === 'LA-2024-0891' ? { ...r, finalExam: sandbox.salemFinalExamScore } : r,
    );

    const simActions = academicActions.map((a) =>
      a.studentId === 'LA-2025-1114' && sandbox.approveMariamIc
        ? { ...a, status: 'approved' as const, statusLabel: 'معتمد (محاكاة IC)' }
        : a,
    );

    const simFiles = INITIAL_DEPT_STUDENT_FILES.map((file) => {
      if (file.studentId === 'LA-2025-1042') {
        return {
          ...file,
          thesisTitle,
          researchProgress: Math.max(thesisProgress, sandbox.ahmedThesisProgress),
          libraryDeposited,
        };
      }
      return file;
    });

    const simSupervised = supervisedStudents.map((s) =>
      s.id === 'LA-2025-1042'
        ? { ...s, progress: Math.max(s.progress, sandbox.ahmedThesisProgress) }
        : s,
    );

    const liveById = new Map(studentLifecycleCards.map((c) => [c.studentId, c]));
    const evaluated = evaluateStudentLifecycleCards({
      rules: lifecycleTriggerRules,
      engineConfig: academicEngineConfig,
      customRules: customAcademicRules,
      departmentStudentFiles: simFiles,
      gradeRows: simRows,
      deptGradeSheets: simSheets,
      supervisedStudents: simSupervised,
      academicActions: simActions,
      alumniCandidates,
      committeeProposals,
      vpDecisions,
      smartCards,
      timestampLabel: 'معاينة محاكاة الدرجات',
    });

    const simulatedTransitions: StudentLifecycleTransitionEvent[] = [];
    const cardsWithDiff = evaluated.map((card) => {
      const live = liveById.get(card.studentId);
      if (live && live.currentStage !== card.currentStage) {
        const ruleObj = lifecycleTriggerRules.find((r) => r.id === card.lastTriggeredRuleId);
        const customObj = customAcademicRules.find((r) => r.id === card.lastTriggeredRuleId);
        const resolvedName =
          card.lastTriggeredRuleId === 'RULE_MAX_WARNINGS_HOLD'
            ? 'تجاوز حد الإنذارات المسموح بها'
            : customObj?.name || ruleObj?.name || 'محاكاة إتمام الدرجات';
        simulatedTransitions.push({
          id: `SIM-${card.studentId}-${card.currentStage}`,
          studentId: card.studentId,
          studentName: card.studentName,
          fromStage: live.currentStage,
          toStage: card.currentStage,
          ruleId: card.lastTriggeredRuleId || 'MANUAL_RECHECK',
          ruleName: resolvedName,
          triggerReason: card.lastTriggerReason,
          triggeringCourses: card.examSummaries
            .slice(0, 3)
            .map((e) => `${e.courseCode} (${e.letter === 'IC' ? 'IC' : `${e.score}%`})`),
          timestamp: 'محاكاة فورية',
          automated: true,
        });
        return { ...card, previousStage: live.currentStage };
      }
      return card;
    });

    return { cards: cardsWithDiff, transitions: simulatedTransitions };
  }, [
    sandbox,
    deptGradeSheets,
    gradeRows,
    academicActions,
    thesisTitle,
    thesisProgress,
    libraryDeposited,
    supervisedStudents,
    studentLifecycleCards,
    lifecycleTriggerRules,
    academicEngineConfig,
    customAcademicRules,
    alumniCandidates,
    committeeProposals,
    vpDecisions,
    smartCards,
  ]);

  const openCreateCustomRuleModal = () => {
    setEditingCustomRuleId(null);
    setCustomRuleName('');
    setCustomRuleMetric('gpa');
    setCustomRuleOperator('<');
    setCustomRuleThreshold('2.75');
    setCustomRuleProgramScope('all');
    setCustomRuleTargetStage('academic_review_hold');
    setCustomRulePriority('1');
    setCustomRuleRegulationRef('قرار إداري — اللائحة 501');
    setCustomRuleDescription('');
    setCustomRuleModalOpen(true);
  };

  const openEditCustomRuleModal = (rule: CustomAcademicRule) => {
    setEditingCustomRuleId(rule.id);
    setCustomRuleName(rule.name);
    setCustomRuleMetric(rule.metric);
    setCustomRuleOperator(rule.operator);
    setCustomRuleThreshold(String(rule.threshold));
    setCustomRuleProgramScope(rule.programScope);
    setCustomRuleTargetStage(rule.targetStage);
    setCustomRulePriority(String(rule.priority));
    setCustomRuleRegulationRef(rule.regulationRef);
    setCustomRuleDescription(rule.description || '');
    setCustomRuleModalOpen(true);
  };

  const handleSaveCustomRule = (e: React.FormEvent) => {
    e.preventDefault();
    const numericThreshold = Number(customRuleThreshold);
    const numericPriority = Number(customRulePriority);
    if (Number.isNaN(numericThreshold)) {
      showToast('يرجى إدخال قيمة عتبة رقمية صحيحة.');
      return;
    }
    const payload: Omit<CustomAcademicRule, 'id'> = {
      name: customRuleName.trim(),
      enabled: true,
      priority: Number.isNaN(numericPriority) ? 1 : Math.max(1, Math.min(10, numericPriority)),
      metric: customRuleMetric,
      operator: customRuleOperator,
      threshold: Math.max(0, Math.min(100, numericThreshold)),
      programScope: customRuleProgramScope,
      targetStage: customRuleTargetStage,
      regulationRef: customRuleRegulationRef.trim() || 'ضابط مخصص — إدارة النظم',
      description: customRuleDescription.trim() || undefined,
    };

    if (editingCustomRuleId) {
      const existing = customAcademicRules.find((r) => r.id === editingCustomRuleId);
      updateCustomAcademicRule(editingCustomRuleId, {
        ...payload,
        enabled: existing?.enabled ?? true,
      });
    } else {
      const created = addCustomAcademicRule(payload);
      if (!created) return;
    }
    setCustomRuleModalOpen(false);
  };

  const displayedCards: StudentLifecycleCardState[] =
    sandboxEvaluation?.cards || studentLifecycleCards;
  const displayedTransitions: StudentLifecycleTransitionEvent[] = sandbox.enabled
    ? [...(sandboxEvaluation?.transitions || []), ...lifecycleTransitionHistory]
    : lifecycleTransitionHistory;

  const filteredCards = displayedCards.filter((card) => {
    const matchesProg = programFilter === 'all' || card.programKey === programFilter;
    const q = cardSearch.trim().toLowerCase();
    const matchesQ =
      q === '' ||
      card.studentName.toLowerCase().includes(q) ||
      card.studentId.toLowerCase().includes(q) ||
      card.programName.toLowerCase().includes(q) ||
      card.examSummaries.some((e) => e.courseCode.toLowerCase().includes(q));
    return matchesProg && matchesQ;
  });

  const selectedCard =
    displayedCards.find((c) => c.studentId === selectedCardId) || null;
  const stageMetaMap = new Map(LIFECYCLE_STAGES.map((s) => [s.id, s]));
  const enabledRulesCount = lifecycleTriggerRules.filter((r) => r.enabled).length;
  const movedCardsCount = displayedCards.filter((c) => Boolean(c.previousStage)).length;

  const enterSandboxPreset = (
    updater: (prev: SandboxGradeOverrides) => SandboxGradeOverrides,
    toastText: string,
  ) => {
    setSandbox((prev) => updater({ ...prev, enabled: true }));
    showToast(toastText);
  };

  const resetSandbox = () => {
    setSandbox({
      enabled: false,
      sealSe612: false,
      sealSe624: false,
      sealCs604: false,
      approveMariamIc: false,
      salemFinalExamScore: 38,
      ahmedThesisProgress: 65,
    });
    showToast('تمت العودة إلى القراءة الحية الفعلية من سجلات المنظومة.');
  };

  const handleExportCsv = () => {
    const headers = ['الحلقة', 'العنوان', 'الدور القيادي', 'الحالة الحية', 'التقدم', 'ضابط اللائحة'];
    const rows = LIFECYCLE_EPISODES.map((ep) => {
      const tel = episodeTelemetryMap[ep.episodeNumber];
      const lead = SYSTEM_PLAYERS.find((p) => p.role === ep.leadRole);
      return [
        String(ep.episodeNumber),
        ep.title,
        lead?.stageTitle || ep.leadRole,
        tel?.stateLabel || '',
        tel?.progressText || '',
        ep.gateRule,
      ];
    });
    const csv = buildSafeCsvContent(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'regulation-501-system-lifecycle.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير مخطط دورة حياة المنظومة وحالة الحلقات (CSV).');
  };

  const openSnapshotModal = () => {
    setSnapshotScope('config');
    setSnapshotPassphrase('');
    setSnapshotPassphraseConfirm('');
    setShowSnapshotPassphrase(false);
    setSnapshotError(null);
    setSnapshotModalOpen(true);
  };

  const closeSnapshotModal = () => {
    setSnapshotModalOpen(false);
    setSnapshotPassphrase('');
    setSnapshotPassphraseConfirm('');
    setSnapshotError(null);
  };

  const handleExportEncryptedSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminSession || rbacMatrix[PortalRole.Admin]?.rbac_audit_admin !== true) {
      showToast('تصدير النسخ الاحتياطية المشفرة محصور بصلاحية مدير النظام فقط.');
      return;
    }

    const validation = validateBackupPassphrase(snapshotPassphrase, snapshotPassphraseConfirm);
    if (!validation.valid) {
      setSnapshotError(validation.error || 'يرجى التحقق من عبارة المرور.');
      return;
    }

    setSnapshotError(null);
    setSnapshotExporting(true);
    try {
      const configPayload = {
        academicEngineConfig,
        autoLifecycleTriggersEnabled,
        lifecycleTriggerRules,
        customAcademicRules,
        rbacMatrix,
      };

      const snapshotData =
        snapshotScope === 'full'
          ? {
              ...configPayload,
              academicTerms,
              semesterPhases,
              programCourses,
              systemUsers,
              deptGradeSheets,
              gradeRows,
              studentLifecycleCards,
              lifecycleTransitionHistory,
              academicActivityLogs,
              smartCards,
            }
          : configPayload;

      const { envelope, fileName, checksumPrefix } = await createEncryptedSnapshotFile({
        scope: snapshotScope,
        passphrase: snapshotPassphrase,
        actorName: currentPlayerSpec?.actorName || 'مدير النظم',
        actorCode: currentPlayerSpec?.actorCode || 'SYS-ADM-01',
        role: currentRole,
        data: snapshotData,
      });

      const blob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);

      recordSnapshotExport({
        scope: snapshotScope,
        fileName,
        checksumPrefix,
      });
      closeSnapshotModal();
      showToast(`تم تشفير وتنزيل النسخة الاحتياطية (${fileName}).`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر تشفير وتصدير النسخة الاحتياطية.';
      setSnapshotError(msg);
    } finally {
      setSnapshotExporting(false);
    }
  };

  const filteredActivityLogs = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return academicActivityLogs.filter((entry) => {
      const matchesCat =
        activityCategoryFilter === 'all' || entry.category === activityCategoryFilter;
      const matchesRole =
        activityRoleFilter === 'all' || entry.actorRole === activityRoleFilter;
      const matchesQ =
        q === '' ||
        entry.id.toLowerCase().includes(q) ||
        entry.settingLabel.toLowerCase().includes(q) ||
        entry.settingKey.toLowerCase().includes(q) ||
        entry.targetLabel.toLowerCase().includes(q) ||
        entry.previousValue.toLowerCase().includes(q) ||
        entry.newValue.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.sourceScreen.toLowerCase().includes(q);
      return matchesCat && matchesRole && matchesQ;
    });
  }, [academicActivityLogs, activitySearch, activityCategoryFilter, activityRoleFilter]);

  const activityCategoryCounts = useMemo(() => {
    let warningsThresholds = 0;
    let engineAndRules = 0;
    let gradesExams = 0;
    let rbacAndScans = 0;
    academicActivityLogs.forEach((item) => {
      if (item.category === 'warnings_thresholds') warningsThresholds += 1;
      else if (item.category === 'engine_parameters' || item.category === 'custom_rules')
        engineAndRules += 1;
      else if (item.category === 'grades_exams') gradesExams += 1;
      else rbacAndScans += 1;
    });
    return { warningsThresholds, engineAndRules, gradesExams, rbacAndScans };
  }, [academicActivityLogs]);

  const handleExportActivityLogCsv = () => {
    const headers = [
      'المعرّف',
      'التوقيت',
      'التصنيف',
      'الإعداد المعدّل',
      'الهدف / النطاق',
      'القيمة السابقة',
      'القيمة الجديدة',
      'المنفّذ',
      'الدور الوظيفي',
      'مصدر التعديل',
      'الملخص',
    ];
    const rows = filteredActivityLogs.map((entry) => [
      entry.id,
      entry.timestamp,
      ACADEMIC_ACTIVITY_CATEGORY_LABELS[entry.category],
      entry.settingLabel,
      entry.targetLabel,
      entry.previousValue,
      entry.newValue,
      entry.actorName,
      PORTAL_ROLE_LABELS[entry.actorRole] || entry.actorRole,
      entry.sourceScreen,
      entry.summary,
    ]);
    const csv = buildSafeCsvContent(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'academic-settings-activity-log.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`تم تصدير ${filteredActivityLogs.length} سجل من سجل نشاط التعديلات الأكاديمية (CSV).`);
  };

  const getActivityCategoryBadgeVariant = (
    category: AcademicActivityCategory,
  ): 'warning' | 'success' | 'error' | 'secondary' => {
    switch (category) {
      case 'warnings_thresholds':
        return 'warning';
      case 'grades_exams':
      case 'custom_rules':
        return 'success';
      case 'rbac_policy':
        return 'error';
      default:
        return 'secondary';
    }
  };

  const getStageAccentBorder = (stageId: AcademicLifecycleStageId): string => {
    switch (stageId) {
      case 'academic_review_hold':
        return 'border-error/40';
      case 'exams_passed_promoted':
      case 'defense_committee_ready':
      case 'graduation_cleared':
        return 'border-success/40';
      case 'research_thesis_stage':
        return 'border-warning/40';
      default:
        return 'border-light-outline-variant';
    }
  };

  const selectedStageMeta = selectedStageId ? stageMetaMap.get(selectedStageId) || null : null;
  const stageAssociatedRecords = useMemo(() => {
    if (!selectedStageId) return [];
    return filteredCards.filter((card) => card.currentStage === selectedStageId);
  }, [filteredCards, selectedStageId]);

  if (selectedCard) {
    const activeMeta = stageMetaMap.get(selectedCard.currentStage);
    return (
      <PortalLayout
        role={currentRole}
        title={`ملف انتقال البطاقة: ${selectedCard.studentName}`}
        subtitle={`${selectedCard.studentId} · ${selectedCard.programName} — تقييم محرك اللائحة 501`}
      >
        <section className="flex flex-col gap-gutter-md">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <button
              type="button"
              onClick={() => setSelectedCardId(null)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
              <span>العودة إلى لوحة حوكمة دورة الحياة</span>
            </button>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {selectedCard.smartCardToken && isAdminSession && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId(null);
                    navigate(ScreenId.SmartIdCards);
                  }}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                >
                  فتح سجل البطاقة الذكية ({selectedCard.smartCardToken})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const id = selectedCard.studentId;
                  setSelectedCardId(null);
                  openStudentFilePage(id, ScreenId.SystemLifecycleGovernance, 'progress');
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  folder_shared
                </span>
                <span>فتح ملف الطالب الشامل</span>
              </button>
            </div>
          </div>

          <section
            aria-label="ملخص انتقال الطالب"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-light-outline-variant"
          >
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">المرحلة الحالية</span>
              <span className="font-headline text-title-md text-light-on-surface">
                {activeMeta?.title}
              </span>
              <div>
                <Badge variant={activeMeta?.badgeVariant || 'secondary'}>
                  {activeMeta?.shortLabel}
                </Badge>
              </div>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">المعدل التراكمي</span>
                <span
                  className="material-symbols-outlined text-[16px] text-light-primary"
                  title={GPA_INTEGRITY_POLICY.statementAr}
                  aria-hidden="true"
                >
                  lock
                </span>
              </div>
              <span className="font-mono text-headline-sm text-light-primary tabular-nums">
                {selectedCard.gpa} / 4.00
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                الساعات: {selectedCard.completedCredits} / {selectedCard.requiredCredits} · {GPA_INTEGRITY_POLICY.shortNoteAr}
              </span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">التقدم البحثي</span>
              <span className="font-mono text-headline-sm text-success tabular-nums">
                {selectedCard.researchProgress}%
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                {selectedCard.libraryDeposited ? 'تم الإيداع بالمكتبة' : 'قيد الاستكمال'}
              </span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">سبب التحفيز التلقائي</span>
                <Badge
                  variant={
                    selectedCard.maxWarningsExceeded
                      ? 'error'
                      : selectedCard.warningsCount > 0
                        ? 'warning'
                        : 'secondary'
                  }
                >
                  إنذارات: {selectedCard.warningsCount}/{academicEngineConfig.maxAllowedWarnings}
                </Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface">
                {selectedCard.lastTriggerReason}
              </p>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                كشف الدرجات الامتحانية المغذّي للمحرك ({selectedCard.examSummaries.length} مقررات)
              </h2>
            </header>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md">المقرر</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-center">الدرجة</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-center">التقدير</th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-center">حالة المحضر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {selectedCard.examSummaries.map((ex) => (
                    <tr key={`${selectedCard.studentId}-page-${ex.courseCode}`} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-mono text-body-sm text-light-primary block">
                          {ex.courseCode}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {ex.courseName}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md text-center font-mono text-body-md tabular-nums">
                        {ex.letter === 'IC' ? 'غير مكمل' : `${ex.score}/100`}
                      </td>
                      <td className="px-gutter-md py-gutter-md text-center font-mono text-body-md">
                        {ex.letter}
                      </td>
                      <td className="px-gutter-md py-gutter-md text-center">
                        <Badge
                          variant={
                            !ex.sealedByExamsOffice
                              ? 'warning'
                              : ex.passed
                                ? 'success'
                                : 'error'
                          }
                        >
                          {ex.sealedByExamsOffice
                            ? ex.passed
                              ? 'مقفل وناجح'
                              : `مقفل (< ${academicEngineConfig.minPassScore}%)`
                            : 'بانتظار القفل'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      role={currentRole}
      title="دورة حياة المنظومة ومحفزات انتقال الطلبة التلقائية (501)"
      subtitle={`نظام الحوكمة الآلي لترحيل بطاقات حالات الطلبة بناءً على الدرجات الامتحانية المعتمدة، وتنسيق أدوار اللاعبين (${SYSTEM_PLAYERS.length} أدوار) ومصفوفة RBAC`}
    >
      {/* 4 Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              حلقات الدورة المكتملة
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              account_tree
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {completedEpisodesCount} / {LIFECYCLE_EPISODES.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            متابعة حية لتقدم الحلقات عبر البوابات
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طاقم الأدوار وبوابات RBAC
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {SYSTEM_PLAYERS.length} · {RBAC_GATES.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            أدوار مقيدة الجلسة دون تبديل بعد الدخول
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              قواعد المحفزات التلقائية
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              bolt
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {enabledRulesCount} / {lifecycleTriggerRules.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {autoLifecycleTriggersEnabled ? 'المحرك نشط — يستجيب لإقفال الدرجات' : 'المحرك متوقف مؤقتاً'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              بطاقات الطلبة والانتقالات المسجلة
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              swap_horiz
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {displayedCards.length} · {displayedTransitions.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            بطاقات نشطة · انتقالات مراحل موثقة
          </p>
        </article>
      </section>

      {/* Active Session Role Guardrail Banner */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-md text-light-on-surface">
            جلسة الحوكمة النشطة: {currentPlayerSpec?.actorName}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {currentPlayerSpec?.actorCode} · {currentPlayerSpec?.stageTitle} · آخر تقييم للمحفزات: {lifecycleLastRunAt}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm print:hidden">
          <button
            type="button"
            onClick={() => {
              setActiveTab('triggers');
              runLifecycleTriggerScan('فحص مباشر من شريط الحوكمة');
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-primary/40 bg-light-primary/10 text-light-primary font-label text-label-md hover:bg-light-primary/15 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              sync
            </span>
            <span>فحص المحفزات الآن</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>تصدير CSV</span>
          </button>
          {isAdminSession && (
            <button
              type="button"
              onClick={openSnapshotModal}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                encrypted
              </span>
              <span>نسخة احتياطية مشفرة (JSON)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              print
            </span>
            <span>طباعة المخطط</span>
          </button>
        </div>
      </section>

      {/* Main Navigation Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام حوكمة دورة الحياة"
          className="print:hidden flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'triggers'}
            onClick={() => setActiveTab('triggers')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change inline-flex items-center gap-gutter-xs ${
              activeTab === 'triggers'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span>محفزات انتقال الحالات التلقائية ({displayedCards.length} بطاقات)</span>
            {movedCardsCount > 0 && (
              <Badge variant="success">{movedCardsCount} منتقلة</Badge>
            )}
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'activity_log'}
            onClick={() => setActiveTab('activity_log')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change inline-flex items-center gap-gutter-xs ${
              activeTab === 'activity_log'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span>سجل نشاط التعديلات الأكاديمية</span>
            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
              ({academicActivityLogs.length})
            </span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'timeline'}
            onClick={() => setActiveTab('timeline')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'timeline'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            الخط الدرامي لدورة الحياة (الحلقات 1–6)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'cast'}
            onClick={() => setActiveTab('cast')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'cast'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            طاقم اللاعبين وحدود الصلاحيات ({SYSTEM_PLAYERS.length} أدوار)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'matrix'}
            onClick={() => setActiveTab('matrix')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'matrix'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            مصفوفة الحواجز التنفيذية (RBAC)
          </button>
        </div>

        {/* Tab 0: Automated Grade-Driven Student Lifecycle Triggers */}
        {activeTab === 'triggers' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Engine Status & Live vs Grade-Completion Simulator Bar */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs max-w-2xl">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      محرك الترحيل التلقائي لبطاقات حالات الطلبة (501)
                    </h3>
                    <Badge variant={autoLifecycleTriggersEnabled ? 'success' : 'warning'}>
                      {autoLifecycleTriggersEnabled ? 'مفعّل تلقائياً' : 'متوقف مؤقتاً'}
                    </Badge>
                    {sandbox.enabled && (
                      <Badge variant="warning">وضع محاكاة الدرجات (معاينة غير محفوظة)</Badge>
                    )}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    يراقب المحرك محاضر الدرجات المقفلة من قسم الدراسة والامتحانات (<span className="font-mono">examsOfficeApproved</span>)، وطلبات غير المكمل (IC)، ونسبة إنجاز الرسالة وبراءة الذمة، لتحريك بطاقة كل طالب تلقائياً عبر المراحل الست وتوثيق الانتقال في سجل التدقيق.
                  </p>
                </div>

                <div className="print:hidden flex flex-wrap items-center gap-gutter-sm">
                  {canToggleEngine && (
                    <button
                      type="button"
                      onClick={() => setAutoLifecycleTriggersEnabled(!autoLifecycleTriggersEnabled)}
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                        autoLifecycleTriggersEnabled
                          ? 'border-warning/50 text-warning hover:bg-warning-container/40'
                          : 'border-success/50 text-success hover:bg-success-container/40'
                      }`}
                    >
                      {autoLifecycleTriggersEnabled ? 'إيقاف الترحيل التلقائي مؤقتاً' : 'تفعيل الترحيل التلقائي'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      sandbox.enabled
                        ? resetSandbox()
                        : setSandbox((prev) => ({ ...prev, enabled: true }))
                    }
                    className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                      sandbox.enabled
                        ? 'bg-warning-container border-warning text-on-warning-container'
                        : 'border-light-outline-variant text-light-primary hover:bg-light-surface-container-low'
                    }`}
                  >
                    {sandbox.enabled ? 'إنهاء المحاكاة والعودة للحي' : 'فتح مختبر محاكاة إتمام الدرجات'}
                  </button>
                </div>
              </div>

              {/* Exam Sheets Real-Time Sync Strip */}
              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface">
                  حالة محاضر الامتحانات المرتبطة بالمحفزات:
                </span>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {deptGradeSheets.map((sheet) => {
                    const simSealed =
                      sandbox.enabled &&
                      ((sheet.code === 'SE-612' && sandbox.sealSe612) ||
                        (sheet.code === 'SE-624' && sandbox.sealSe624) ||
                        (sheet.code === 'CS-604' && sandbox.sealCs604));
                    const isSealed = sheet.examsOfficeApproved || simSealed;
                    return (
                      <div
                        key={sheet.code}
                        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                      >
                        <span className="font-mono text-body-sm text-light-primary">{sheet.code}</span>
                        <Badge variant={isSealed ? 'success' : sheet.approved ? 'warning' : 'secondary'}>
                          {simSealed
                            ? 'مقفل (محاكاة)'
                            : sheet.examsOfficeApproved
                              ? 'مقفل نهائياً'
                              : sheet.approved
                                ? 'معتمد بالقسم — بانتظار القفل'
                                : sheet.submittedByProfessor
                                  ? 'مرفوع من الأستاذ'
                                  : 'قيد الرصد'}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Grade Completion Sandbox Panel */}
              {sandbox.enabled && (
                <div className="p-gutter-md rounded-md border border-warning/50 bg-warning-container/25 flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div>
                      <h4 className="font-title text-title-md text-light-on-surface">
                        مختبر محاكاة إتمام الدرجات الامتحانية (معاينة فورية دون المساس ببيانات الاعتماد الحية)
                      </h4>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        جرّب قفل محاضر الامتحانات أو تعديل درجة امتحان طالب لمتابعة انتقال البطاقات تلقائياً بين الأعمدة أدناه.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetSandbox}
                      className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
                    >
                      استعادة البيانات الحية
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() =>
                        enterSandboxPreset(
                          (p) => ({ ...p, sealSe612: !p.sealSe612 }),
                          'تمت محاكاة قفل محضر SE-612 (أحمد 90% يتقدم، سالم 66% يتحول للمراجعة).',
                        )
                      }
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-sm whitespace-nowrap ${
                        sandbox.sealSe612
                          ? 'bg-success-container border-success text-on-success-container'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {sandbox.sealSe612 ? '✓ محضر SE-612 مقفل' : 'محاكاة قفل محضر SE-612'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        enterSandboxPreset(
                          (p) => ({ ...p, sealSe624: !p.sealSe624 }),
                          'تمت محاكاة قفل محضر SE-624 (فاطمة الزروق تنتقل لجاهزية المناقشة).',
                        )
                      }
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-sm whitespace-nowrap ${
                        sandbox.sealSe624
                          ? 'bg-success-container border-success text-on-success-container'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {sandbox.sealSe624 ? '✓ محضر SE-624 مقفل' : 'محاكاة قفل محضر SE-624'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        enterSandboxPreset(
                          (p) => ({ ...p, approveMariamIc: !p.approveMariamIc }),
                          'تمت محاكاة اعتماد ورصد درجة غير المكمل IC لمريم الفيتوري (84%).',
                        )
                      }
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-sm whitespace-nowrap ${
                        sandbox.approveMariamIc
                          ? 'bg-success-container border-success text-on-success-container'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {sandbox.approveMariamIc
                        ? '✓ رصد نجاح IC لمريم (84%)'
                        : 'محاكاة رصد امتحان IC لمريم (SE-602)'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        enterSandboxPreset(
                          (p) => ({
                            ...p,
                            sealSe612: true,
                            salemFinalExamScore: p.salemFinalExamScore < 42 ? 48 : 38,
                          }),
                          'تم تعديل درجة النهائي لسالم المصراتي وإعادة تقييم الانتقال.',
                        )
                      }
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary whitespace-nowrap"
                    >
                      درجة سالم المصراتي في SE-612: {28 + sandbox.salemFinalExamScore}% (تبديل نجاح/تعثر)
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        enterSandboxPreset(
                          (p) => ({
                            ...p,
                            sealSe612: true,
                            ahmedThesisProgress: p.ahmedThesisProgress >= 85 ? 65 : 88,
                          }),
                          'تم تحديث نسبة البحث لأحمد السنوسي مع قفل SE-612 لمراقبة الترقية للمناقشة.',
                        )
                      }
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary whitespace-nowrap"
                    >
                      تقدم بحث أحمد السنوسي: {sandbox.ahmedThesisProgress}% (تبديل 65% / 88%)
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Student Status Cards Filter & Pipeline Board */}
            <section className="flex flex-col gap-gutter-md">
              <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <input
                    type="search"
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder="ابحث بالاسم، الرقم الجامعي، أو رمز المقرر..."
                    aria-label="بحث في بطاقات حالات الطلبة"
                    className="w-72 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
                  />
                  <SearchableSelect
                    aria-label="تصفية حسب البرنامج العلمي"
                    value={programFilter}
                    onChange={(e) =>
                      setProgramFilter(e.target.value as 'all' | 'msc' | 'phd' | 'diploma')
                    }
                    searchPlaceholder="اختر البرنامج..."
                    className="min-w-[220px]"
                  >
                    <option value="all">جميع البرامج ({displayedCards.length} بطاقات)</option>
                    <option value="msc">ماجستير هندسة البرمجيات</option>
                    <option value="phd">دكتوراه علوم الحاسوب</option>
                    <option value="diploma">دبلوم عالي الأمن السيبراني</option>
                  </SearchableSelect>
                  {(cardSearch.trim() !== '' ||
                    programFilter !== 'all' ||
                    selectedStageId !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCardSearch('');
                        setProgramFilter('all');
                        setSelectedStageId(null);
                      }}
                      className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        filter_alt_off
                      </span>
                      <span>مسح الفلاتر</span>
                    </button>
                  )}
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  اضغط على أي بطاقة مرحلة لعرض وتصفية سجلات الطلبة المرتبطة بها أدناه مباشرة
                </span>
              </div>

              {/* Clickable Stage Summary Cards (Filter Associated Records) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                {LIFECYCLE_STAGES.map((stage) => {
                  const stageCount = filteredCards.filter((c) => c.currentStage === stage.id).length;
                  const isSelected = selectedStageId === stage.id;
                  return (
                    <button
                      key={`selector-${stage.id}`}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedStageId((prev) => (prev === stage.id ? null : stage.id));
                        stageResultsRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      }}
                      className={`text-right rounded-md border p-gutter-md flex items-center justify-between gap-gutter-sm transition-colors duration-state-change ${
                        isSelected
                          ? 'border-light-primary bg-light-primary/5'
                          : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center gap-gutter-xs min-w-0">
                        <span className="material-symbols-outlined text-light-primary text-[20px] shrink-0" aria-hidden="true">
                          {stage.icon}
                        </span>
                        <div className="min-w-0">
                          <span className="font-title text-title-sm text-light-on-surface block truncate">
                            {stage.order}. {stage.shortLabel}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant block truncate">
                            {stage.regulationRef}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-title-lg text-light-primary tabular-nums shrink-0">
                        {stageCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Associated Filtered Records Panel when a Stage Card is clicked */}
              {selectedStageMeta && (
                <div
                  ref={stageResultsRef}
                  aria-live="polite"
                  className="bg-light-surface-container-lowest border border-light-primary/50 rounded-md overflow-hidden"
                >
                  <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div>
                      <h4 className="font-headline text-title-md text-light-on-surface">
                        السجلات المرتبطة بـ «{selectedStageMeta.title}» ({stageAssociatedRecords.length})
                      </h4>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {selectedStageMeta.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedStageId(null)}
                      className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      إلغاء التصفية وعرض جميع المراحل
                    </button>
                  </header>

                  {stageAssociatedRecords.length === 0 ? (
                    <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                      لا توجد سجلات طلبة مطابقة لهذه المرحلة وفق محددات البحث الحالية.
                    </p>
                  ) : (
                    <div className="divide-y divide-light-outline-variant">
                      {stageAssociatedRecords.map((rec) => (
                        <div
                          key={`stage-rec-${rec.studentId}`}
                          className="px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md hover:bg-light-surface-container-low"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-gutter-sm">
                              <span className="font-body text-body-md text-light-on-surface font-medium">
                                {rec.studentName}
                              </span>
                              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                                {rec.studentId}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {rec.programName}
                              </span>
                            </div>
                            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 tabular-nums">
                              GPA {rec.gpa} · الساعات {rec.completedCredits}/{rec.requiredCredits} · البحث {rec.researchProgress}% — {rec.lastTriggerReason}
                            </p>
                          </div>
                          <div className="flex items-center gap-gutter-xs shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedCardId(rec.studentId)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap"
                            >
                              معاينة الدرجات والمحفز
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openStudentFilePage(
                                  rec.studentId,
                                  ScreenId.SystemLifecycleGovernance,
                                  'progress',
                                )
                              }
                              className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap"
                            >
                              فتح ملف الطالب
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 6 Stage Columns Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
                {LIFECYCLE_STAGES.map((stage) => {
                  const stageCards = filteredCards.filter((c) => c.currentStage === stage.id);
                  return (
                    <section
                      key={stage.id}
                      aria-label={stage.title}
                      className={`h-full bg-light-surface-container-low border ${getStageAccentBorder(
                        stage.id,
                      )} rounded-md p-gutter-md flex flex-col gap-gutter-sm`}
                    >
                      <header className="pb-gutter-sm border-b border-light-outline-variant flex items-start justify-between gap-gutter-sm">
                        <div className="flex items-start gap-gutter-xs">
                          <span
                            className="material-symbols-outlined text-light-primary text-[20px] mt-0.5 shrink-0"
                            aria-hidden="true"
                          >
                            {stage.icon}
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <h4 className="font-title text-title-md text-light-on-surface">
                              {stage.order}. {stage.shortLabel}
                            </h4>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {stage.regulationRef}
                            </span>
                          </div>
                        </div>
                        <Badge variant={stage.badgeVariant}>{stageCards.length}</Badge>
                      </header>

                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {stage.description}
                      </p>

                      <div className="flex flex-col gap-gutter-sm flex-1">
                        {stageCards.length === 0 ? (
                          <div className="flex-1 min-h-[110px] rounded border border-dashed border-light-outline-variant bg-light-surface-container-lowest/60 flex items-center justify-center p-gutter-md text-center">
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              لا توجد بطاقات طلاب في هذه المرحلة حالياً
                            </span>
                          </div>
                        ) : (
                          stageCards.map((card) => {
                            const prevStageMeta = card.previousStage
                              ? stageMetaMap.get(card.previousStage)
                              : undefined;
                            return (
                              <article
                                key={card.studentId}
                                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
                              >
                                <div className="flex items-start justify-between gap-gutter-xs">
                                  <div>
                                    <h5 className="font-title text-title-md text-light-on-surface">
                                      {card.studentName}
                                    </h5>
                                    <div className="flex flex-wrap items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                      <span className="font-mono text-light-primary tabular-nums">
                                        {card.studentId}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>{card.programName}</span>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1 justify-end">
                                    {card.warningsCount > 0 && (
                                      <Badge variant={card.maxWarningsExceeded ? 'error' : 'warning'}>
                                        إنذارات: {card.warningsCount}/{academicEngineConfig.maxAllowedWarnings}
                                      </Badge>
                                    )}
                                    {card.smartCardToken && (
                                      <Badge
                                        variant={card.smartCardStatus === 'active' ? 'success' : 'warning'}
                                      >
                                        QR سارية
                                      </Badge>
                                    )}
                                  </div>
                                </div>

                                {prevStageMeta && (
                                  <div className="px-gutter-sm py-1 rounded bg-success-container/50 border border-success/30 font-label text-label-sm text-on-success-container flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                      trending_up
                                    </span>
                                    <span>
                                      انتقل تلقائياً من «{prevStageMeta.shortLabel}»
                                    </span>
                                  </div>
                                )}

                                {/* Compact Academic Metrics */}
                                <div className="grid grid-cols-3 gap-gutter-xs text-center bg-light-surface-container-low rounded p-gutter-xs">
                                  <div>
                                    <span className="block font-body text-body-sm text-light-on-surface-variant">
                                      المعدل
                                    </span>
                                    <span className="font-mono text-label-md text-light-on-surface tabular-nums">
                                      {card.gpa}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block font-body text-body-sm text-light-on-surface-variant">
                                      الساعات
                                    </span>
                                    <span className="font-mono text-label-md text-light-on-surface tabular-nums">
                                      {card.completedCredits}/{card.requiredCredits}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block font-body text-body-sm text-light-on-surface-variant">
                                      البحث
                                    </span>
                                    <span className="font-mono text-label-md text-light-primary tabular-nums">
                                      {card.researchProgress}%
                                    </span>
                                  </div>
                                </div>

                                {/* Exam Grade Chips */}
                                <div className="flex flex-wrap gap-1">
                                  {card.examSummaries.slice(0, 4).map((exam) => (
                                    <span
                                      key={`${card.studentId}-${exam.courseCode}`}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-body-sm tabular-nums ${
                                        !exam.sealedByExamsOffice
                                          ? 'border-warning/40 bg-warning-container/30 text-light-on-surface'
                                          : exam.passed
                                            ? 'border-success/40 bg-success-container/40 text-on-success-container'
                                            : 'border-error/40 bg-light-error-container text-light-on-error-container'
                                      }`}
                                    >
                                      <span>{exam.courseCode}</span>
                                      <span>
                                        {exam.letter === 'IC' ? 'IC' : `${exam.score}%`}
                                      </span>
                                      <span
                                        className="material-symbols-outlined text-[13px]"
                                        aria-hidden="true"
                                      >
                                        {exam.sealedByExamsOffice
                                          ? exam.passed
                                            ? 'lock'
                                            : 'error'
                                          : 'schedule'}
                                      </span>
                                    </span>
                                  ))}
                                </div>

                                {/* Trigger Explanation */}
                                <p className="font-body text-body-sm text-light-on-surface-variant leading-snug">
                                  {card.lastTriggerReason}
                                </p>

                                <footer className="pt-gutter-xs border-t border-light-outline-variant flex items-center justify-between gap-gutter-xs">
                                  <span className="font-mono text-body-sm text-light-on-surface-variant">
                                    مقفلة: {card.sealedPassedCount} · معلقة: {card.pendingExamCount}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCardId(card.studentId)}
                                    className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
                                  >
                                    تفاصيل الدرجات والانتقال
                                  </button>
                                </footer>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            </section>

            {/* Academic Engine Policy: Global Thresholds & Warnings Limit */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    ضوابط المحرك الأكاديمي والعتبات وحدّ الإنذارات (اللائحة 501)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {canEditEngine
                      ? 'صلاحية مدير النظم والقيادة العليا: تعديل عدد الإنذارات الأكاديمية المسموح بها وكافة عتبات النجاح والترقية مع إعادة التقييم الفوري للطلبة.'
                      : 'عرض رقابي — تعديل عتبات المحرك الأكاديمي وحدّ الإنذارات محصور بمدير النظام والقيادة العليا.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Badge variant="secondary">
                    الحد الأقصى للإنذارات: {academicEngineConfig.maxAllowedWarnings}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setActiveTab('activity_log')}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      history
                    </span>
                    <span>عرض سجل النشاط التفصيلي ({academicActivityLogs.length})</span>
                  </button>
                </div>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-max-warnings" className="font-label text-label-md text-light-on-surface">
                    عدد الإنذارات المسموح بها
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-max-warnings"
                      value={academicEngineConfig.maxAllowedWarnings}
                      min={0}
                      max={10}
                      step={1}
                      unitLabel="إنذار"
                      ariaLabel="عدد الإنذارات المسموح بها"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ maxAllowedWarnings: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.maxAllowedWarnings} إنذار
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    تجاوز هذا العدد يحوّل البطاقة للمراجعة الحرجة فوراً
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-warning-gpa" className="font-label text-label-md text-light-on-surface">
                    عتبة معدل الإنذار الأكاديمي (GPA)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-warning-gpa"
                      value={academicEngineConfig.warningGpaThreshold}
                      min={1}
                      max={4}
                      step={0.05}
                      decimals={2}
                      ariaLabel="عتبة معدل الإنذار الأكاديمي"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ warningGpaThreshold: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.warningGpaThreshold.toFixed(2)}
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    المادة 24 — احتساب إنذار أكاديمي إذا نزل المعدل دونه
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-min-pass" className="font-label text-label-md text-light-on-surface">
                    عتبة النجاح الصغرى للمقررات (%)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-min-pass"
                      value={academicEngineConfig.minPassScore}
                      min={50}
                      max={95}
                      step={1}
                      unitLabel="%"
                      ariaLabel="عتبة النجاح الصغرى للمقررات"
                      onCommit={(nextVal) => updateAcademicEngineConfig({ minPassScore: nextVal })}
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minPassScore}%
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    الحد الأدنى لاجتياز المقرر في كشوف الامتحانات
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-min-gpa" className="font-label text-label-md text-light-on-surface">
                    الحد الأدنى للمعدل للترقية (GPA)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-min-gpa"
                      value={academicEngineConfig.minGpa}
                      min={1.5}
                      max={4}
                      step={0.05}
                      decimals={2}
                      ariaLabel="الحد الأدنى للمعدل للترقية"
                      onCommit={(nextVal) => updateAcademicEngineConfig({ minGpa: nextVal })}
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minGpa.toFixed(2)}
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    معدل البقاء الأكاديمي والترقية التلقائية
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-min-credits" className="font-label text-label-md text-light-on-surface">
                    الساعات المطلوبة للانتقال البحثي
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-min-credits"
                      value={academicEngineConfig.minCreditsForResearch}
                      min={3}
                      max={48}
                      step={1}
                      unitLabel="ساعة"
                      ariaLabel="الساعات المطلوبة للانتقال البحثي"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ minCreditsForResearch: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minCreditsForResearch} ساعة
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    الحد الأدنى من الساعات المعتمدة لبدء مرحلة الرسالة
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-msc-research" className="font-label text-label-md text-light-on-surface">
                    عتبة التقدم البحثي — ماجستير (%)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-msc-research"
                      value={academicEngineConfig.minResearchProgressForResearch}
                      min={20}
                      max={100}
                      step={1}
                      unitLabel="%"
                      ariaLabel="عتبة التقدم البحثي ماجستير"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ minResearchProgressForResearch: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minResearchProgressForResearch}%
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    نسبة الإنجاز البحثي للماجستير والدبلوم
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-phd-research" className="font-label text-label-md text-light-on-surface">
                    عتبة التقدم البحثي — دكتوراه (%)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-phd-research"
                      value={academicEngineConfig.minPhdResearchProgress}
                      min={20}
                      max={100}
                      step={1}
                      unitLabel="%"
                      ariaLabel="عتبة التقدم البحثي دكتوراه"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ minPhdResearchProgress: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minPhdResearchProgress}%
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    نسبة التقدم البحثي المعتمدة لترقية الدكتوراه
                  </span>
                </div>

                <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs">
                  <label htmlFor="eng-defense-progress" className="font-label text-label-md text-light-on-surface">
                    عتبة إنجاز الرسالة للمناقشة (%)
                  </label>
                  {canEditEngine ? (
                    <NumericThresholdInput
                      id="eng-defense-progress"
                      value={academicEngineConfig.minThesisProgressForDefense}
                      min={50}
                      max={100}
                      step={1}
                      unitLabel="%"
                      ariaLabel="عتبة إنجاز الرسالة للمناقشة"
                      onCommit={(nextVal) =>
                        updateAcademicEngineConfig({ minThesisProgressForDefense: nextVal })
                      }
                    />
                  ) : (
                    <span className="font-mono text-title-md text-light-primary tabular-nums">
                      {academicEngineConfig.minThesisProgressForDefense}%
                    </span>
                  )}
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    نسبة الإنجاز المطلوبة لتأهيل لجنة المناقشة
                  </span>
                </div>
              </div>
            </section>

            {/* Predefined Automated Trigger Rules Configuration */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    قواعد وضوابط المحفزات التلقائية (حسب الأولوية واللائحة 501)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {canEditEngine
                      ? 'بصفتك مدير النظم أو القيادة العليا يمكنك تفعيل/تعطيل القواعد وتعديل عتبات النجاح والمعدل والساعات والتقدم البحثي وفق اللائحة 501.'
                      : 'عرض رقابي — تعديل عتبات النجاح وقواعد الترقية الأكاديمية محصور بمدير النظام والقيادة العليا.'}
                  </p>
                </div>
                {canEditEngine && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ kind: 'reset_engine_rules' })}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    استعادة القواعد القياسية (501)
                  </button>
                )}
              </header>

              <div className="w-full overflow-x-auto border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الأولوية والقاعدة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        شرط التحفيز التلقائي عند قفل الدرجات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المرحلة المستهدفة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        العتبة القياسية
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-center">
                        التفعيل
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {lifecycleTriggerRules.map((rule) => {
                      const targetStageMeta = stageMetaMap.get(rule.targetStage);
                      return (
                        <tr key={rule.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-title text-title-md text-light-on-surface block">
                              {rule.priority}. {rule.name}
                            </span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant">
                              {rule.id} · {rule.regulationRef}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                            {rule.conditionSummary}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            {targetStageMeta && (
                              <Badge variant={targetStageMeta.badgeVariant}>
                                {targetStageMeta.shortLabel}
                              </Badge>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            {rule.id === 'RULE_IC_FAIL_HOLD' ? (
                              <div className="flex flex-wrap items-center gap-gutter-sm">
                                <div className="flex items-center gap-1">
                                  <span className="font-body text-body-sm text-light-on-surface-variant">
                                    النجاح:
                                  </span>
                                  {canEditEngine ? (
                                    <NumericThresholdInput
                                      compact
                                      value={rule.minPassScore}
                                      min={50}
                                      max={95}
                                      step={1}
                                      unitLabel="%"
                                      ariaLabel={`حد النجاح للقاعدة ${rule.name}`}
                                      onCommit={(val) =>
                                        updateLifecycleRuleThreshold(rule.id, { minPassScore: val })
                                      }
                                    />
                                  ) : (
                                    <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                      {rule.minPassScore}%
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="font-body text-body-sm text-light-on-surface-variant">
                                    المعدل:
                                  </span>
                                  {canEditEngine ? (
                                    <NumericThresholdInput
                                      compact
                                      value={rule.minGpa}
                                      min={1.5}
                                      max={4}
                                      step={0.05}
                                      decimals={2}
                                      ariaLabel="الحد الأدنى للمعدل"
                                      onCommit={(val) =>
                                        updateLifecycleRuleThreshold(rule.id, { minGpa: val })
                                      }
                                    />
                                  ) : (
                                    <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                      {rule.minGpa.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : rule.id === 'RULE_EXAMS_SEALED_PASS' ? (
                              <div className="flex items-center gap-gutter-xs">
                                <span className="font-body text-body-sm text-light-on-surface-variant">
                                  حد النجاح:
                                </span>
                                {canEditEngine ? (
                                  <NumericThresholdInput
                                    compact
                                    value={rule.minPassScore}
                                    min={50}
                                    max={95}
                                    step={1}
                                    unitLabel="%"
                                    ariaLabel={`حد النجاح للقاعدة ${rule.name}`}
                                    onCommit={(val) =>
                                      updateLifecycleRuleThreshold(rule.id, { minPassScore: val })
                                    }
                                  />
                                ) : (
                                  <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                    {rule.minPassScore}%
                                  </span>
                                )}
                              </div>
                            ) : rule.id === 'RULE_DEFENSE_ELIGIBLE' ? (
                              <div className="flex items-center gap-gutter-xs">
                                <span className="font-body text-body-sm text-light-on-surface-variant">
                                  تقدم الرسالة:
                                </span>
                                {canEditEngine ? (
                                  <NumericThresholdInput
                                    compact
                                    value={rule.minThesisProgressForDefense}
                                    min={50}
                                    max={100}
                                    step={1}
                                    unitLabel="%"
                                    ariaLabel="نسبة التقدم البحثي للمناقشة"
                                    onCommit={(val) =>
                                      updateLifecycleRuleThreshold(rule.id, {
                                        minThesisProgressForDefense: val,
                                      })
                                    }
                                  />
                                ) : (
                                  <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                    {rule.minThesisProgressForDefense}%
                                  </span>
                                )}
                              </div>
                            ) : rule.id === 'RULE_RESEARCH_PROMOTE' ? (
                              <div className="flex flex-wrap items-center gap-gutter-sm">
                                <div className="flex items-center gap-1">
                                  <span className="font-body text-body-sm text-light-on-surface-variant">
                                    ساعات:
                                  </span>
                                  {canEditEngine ? (
                                    <NumericThresholdInput
                                      compact
                                      value={rule.minCreditsForResearch}
                                      min={3}
                                      max={48}
                                      step={1}
                                      unitLabel="س"
                                      ariaLabel="الساعات المطلوبة للانتقال البحثي"
                                      onCommit={(val) =>
                                        updateLifecycleRuleThreshold(rule.id, {
                                          minCreditsForResearch: val,
                                        })
                                      }
                                    />
                                  ) : (
                                    <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                      {rule.minCreditsForResearch} س
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="font-body text-body-sm text-light-on-surface-variant">
                                    بحث %:
                                  </span>
                                  {canEditEngine ? (
                                    <NumericThresholdInput
                                      compact
                                      value={rule.minResearchProgressForResearch}
                                      min={20}
                                      max={100}
                                      step={1}
                                      unitLabel="%"
                                      ariaLabel="نسبة التقدم البحثي للانتقال"
                                      onCommit={(val) =>
                                        updateLifecycleRuleThreshold(rule.id, {
                                          minResearchProgressForResearch: val,
                                        })
                                      }
                                    />
                                  ) : (
                                    <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                      {rule.minResearchProgressForResearch}%
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
                                براءة ذمة 4/4 + إيداع + {academicEngineConfig.minPassScore}%
                              </span>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-center">
                            {canEditEngine ? (
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                aria-label={`تفعيل قاعدة ${rule.name}`}
                                onChange={() => toggleLifecycleTriggerRule(rule.id)}
                              />
                            ) : (
                              <Badge variant={rule.enabled ? 'success' : 'secondary'}>
                                {rule.enabled ? 'مفعّلة' : 'معطلة'}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Additional Custom Conditions Section */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    الشروط والقواعد الإضافية للمحرك الأكاديمي ({customAcademicRules.length})
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    شروط مرنة يضيفها مدير النظام أو القيادة العليا لتقييم المعدل أو الإنذارات أو الساعات أو الدرجات وتطبيقها آلياً حسب الأولوية.
                  </p>
                </div>
                {canEditEngine && (
                  <button
                    type="button"
                    onClick={openCreateCustomRuleModal}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>إضافة شرط إضافي للمحرك</span>
                  </button>
                )}
              </header>

              {customAcademicRules.length === 0 ? (
                <div className="p-gutter-lg rounded border border-dashed border-light-outline-variant bg-light-surface-container-low text-center flex flex-col items-center gap-gutter-xs">
                  <p className="font-body text-body-md text-light-on-surface">
                    لا توجد شروط إضافية مضافة حالياً — يعمل المحرك بالقواعد القياسية الـ 5 وحدّ الإنذارات المعتمد.
                  </p>
                  {canEditEngine && (
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      استخدم زر «إضافة شرط إضافي للمحرك» لإدراج شروط خاصة بالمعدل، الإنذارات، الدرجات، أو برامج محددة.
                    </span>
                  )}
                </div>
              ) : (
                <div className="w-full overflow-x-auto border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الأولوية واسم الشرط
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الشرط والعتبة
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          المرحلة المستهدفة
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-center">
                          التفعيل
                        </th>
                        {canEditEngine && (
                          <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-center">
                            إدارة
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {customAcademicRules.map((cRule) => {
                        const stageMeta = stageMetaMap.get(cRule.targetStage);
                        return (
                          <tr key={cRule.id} className="hover:bg-light-surface-container-low">
                            <td className="px-gutter-md py-gutter-sm">
                              <span className="font-title text-title-md text-light-on-surface block">
                                أولوية {cRule.priority}. {cRule.name}
                              </span>
                              <span className="font-mono text-body-sm text-light-on-surface-variant block">
                                {cRule.id} · {cRule.regulationRef}
                              </span>
                              {cRule.description && (
                                <span className="font-body text-body-xs text-light-on-surface-variant block mt-0.5">
                                  {cRule.description}
                                </span>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              <span className="font-body text-body-sm text-light-on-surface block">
                                {formatCustomRuleCondition(cRule)}
                              </span>
                              {canEditEngine && (
                                <div className="flex items-center gap-1 mt-1">
                                  <span className="font-body text-body-xs text-light-on-surface-variant">
                                    العتبة:
                                  </span>
                                  <NumericThresholdInput
                                    compact
                                    value={cRule.threshold}
                                    min={0}
                                    max={100}
                                    step={cRule.metric === 'gpa' ? 0.05 : 1}
                                    decimals={cRule.metric === 'gpa' ? 2 : 0}
                                    ariaLabel={`عتبة الشرط ${cRule.name}`}
                                    onCommit={(val) =>
                                      updateCustomAcademicRule(cRule.id, { threshold: val })
                                    }
                                  />
                                </div>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              {stageMeta && (
                                <Badge variant={stageMeta.badgeVariant}>{stageMeta.shortLabel}</Badge>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm text-center">
                              {canEditEngine ? (
                                <input
                                  type="checkbox"
                                  checked={cRule.enabled}
                                  aria-label={`تفعيل الشرط ${cRule.name}`}
                                  onChange={() => toggleCustomAcademicRule(cRule.id)}
                                />
                              ) : (
                                <Badge variant={cRule.enabled ? 'success' : 'secondary'}>
                                  {cRule.enabled ? 'مفعّل' : 'معطل'}
                                </Badge>
                              )}
                            </td>
                            {canEditEngine && (
                              <td className="px-gutter-md py-gutter-sm text-center">
                                <div className="inline-flex items-center gap-gutter-xs">
                                  <button
                                    type="button"
                                    onClick={() => openEditCustomRuleModal(cRule)}
                                    className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container"
                                  >
                                    تعديل
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmAction({
                                        kind: 'delete_custom_rule',
                                        ruleId: cRule.id,
                                        ruleName: cRule.name,
                                      })
                                    }
                                    className="px-gutter-sm py-1 rounded border border-error/40 text-error font-label text-label-sm hover:bg-light-error-container/40"
                                  >
                                    حذف
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Automated Transition History Feed */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    سجل الانتقالات التلقائية لبطاقات حالات الطلبة
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    توثيق زمني لكل تحريك آلي نفذه المحرك عند قفل كشوف الدرجات أو استيفاء ضوابط 501.
                  </p>
                </div>
                <Badge variant="secondary">{displayedTransitions.length} سجل انتقال</Badge>
              </header>

              <div className="flex flex-col gap-gutter-sm">
                {displayedTransitions.map((ev) => {
                  const fromMeta = stageMetaMap.get(ev.fromStage);
                  const toMeta = stageMetaMap.get(ev.toStage);
                  return (
                    <article
                      key={ev.id}
                      className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-start justify-between gap-gutter-sm"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <span className="font-title text-title-md text-light-on-surface">
                            {ev.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-primary">
                            ({ev.studentId})
                          </span>
                          <Badge variant={ev.automated ? 'success' : 'secondary'}>
                            {ev.automated ? 'تحفيز تلقائي' : 'فحص يدوي'}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-gutter-xs font-label text-label-md text-light-on-surface">
                          <span>{fromMeta?.shortLabel || ev.fromStage}</span>
                          <span aria-hidden="true" className="text-light-primary">
                            ←
                          </span>
                          <span className="text-light-primary">
                            {toMeta?.shortLabel || ev.toStage}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {ev.ruleName}: {ev.triggerReason}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {ev.timestamp}
                        </span>
                        <div className="flex flex-wrap gap-1 justify-end">
                          {ev.triggeringCourses.map((courseBadge) => (
                            <Badge key={courseBadge} variant="secondary">
                              {courseBadge}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Tab 1: 6-Episode A-to-Z Lifecycle */}
        {activeTab === 'timeline' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Interactive Baton-Pass Chain (A to Z) */}
            <section
              aria-label={`تسلسل تسليم الراية بين اللاعبين (${SYSTEM_PLAYERS.length} أدوار) من الألف إلى الياء`}
              className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  تسلسل تسليم الأدوار من الألف إلى الياء ({SYSTEM_PLAYERS.length} لاعبين)
                </h3>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  اضغط على أي لاعب لاستعراض بطاقة تكليفه وحدود صلاحيته الكاملة
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-gutter-xs">
                {[
                  PortalRole.Admin,
                  PortalRole.Registrar,
                  PortalRole.Student,
                  PortalRole.Finance,
                  PortalRole.Professor,
                  PortalRole.Department,
                  PortalRole.Coordinator,
                  PortalRole.StudyExams,
                  PortalRole.School,
                  PortalRole.Supervisor,
                  PortalRole.Leadership,
                ].map((roleKey, idx) => {
                  const player = SYSTEM_PLAYERS.find((p) => p.role === roleKey);
                  if (!player) return null;
                  const isSelf = player.role === currentRole;
                  return (
                    <button
                      key={player.role}
                      type="button"
                      onClick={() => {
                        setCastRoleFilter(player.role);
                        setActiveTab('cast');
                      }}
                      className={`text-right p-gutter-sm rounded border transition-colors duration-state-change flex flex-col gap-0.5 ${
                        isSelf
                          ? 'bg-light-primary/10 border-light-primary text-light-on-surface'
                          : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                      }`}
                    >
                      <span className="font-mono text-body-sm text-light-primary tabular-nums">
                        {idx + 1}. {player.actorCode}
                      </span>
                      <span className="font-label text-label-md truncate">{player.stageTitle}</span>
                      <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {player.actorName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs p-1 rounded bg-light-surface-container-low border border-light-outline-variant">
                {[
                  { id: 'all' as const, label: 'جميع الحلقات (6)' },
                  { id: 'completed' as const, label: 'المكتملة فقط' },
                  { id: 'active' as const, label: 'الجارية والمعلقة' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEpisodeFilter(opt.id)}
                    className={`px-gutter-md py-gutter-xs rounded font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      episodeFilter === opt.id
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                يعرض هذا الخط الترتيب الإلزامي من التهيئة وحتى الختم الرقمي في اللائحة 501
              </span>
            </div>

            <div className="flex flex-col gap-gutter-md">
              {filteredEpisodes.map((ep) => {
                const tel = episodeTelemetryMap[ep.episodeNumber];
                const leadSpec = SYSTEM_PLAYERS.find((p) => p.role === ep.leadRole);
                const supportingNames = ep.supportingRoles
                  .map((r) => SYSTEM_PLAYERS.find((p) => p.role === r)?.actorCode || r)
                  .join(' · ');
                const accessibleOwnScreen = ep.ownScreens.find((s) =>
                  currentPlayerSpec?.permittedScreens.includes(s),
                );

                return (
                  <article
                    key={ep.episodeNumber}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <h3 className="font-headline text-title-lg text-light-on-surface">
                          {ep.title}
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {ep.dramaticSubtitle}
                        </p>
                        <div className="flex flex-wrap items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          <span>الدور القيادي: {leadSpec?.stageTitle} ({leadSpec?.actorCode})</span>
                          <span aria-hidden="true">·</span>
                          <span>المساندون: {supportingNames}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ep.regulationScope}</span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-gutter-xs">
                        <Badge
                          variant={
                            tel.state === 'completed'
                              ? 'success'
                              : tel.state === 'active'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {tel.stateLabel}
                        </Badge>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {tel.progressText}
                        </span>
                      </div>
                    </header>

                    <div className="pt-gutter-sm border-t border-light-outline-variant grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                      {tel.checkpoints.map((cp) => (
                        <div key={cp.label} className="flex items-center gap-gutter-xs">
                          <span
                            className={`material-symbols-outlined text-[18px] ${
                              cp.met ? 'text-success' : 'text-light-on-surface-variant'
                            }`}
                            aria-hidden="true"
                          >
                            {cp.met ? 'check_circle' : 'radio_button_unchecked'}
                          </span>
                          <span
                            className={`font-body text-body-sm ${
                              cp.met ? 'text-light-on-surface' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {cp.label}
                          </span>
                        </div>
                      ))}
                    </div>

                    <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        شرط الحوكمة: {ep.gateRule}
                      </span>
                      {accessibleOwnScreen ? (
                        <button
                          type="button"
                          onClick={() => navigate(accessibleOwnScreen)}
                          className="print:hidden px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                        >
                          فتح الشاشة المخوّلة لدورك
                        </button>
                      ) : (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          تنفيذ مباشر عبر بوابة {leadSpec?.actorCode}
                        </span>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 2: 11 System Players Roster */}
        {activeTab === 'cast' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={castSearch}
                  onChange={(e) => setCastSearch(e.target.value)}
                  placeholder="ابحث بالدور أو الرمز أو الصلاحية..."
                  aria-label="بحث في طاقم اللاعبين"
                  className="w-72 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
                />
                <SearchableSelect
                  aria-label="تصفية حسب الدور"
                  value={castRoleFilter}
                  onChange={(e) => setCastRoleFilter(e.target.value as 'all' | PortalRole)}
                  searchPlaceholder="ابحث باسم الدور أو رمزه..."
                  className="min-w-[240px]"
                >
                  <option value="all">جميع اللاعبين ({SYSTEM_PLAYERS.length} أدوار)</option>
                  {SYSTEM_PLAYERS.map((p) => (
                    <option key={p.role} value={p.role} data-keywords={p.actorName}>
                      {p.stageTitle} ({p.actorCode})
                    </option>
                  ))}
                </SearchableSelect>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md items-stretch">
              {filteredPlayers.map((player) => {
                const enabledGatesCount = Object.values(rbacMatrix[player.role] || {}).filter(
                  Boolean,
                ).length;
                const isSelf = player.role === currentRole;

                return (
                  <article
                    key={player.role}
                    className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div>
                          <h3 className="font-headline text-title-lg text-light-on-surface">
                            {player.stageTitle}
                          </h3>
                          <div className="flex flex-wrap items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            <span>{player.actorName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-light-primary">{player.actorCode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{player.permittedScreens.length} واجهات</span>
                          </div>
                        </div>
                        <Badge variant={isSelf ? 'success' : 'secondary'}>
                          {isSelf ? 'جلستك الحالية' : `${enabledGatesCount} بوابة مفعلة`}
                        </Badge>
                      </header>

                      <p className="font-body text-body-sm text-light-on-surface">
                        {player.mandate}
                      </p>

                      <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          المهام التنفيذية المعتمدة:
                        </span>
                        <ul className="flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant list-disc pr-5">
                          {player.primaryActions.map((act) => (
                            <li key={act}>{act}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-error">
                          القيود والضوابط الصارمة:
                        </span>
                        <ul className="flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant list-disc pr-5">
                          {player.strictRestrictions.map((res) => (
                            <li key={res}>{res}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <footer className="pt-gutter-sm border-t border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
                      <span>يستلم من: {player.handoffFrom}</span>
                      <span className="mx-2" aria-hidden="true">
                        ←
                      </span>
                      <span>يسلّم إلى: {player.handoffTo}</span>
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Live RBAC Matrix */}
        {activeTab === 'matrix' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {isAdminSession
                    ? 'يمكنك بصفتك مدير النظم تعديل صلاحيات البوابات أدناه مع توثيق فوري في سجل التدقيق.'
                    : 'عرض رقابي للقيادة العليا — تعديل المصفوفة محصور بصلاحية إدارة النظم (SYS-ADM-01).'}
                </p>
              </div>
              {isAdminSession && (
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ kind: 'reset_rbac' })}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    استعادة القيم القياسية (501)
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(ScreenId.UsersPermissionsAudit)}
                    className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap"
                  >
                    فتح سجل التدقيق الكامل
                  </button>
                </div>
              )}
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحاجز / البوابة الوظيفية
                    </th>
                    {SYSTEM_PLAYERS.map((player) => (
                      <th
                        key={player.role}
                        scope="col"
                        className="px-gutter-sm py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-center whitespace-nowrap"
                      >
                        <span className="font-mono block text-light-primary">{player.actorCode}</span>
                        <span className="font-body text-body-sm text-light-on-surface">
                          {player.stageTitle.split(' ')[0]}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {RBAC_GATES.map((gate) => (
                    <tr key={gate.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface block">
                          {gate.label}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          الحلقة {gate.actNumber} · {gate.regulationRef}
                        </span>
                      </td>
                      {SYSTEM_PLAYERS.map((player) => {
                        const isLockedAdmin = player.role === PortalRole.Admin;
                        const isAdminOnlyGate = gate.id === 'rbac_audit_admin';
                        const enabled = Boolean(rbacMatrix[player.role]?.[gate.id]);
                        const sodConflict = !enabled
                          ? checkRbacGateConflict(rbacMatrix, player.role, gate.id, true)
                          : { conflict: false };
                        return (
                          <td key={player.role} className="px-gutter-sm py-gutter-sm text-center">
                            {isAdminSession ? (
                              <input
                                type="checkbox"
                                aria-label={`${gate.label} - ${player.actorCode}`}
                                checked={enabled}
                                disabled={isLockedAdmin || isAdminOnlyGate || sodConflict.conflict}
                                title={
                                  isLockedAdmin
                                    ? 'مدير النظم مقيد بحوكمة النظام والرقابة وفق مبدأ الفصل بين المهام (SoD)'
                                    : isAdminOnlyGate
                                      ? 'بوابة الحوكمة والتدقيق محصورة بإدارة النظم'
                                      : sodConflict.conflict
                                        ? sodConflict.reason
                                        : undefined
                                }
                                onChange={() => toggleRbacGate(player.role, gate.id)}
                              />
                            ) : (
                              <span
                                className={`material-symbols-outlined text-[18px] ${
                                  enabled ? 'text-success' : 'text-light-on-surface-variant/40'
                                }`}
                                aria-label={enabled ? 'مخوّل' : 'محظور'}
                              >
                                {enabled ? 'check_circle' : 'block'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab: Detailed Admin Activity Log */}
        {activeTab === 'activity_log' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Summary Strip */}
            <section
              aria-label="ملخص سجل نشاط تعديلات الإعدادات الأكاديمية"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-light-outline-variant"
            >
              <div className="p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  إجمالي التعديلات الموثقة
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {academicActivityLogs.length}
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  سجل غير قابل للتعديل أو الحذف
                </span>
              </div>
              <div className="p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  عتبات الإنذارات والنجاح
                </span>
                <span className="font-mono text-headline-md text-warning tabular-nums">
                  {activityCategoryCounts.warningsThresholds}
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  حدود الإنذار وعتبة المعدل والنجاح
                </span>
              </div>
              <div className="p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  معاملات المحرك والقواعد
                </span>
                <span className="font-mono text-headline-md text-light-on-surface tabular-nums">
                  {activityCategoryCounts.engineAndRules}
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  ضوابط الترحيل والشروط الإضافية
                </span>
              </div>
              <div className="p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  الدرجات وكشوف الامتحانات
                </span>
                <span className="font-mono text-headline-md text-success tabular-nums">
                  {activityCategoryCounts.gradesExams}
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  تعديلات الدرجات واعتماد وقفل المحاضر
                </span>
              </div>
            </section>

            {/* Filter & Export Controls */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    سجل النشاط التفصيلي لإدارة النظم والتعديلات الأكاديمية
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تتبع دقيق لكافة تعديلات عتبات الإنذار، معاملات المحرك الأكاديمي، الشروط الإضافية، رصد وقفل الدرجات، وبوابات RBAC مع توثيق القيمة السابقة والجديدة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportActivityLogCsv}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    download
                  </span>
                  <span>تصدير سجل النشاط (CSV)</span>
                </button>
              </div>

              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <input
                    type="search"
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                    placeholder="ابحث بالإعداد، القيمة، المنفّذ، الطالب، أو المقرر..."
                    aria-label="بحث في سجل النشاط الأكاديمي"
                    className="w-72 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
                  />
                  <SearchableSelect
                    aria-label="تصفية حسب تصنيف التعديل"
                    value={activityCategoryFilter}
                    onChange={(e) =>
                      setActivityCategoryFilter(e.target.value as 'all' | AcademicActivityCategory)
                    }
                    searchPlaceholder="اختر التصنيف..."
                    className="min-w-[210px]"
                  >
                    <option value="all">جميع التصنيفات ({academicActivityLogs.length})</option>
                    {(Object.keys(ACADEMIC_ACTIVITY_CATEGORY_LABELS) as AcademicActivityCategory[]).map(
                      (catKey) => (
                        <option key={catKey} value={catKey}>
                          {ACADEMIC_ACTIVITY_CATEGORY_LABELS[catKey]}
                        </option>
                      ),
                    )}
                  </SearchableSelect>
                  <SearchableSelect
                    aria-label="تصفية حسب الدور المنفّذ"
                    value={activityRoleFilter}
                    onChange={(e) => setActivityRoleFilter(e.target.value as 'all' | PortalRole)}
                    searchPlaceholder="اختر الدور الوظيفي..."
                    className="min-w-[190px]"
                  >
                    <option value="all">جميع الأدوار</option>
                    {(Object.keys(PORTAL_ROLE_LABELS) as PortalRole[]).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {PORTAL_ROLE_LABELS[roleKey]}
                      </option>
                    ))}
                  </SearchableSelect>
                  {(activitySearch.trim() !== '' ||
                    activityCategoryFilter !== 'all' ||
                    activityRoleFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivitySearch('');
                        setActivityCategoryFilter('all');
                        setActivityRoleFilter('all');
                      }}
                      className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        filter_alt_off
                      </span>
                      <span>مسح الفلاتر</span>
                    </button>
                  )}
                </div>

                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  عرض {filteredActivityLogs.length} من أصل {academicActivityLogs.length}
                </span>
              </div>
            </section>

            {/* Activity Log Table */}
            {filteredActivityLogs.length === 0 ? (
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[36px] text-light-on-surface-variant"
                  aria-hidden="true"
                >
                  manage_search
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  لا توجد سجلات نشاط مطابقة لمعايير التصفية المحددة حالياً.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActivitySearch('');
                    setActivityCategoryFilter('all');
                    setActivityRoleFilter('all');
                  }}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                >
                  إعادة ضبط الفلاتر
                </button>
              </section>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                      >
                        التوقيت والمعرّف
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                      >
                        التصنيف والإعداد المعدّل
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                      >
                        التغيير (السابق ← الجديد)
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                      >
                        المنفّذ والمصدر
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-center whitespace-nowrap"
                      >
                        المعاينة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredActivityLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm align-top whitespace-nowrap">
                          <span className="font-mono text-body-sm text-light-on-surface block tabular-nums">
                            {entry.timestamp}
                          </span>
                          <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                            {entry.id}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm align-top">
                          <div className="flex flex-col gap-1 items-start">
                            <Badge variant={getActivityCategoryBadgeVariant(entry.category)}>
                              {ACADEMIC_ACTIVITY_CATEGORY_LABELS[entry.category]}
                            </Badge>
                            <span className="font-title text-title-sm text-light-on-surface">
                              {entry.settingLabel}
                            </span>
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              {entry.targetLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm align-top">
                          <div className="flex flex-wrap items-center gap-gutter-xs font-mono text-body-sm tabular-nums">
                            <span className="text-light-on-surface-variant">
                              {entry.previousValue}
                            </span>
                            <span aria-hidden="true" className="text-light-primary">
                              ←
                            </span>
                            <span className="text-light-primary font-medium">
                              {entry.newValue}
                            </span>
                          </div>
                          <p className="font-body text-body-xs text-light-on-surface-variant mt-1">
                            {entry.summary}
                          </p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm align-top">
                          <span className="font-body text-body-sm text-light-on-surface block">
                            {entry.actorName}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant block">
                            {PORTAL_ROLE_LABELS[entry.actorRole] || entry.actorRole} ·{' '}
                            {entry.sourceScreen}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm align-top text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedActivityEntry(entry)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap"
                          >
                            التفاصيل
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal: Inspect Detailed Activity Log Entry */}
      <Modal
        open={Boolean(selectedActivityEntry)}
        onClose={() => setSelectedActivityEntry(null)}
        title={
          selectedActivityEntry
            ? `تفاصيل حركة التعديل (${selectedActivityEntry.id})`
            : 'تفاصيل حركة التعديل'
        }
      >
        {selectedActivityEntry && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <Badge variant={getActivityCategoryBadgeVariant(selectedActivityEntry.category)}>
                {ACADEMIC_ACTIVITY_CATEGORY_LABELS[selectedActivityEntry.category]}
              </Badge>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {selectedActivityEntry.timestamp}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  الإعداد / المعامل المعدّل
                </span>
                <span className="font-title text-title-sm text-light-on-surface block mt-0.5">
                  {selectedActivityEntry.settingLabel}
                </span>
                <span className="font-mono text-body-xs text-light-on-surface-variant block mt-0.5">
                  {selectedActivityEntry.settingKey}
                </span>
              </div>
              <div className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  النطاق / السجل المستهدف
                </span>
                <span className="font-body text-body-sm text-light-on-surface block mt-0.5">
                  {selectedActivityEntry.targetLabel}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  القيمة السابقة
                </span>
                <span className="font-mono text-body-md text-light-on-surface-variant tabular-nums block mt-1">
                  {selectedActivityEntry.previousValue}
                </span>
              </div>
              <div className="p-gutter-sm rounded border border-light-primary/40 bg-light-primary/5">
                <span className="font-label text-label-sm text-light-primary block">
                  القيمة الجديدة المعتمدة
                </span>
                <span className="font-mono text-body-md text-light-primary tabular-nums block mt-1">
                  {selectedActivityEntry.newValue}
                </span>
              </div>
            </div>

            <div className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                الوصف التنفيذي للتعديل
              </span>
              <p className="font-body text-body-sm text-light-on-surface">
                {selectedActivityEntry.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant font-body text-body-xs text-light-on-surface-variant">
              <span>
                المنفّذ: {selectedActivityEntry.actorName} (
                {PORTAL_ROLE_LABELS[selectedActivityEntry.actorRole] ||
                  selectedActivityEntry.actorRole}
                )
              </span>
              <span>المصدر: {selectedActivityEntry.sourceScreen}</span>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedActivityEntry(null)}
                className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Add or Edit Additional Custom Academic Condition */}
      <Modal
        open={customRuleModalOpen}
        onClose={() => setCustomRuleModalOpen(false)}
        title={
          editingCustomRuleId
            ? 'تعديل شرط إضافي في المحرك الأكاديمي'
            : 'إضافة شرط إضافي للمحرك الأكاديمي'
        }
      >
        <form onSubmit={handleSaveCustomRule} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="custom-rule-name" className="font-label text-label-md">
              اسم الشرط الإضافي
            </label>
            <input
              id="custom-rule-name"
              type="text"
              required
              minLength={2}
              maxLength={140}
              value={customRuleName}
              onChange={(e) => setCustomRuleName(e.target.value)}
              placeholder="مثال: تعليق ترقية عند تدني المعدل أو تسريع المتميزين"
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-metric" className="font-label text-label-md">
                المقياس الأكاديمي
              </label>
              <SearchableSelect
                id="custom-rule-metric"
                value={customRuleMetric}
                onChange={(e) => setCustomRuleMetric(e.target.value as CustomAcademicRuleMetric)}
                searchPlaceholder="اختر المقياس..."
                className="w-full"
              >
                {(Object.keys(CUSTOM_RULE_METRIC_LABELS) as CustomAcademicRuleMetric[]).map((m) => (
                  <option key={m} value={m}>
                    {CUSTOM_RULE_METRIC_LABELS[m]}
                  </option>
                ))}
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-op" className="font-label text-label-md">
                المعامل
              </label>
              <SearchableSelect
                id="custom-rule-op"
                value={customRuleOperator}
                onChange={(e) => setCustomRuleOperator(e.target.value as CustomAcademicRuleOperator)}
                searchPlaceholder="المقارنة..."
                className="w-full"
              >
                {(Object.keys(CUSTOM_RULE_OPERATOR_LABELS) as CustomAcademicRuleOperator[]).map(
                  (op) => (
                    <option key={op} value={op}>
                      {CUSTOM_RULE_OPERATOR_LABELS[op]}
                    </option>
                  ),
                )}
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-threshold" className="font-label text-label-md">
                قيمة العتبة
              </label>
              <input
                id="custom-rule-threshold"
                type="number"
                required
                min={0}
                max={100}
                step={customRuleMetric === 'gpa' ? 0.05 : 1}
                value={customRuleThreshold}
                onChange={(e) => setCustomRuleThreshold(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-scope" className="font-label text-label-md">
                نطاق البرنامج
              </label>
              <SearchableSelect
                id="custom-rule-scope"
                value={customRuleProgramScope}
                onChange={(e) =>
                  setCustomRuleProgramScope(e.target.value as CustomAcademicRule['programScope'])
                }
                searchPlaceholder="البرنامج..."
                className="w-full"
              >
                <option value="all">جميع البرامج</option>
                <option value="msc">الماجستير فقط</option>
                <option value="phd">الدكتوراه فقط</option>
                <option value="diploma">الدبلوم العالي فقط</option>
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-stage" className="font-label text-label-md">
                المرحلة المستهدفة عند التحقق
              </label>
              <SearchableSelect
                id="custom-rule-stage"
                value={customRuleTargetStage}
                onChange={(e) => setCustomRuleTargetStage(e.target.value as AcademicLifecycleStageId)}
                searchPlaceholder="اختر المرحلة..."
                className="w-full"
              >
                {LIFECYCLE_STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.order}. {st.shortLabel}
                  </option>
                ))}
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-priority" className="font-label text-label-md">
                أولوية التنفيذ (1–10)
              </label>
              <input
                id="custom-rule-priority"
                type="number"
                required
                min={1}
                max={10}
                value={customRulePriority}
                onChange={(e) => setCustomRulePriority(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-reg" className="font-label text-label-md">
                المرجع التنظيمي
              </label>
              <input
                id="custom-rule-reg"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={customRuleRegulationRef}
                onChange={(e) => setCustomRuleRegulationRef(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="custom-rule-desc" className="font-label text-label-md">
                وصف إضافي (اختياري)
              </label>
              <input
                id="custom-rule-desc"
                type="text"
                maxLength={240}
                value={customRuleDescription}
                onChange={(e) => setCustomRuleDescription(e.target.value)}
                placeholder="ملاحظات تطبيق الشرط"
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setCustomRuleModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              {editingCustomRuleId ? 'حفظ التعديلات' : 'إضافة وتفعيل الشرط'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirmation for Destructive / Reset Actions */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction?.kind === 'delete_custom_rule'
            ? 'تأكيد حذف الشرط الإضافي'
            : confirmAction?.kind === 'reset_engine_rules'
              ? 'استعادة القواعد القياسية للمحرك (501)'
              : 'استعادة مصفوفة الصلاحيات القياسية (501)'
        }
        subtitle="يتطلب هذا الإجراء تأكيداً قبل التنفيذ وتوثيقه في سجل النشاط"
      >
        {confirmAction && (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface">
              {confirmAction.kind === 'delete_custom_rule'
                ? `هل أنت متأكد من حذف الشرط الإضافي «${confirmAction.ruleName}» نهائياً وإعادة تقييم بطاقات الطلبة؟`
                : confirmAction.kind === 'reset_engine_rules'
                  ? 'سيتم إرجاع كافة عتبات المحرك الأكاديمي وحدّ الإنذارات والقواعد القياسية إلى قيم اللائحة 501 الافتراضية.'
                  : 'سيتم إرجاع كافة بوابات مصفوفة الصلاحيات (RBAC) عبر الأدوار إلى الضبط القياسي للائحة 501.'}
            </p>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.kind === 'delete_custom_rule') {
                    deleteCustomAcademicRule(confirmAction.ruleId);
                  } else if (confirmAction.kind === 'reset_engine_rules') {
                    resetLifecycleTriggerRules();
                  } else {
                    resetRbacMatrix();
                  }
                  setConfirmAction(null);
                }}
                className={`px-gutter-lg py-gutter-sm rounded font-label text-label-md ${
                  confirmAction.kind === 'delete_custom_rule'
                    ? 'bg-light-error text-light-on-error hover:opacity-90'
                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                }`}
              >
                {confirmAction.kind === 'delete_custom_rule' ? 'تأكيد الحذف' : 'تأكيد الاستعادة'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Export Encrypted JSON System Snapshot / Config Backup */}
      <Modal
        open={snapshotModalOpen}
        onClose={closeSnapshotModal}
        title="تصدير نسخة احتياطية مشفرة للتعافي من الكوارث"
        subtitle="تشفير محلي AES-256-GCM واشتقاق مفتاح PBKDF2-SHA256 في المتصفح دون إرسال عبارة المرور"
      >
        <form onSubmit={handleExportEncryptedSnapshot} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              نطاق النسخة الاحتياطية
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              <button
                type="button"
                aria-pressed={snapshotScope === 'config'}
                onClick={() => setSnapshotScope('config')}
                className={`text-right p-gutter-sm rounded border transition-colors duration-state-change flex flex-col gap-0.5 ${
                  snapshotScope === 'config'
                    ? 'border-light-primary bg-light-primary/5 text-light-on-surface'
                    : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="font-label text-label-md text-light-primary">
                  إعدادات الحوكمة فقط
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  معلمات المحرك 501، القواعد الإضافية، ومصفوفة الصلاحيات RBAC
                </span>
              </button>
              <button
                type="button"
                aria-pressed={snapshotScope === 'full'}
                onClick={() => setSnapshotScope('full')}
                className={`text-right p-gutter-sm rounded border transition-colors duration-state-change flex flex-col gap-0.5 ${
                  snapshotScope === 'full'
                    ? 'border-light-primary bg-light-primary/5 text-light-on-surface'
                    : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="font-label text-label-md text-light-primary">
                  لقطة نظام كاملة
                </span>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  الإعدادات + الحسابات، الفصول، كشوف الدرجات، البطاقات، وسجل النشاط
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-xs">
              <label htmlFor="snapshot-passphrase" className="font-label text-label-md text-light-on-surface">
                عبارة مرور التشفير (10 أحرف على الأقل)
              </label>
              <button
                type="button"
                onClick={() => setShowSnapshotPassphrase((prev) => !prev)}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                {showSnapshotPassphrase ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
            <input
              id="snapshot-passphrase"
              type={showSnapshotPassphrase ? 'text' : 'password'}
              required
              minLength={10}
              autoComplete="new-password"
              value={snapshotPassphrase}
              onChange={(e) => {
                setSnapshotPassphrase(e.target.value);
                if (snapshotError) setSnapshotError(null);
              }}
              placeholder="أدخل عبارة مرور قوية لحفظ الملف المشفر..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="snapshot-passphrase-confirm" className="font-label text-label-md text-light-on-surface">
              تأكيد عبارة المرور
            </label>
            <input
              id="snapshot-passphrase-confirm"
              type={showSnapshotPassphrase ? 'text' : 'password'}
              required
              minLength={10}
              autoComplete="new-password"
              value={snapshotPassphraseConfirm}
              onChange={(e) => {
                setSnapshotPassphraseConfirm(e.target.value);
                if (snapshotError) setSnapshotError(null);
              }}
              placeholder="أعد إدخال عبارة المرور للتأكيد..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md"
            />
          </div>

          {snapshotError && (
            <div
              role="alert"
              className="p-gutter-sm rounded border border-error/40 bg-light-error-container text-light-on-error-container font-body text-body-sm"
            >
              {snapshotError}
            </div>
          )}

          <p className="font-body text-body-xs text-light-on-surface-variant">
            تنبيه أمني: لا يتم حفظ عبارة المرور داخل الملف أو الخادم. احتفظ بها في مدير كلمات مرور مؤسسي آمن للتمكن من فك التشفير عند الاستعادة.
          </p>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={closeSnapshotModal}
              disabled={snapshotExporting}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={snapshotExporting}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                encrypted
              </span>
              <span>
                {snapshotExporting ? 'جاري التشفير والتنزيل...' : 'تشفير وتنزيل النسخة (.json)'}
              </span>
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
