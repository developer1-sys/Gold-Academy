import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { GpaIntegrityNotice } from '../components/GpaIntegrityNotice';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import {
  ApiOperationResult,
  buildDefaultStudentNotification,
  classifyAcademicAction,
  createStudyExamsActionsApi,
  getSubTypeLabel,
  STATUS_LABEL_MAP,
  WithdrawalAndIcCategory,
} from '../services/studyExamsActionsApi';
import { AcademicActionState, PortalRole } from '../types/portal';

const SCHEDULE_ROWS = [
  {
    code: 'SE-602',
    name: 'هندسة المتطلبات المتقدمة',
    school: 'العلوم التطبيقية والهندسية',
    room: 'قاعة 204',
    examDate: '2027/01/18 — 10:00',
    enrolled: 24,
  },
  {
    code: 'MGT-610',
    name: 'القيادة والسلوك التنظيمي',
    school: 'العلوم الإدارية والمالية',
    room: 'مدرج أ',
    examDate: '2027/01/20 — 10:00',
    enrolled: 38,
  },
  {
    code: 'LAW-605',
    name: 'القانون الإداري المقارن',
    school: 'العلوم القانونية',
    room: 'قاعة 108',
    examDate: '2027/01/22 — 12:30',
    enrolled: 19,
  },
];

type ManagedStatus = 'pending' | 'under_review' | 'approved' | 'rejected';

const STATUS_BADGE_VARIANT: Record<
  AcademicActionState['status'],
  'success' | 'warning' | 'error' | 'secondary'
> = {
  approved: 'success',
  submitted: 'success',
  pending: 'warning',
  under_review: 'secondary',
  rejected: 'error',
};

export function StudyExamsOffice() {
  const {
    deptGradeSheets,
    approveExamsOfficeGradeSheet,
    batchSealReadyGradeSheets,
    vpDecisions,
    approveVpDecision,
    academicActions,
    updateAcademicActionStatus,
    sendStudentActionNotification,
    academicEngineConfig,
    showToast,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<
    'withdrawals_ic' | 'schedules' | 'grades' | 'appeals'
  >('withdrawals_ic');

  // Schedules filters
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('all');

  // Withdrawals & Incomplete (IC) filters
  const [actionSearch, setActionSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<WithdrawalAndIcCategory>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'under_review' | 'approved' | 'rejected'
  >('all');
  const [showApiConsole, setShowApiConsole] = useState(false);
  const [lastApiResponse, setLastApiResponse] = useState<ApiOperationResult<unknown> | null>(null);

  // Status update modal state
  const [statusModalAction, setStatusModalAction] = useState<AcademicActionState | null>(null);
  const [nextStatus, setNextStatus] = useState<ManagedStatus>('approved');
  const [nextStatusLabel, setNextStatusLabel] = useState(STATUS_LABEL_MAP.approved);
  const [decisionNote, setDecisionNote] = useState('');
  const [notifyOnStatusChange, setNotifyOnStatusChange] = useState(true);
  const [statusNotificationMsg, setStatusNotificationMsg] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  // Direct student notification modal state
  const [notifyModalAction, setNotifyModalAction] = useState<AcademicActionState | null>(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyMessage, setNotifyMessage] = useState('');
  const [notifyError, setNotifyError] = useState<string | null>(null);

  const studyExamsApi = useMemo(
    () =>
      createStudyExamsActionsApi({
        getActions: () => academicActions,
        updateStatus: updateAcademicActionStatus,
        sendNotification: sendStudentActionNotification,
      }),
    [academicActions, updateAcademicActionStatus, sendStudentActionNotification],
  );

  const metricsResult = studyExamsApi.getMetrics();
  const metrics = metricsResult.data!;
  const filteredActionsResult = studyExamsApi.listRequests({
    category: categoryFilter,
    status: statusFilter,
    searchQuery: actionSearch,
  });
  const managedRequests = filteredActionsResult.data || [];

  const icExamActions = academicActions.filter((a) => a.category === 'ic_exam');
  const readyToSealSheets = deptGradeSheets.filter(
    (sheet) => sheet.submittedByProfessor && sheet.approved && !sheet.examsOfficeApproved,
  );
  const sealedSheetsCount = deptGradeSheets.filter((sheet) => sheet.examsOfficeApproved).length;
  const waitingUpstreamCount = deptGradeSheets.filter(
    (sheet) => !sheet.submittedByProfessor || !sheet.approved,
  ).length;
  const pendingAppealsCount =
    (vpDecisions['appeal_salem'] ? 0 : 1) +
    1 +
    icExamActions.filter((a) => a.status === 'pending' || a.status === 'under_review').length;

  const examConflictMap = useMemo(() => {
    const conflicts = new Map<string, string>();
    for (let i = 0; i < SCHEDULE_ROWS.length; i += 1) {
      for (let j = i + 1; j < SCHEDULE_ROWS.length; j += 1) {
        const a = SCHEDULE_ROWS[i];
        const b = SCHEDULE_ROWS[j];
        if (a.examDate === b.examDate && (a.room === b.room || a.school === b.school)) {
          const reason =
            a.room === b.room
              ? `تعارض قاعة وموعد (${a.room} · ${a.examDate}) مع ${b.code}`
              : `تعارض موعد لنفس المدرسة (${a.examDate}) مع ${b.code}`;
          conflicts.set(a.code, reason);
          conflicts.set(b.code, reason.replace(b.code, a.code));
        }
      }
    }
    return conflicts;
  }, []);

  const filteredSchedules = SCHEDULE_ROWS.filter((s) => {
    const matchesSearch =
      searchQuery.trim() === '' ||
      s.code.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      s.name.includes(searchQuery.trim());
    const matchesSchool = schoolFilter === 'all' || s.school === schoolFilter;
    return matchesSearch && matchesSchool;
  });

  const openStatusModal = (action: AcademicActionState, presetStatus?: ManagedStatus) => {
    const initialStatus: ManagedStatus =
      presetStatus ||
      (action.status === 'pending'
        ? 'under_review'
        : action.status === 'under_review'
          ? 'approved'
          : action.status === 'rejected'
            ? 'rejected'
            : 'approved');
    const initialLabel = STATUS_LABEL_MAP[initialStatus];
    const initialNote = action.decisionNote || '';
    const preview = buildDefaultStudentNotification(action, initialStatus, initialLabel, initialNote);
    setStatusModalAction(action);
    setNextStatus(initialStatus);
    setNextStatusLabel(initialLabel);
    setDecisionNote(initialNote);
    setNotifyOnStatusChange(true);
    setStatusNotificationMsg(preview.message);
    setStatusError(null);
  };

  const handleStatusChangeInModal = (val: ManagedStatus) => {
    setNextStatus(val);
    const label = STATUS_LABEL_MAP[val];
    setNextStatusLabel(label);
    if (statusModalAction) {
      const preview = buildDefaultStudentNotification(statusModalAction, val, label, decisionNote);
      setStatusNotificationMsg(preview.message);
    }
    setStatusError(null);
  };

  const handleDecisionNoteChange = (note: string) => {
    setDecisionNote(note);
    if (statusModalAction) {
      const preview = buildDefaultStudentNotification(
        statusModalAction,
        nextStatus,
        nextStatusLabel,
        note,
      );
      setStatusNotificationMsg(preview.message);
    }
  };

  const handleSubmitStatusUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalAction) return;

    const result = studyExamsApi.updateRequestStatus({
      actionId: statusModalAction.id,
      status: nextStatus,
      statusLabel: nextStatusLabel,
      decisionNote,
      reviewedBy: 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
      notifyStudent: notifyOnStatusChange,
      notificationMessage: statusNotificationMsg,
    });
    setLastApiResponse(result);

    if (!result.ok) {
      setStatusError(result.error || 'تعذر تحديث حالة الطلب.');
      return;
    }

    setStatusModalAction(null);
    setStatusError(null);
  };

  const openNotifyModal = (action: AcademicActionState) => {
    const preview = buildDefaultStudentNotification(
      action,
      action.status,
      action.statusLabel,
      action.decisionNote,
    );
    setNotifyModalAction(action);
    setNotifyTitle(preview.title);
    setNotifyMessage(preview.message);
    setNotifyError(null);
  };

  const handleSubmitNotification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyModalAction) return;

    const result = studyExamsApi.sendStudentNotification({
      actionId: notifyModalAction.id,
      title: notifyTitle,
      message: notifyMessage,
      actorLabel: 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
    });
    setLastApiResponse(result);

    if (!result.ok) {
      setNotifyError(result.error || 'تعذر إرسال الإشعار.');
      return;
    }

    setNotifyModalAction(null);
    setNotifyError(null);
  };

  const applyNotificationTemplate = (templateKey: 'docs' | 'ic_date' | 'clearance') => {
    if (!notifyModalAction) return;
    const studentName = notifyModalAction.studentName || 'الطالب';
    if (templateKey === 'docs') {
      setNotifyTitle(`استكمال مستندات الطلب (${notifyModalAction.id})`);
      setNotifyMessage(
        `عزيزي ${studentName}، يرجى إرفاق موافقة المشرف العلمي المحدّثة أو التقرير الداعم للطلب رقم ${notifyModalAction.id} خلال 48 ساعة لإتمام المراجعة.`,
      );
    } else if (templateKey === 'ic_date') {
      setNotifyTitle(`موعد الامتحان التكميلي / غير المكمل (${notifyModalAction.courseCode || notifyModalAction.id})`);
      setNotifyMessage(
        `عزيزي ${studentName}، تقرر انعقاد امتحان غير المكمل (IC) لمقرر ${notifyModalAction.courseCode || 'المقرر المعني'} يوم الأحد الموافق 2027/01/24 الساعة 10:00 صباحاً بالقاعة 204.`,
      );
    } else {
      setNotifyTitle(`توجيه مراجعة مكتب الدراسة والامتحانات (${notifyModalAction.id})`);
      setNotifyMessage(
        `عزيزي ${studentName}، تم تحديث سجل طلبك رقم ${notifyModalAction.id} (${notifyModalAction.title})، ويمكنك طباعة الإشعار الرسمي من بوابة الإجراءات الأكاديمية.`,
      );
    }
  };

  return (
    <PortalLayout
      role={PortalRole.StudyExams}
      title="مكتب الدراسة والامتحانات المركزي"
      subtitle="إدارة طلبات الانسحاب الجزئي والكلي وامتحانات غير المكمل (IC)، الجداول الدراسية، وقفل محاضر الدرجات وفق اللائحة 501"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات الانسحاب وغير المكمل
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              rule_folder
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {metrics.pending + metrics.underReview}{' '}
            <span className="font-body text-body-sm text-light-on-surface-variant">
              نشط / {metrics.total} إجمالي
            </span>
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            جزئي ({metrics.partialCount}) · كلي ({metrics.totalWithdrawalCount}) · غير مكمل ({metrics.incompleteCount})
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">المقررات المطروحة</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">84</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            فصل الخريف 2026 • 18 قاعة امتحان
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">محاضر مرصودة</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              grading
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {deptGradeSheets.filter((s) => s.examsOfficeApproved).length} / {deptGradeSheets.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {deptGradeSheets.filter((s) => s.approved && !s.examsOfficeApproved).length} بانتظار الاعتماد النهائي
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">تظلمات وإنذارات 501</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              warning
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {pendingAppealsCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {metrics.notifiedCount} إشعار طالب مرسل وموثق
          </p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام مكتب الدراسة والامتحانات"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'withdrawals_ic'}
            onClick={() => setActiveTab('withdrawals_ic')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'withdrawals_ic'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            إدارة الانسحاب الجزئي والكلي والغير مكمل ({metrics.total})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'schedules'}
            onClick={() => setActiveTab('schedules')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'schedules'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            جداول الدراسة والامتحانات
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'grades'}
            onClick={() => setActiveTab('grades')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'grades'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            محاضر الدرجات والمراجعة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'appeals'}
            onClick={() => setActiveTab('appeals')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'appeals'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            التظلمات والوضع الأكاديمي (501)
          </button>
        </div>

        {/* Panel 0: Partial Withdrawal, Total Withdrawal & Incomplete (IC) Management */}
        {activeTab === 'withdrawals_ic' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Summary Breakdown Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-gutter-sm">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  بانتظار البت
                </span>
                <span className="font-mono text-title-lg text-warning tabular-nums">
                  {metrics.pending}
                </span>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  قيد المراجعة
                </span>
                <span className="font-mono text-title-lg text-light-secondary tabular-nums">
                  {metrics.underReview}
                </span>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  انسحاب جزئي
                </span>
                <span className="font-mono text-title-lg text-light-primary tabular-nums">
                  {metrics.partialCount}
                </span>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  انسحاب كلي / ملف
                </span>
                <span className="font-mono text-title-lg text-light-on-surface tabular-nums">
                  {metrics.totalWithdrawalCount}
                </span>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  غير مكمل (IC)
                </span>
                <span className="font-mono text-title-lg text-success tabular-nums">
                  {metrics.incompleteCount}
                </span>
              </div>
            </div>

            {/* Filters & Programmatic API Inspector Toggle */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {(
                    [
                      { key: 'all', label: `الكل (${metrics.total})` },
                      { key: 'partial_withdrawal', label: `انسحاب جزئي (${metrics.partialCount})` },
                      {
                        key: 'total_withdrawal',
                        label: `انسحاب كلي / ملف (${metrics.totalWithdrawalCount})`,
                      },
                      { key: 'incomplete_ic', label: `غير مكمل IC (${metrics.incompleteCount})` },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setCategoryFilter(cat.key)}
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                        categoryFilter === cat.key
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <input
                    type="search"
                    value={actionSearch}
                    onChange={(e) => setActionSearch(e.target.value)}
                    placeholder="ابحث بالطالب، الرقم الجامعي، الرمز أو المقرر..."
                    aria-label="بحث في طلبات الانسحاب وغير المكمل"
                    className="w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                  />
                  <SearchableSelect
                    aria-label="تصفية حسب حالة الطلب"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as
                          | 'all'
                          | 'pending'
                          | 'under_review'
                          | 'approved'
                          | 'rejected',
                      )
                    }
                    searchPlaceholder="ابحث في حالات الطلب..."
                    className="min-w-[180px]"
                  >
                    <option value="all">جميع الحالات</option>
                    <option value="pending">بانتظار البت</option>
                    <option value="under_review">قيد المراجعة</option>
                    <option value="approved">مقبول ومعتمد</option>
                    <option value="rejected">مرفوض</option>
                  </SearchableSelect>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showApiConsole;
                      setShowApiConsole(next);
                      if (next && !lastApiResponse) {
                        setLastApiResponse(filteredActionsResult);
                      }
                    }}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      api
                    </span>
                    <span>واجهة API البرمجية</span>
                  </button>
                </div>
              </div>

              {showApiConsole && (
                <div className="border-t border-light-outline-variant pt-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-label text-label-md text-light-on-surface">
                        نقاط التكامل البرمجية لقسم الدراسة والامتحانات (Study & Exams API Layer)
                      </h3>
                      <p className="font-mono text-body-sm text-light-on-surface-variant" dir="ltr">
                        GET /api/study-exams/actions · PATCH /api/study-exams/actions/:id/status · POST /api/study-exams/actions/:id/notify
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = studyExamsApi.listRequests({
                          category: categoryFilter,
                          status: statusFilter,
                          searchQuery: actionSearch,
                        });
                        setLastApiResponse(res);
                        showToast('تم تنفيذ استعلام GET /api/study-exams/actions وتحديث المخرجات.');
                      }}
                      className="px-gutter-md py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md whitespace-nowrap"
                    >
                      اختبار استعلام API الحالي
                    </button>
                  </div>
                  <pre
                    dir="ltr"
                    className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md font-mono text-body-sm text-light-on-surface overflow-x-auto max-h-48"
                  >
                    {JSON.stringify(lastApiResponse || filteredActionsResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Managed Requests Table */}
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th
                      scope="col"
                      className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                    >
                      رقم الطلب والتاريخ
                    </th>
                    <th
                      scope="col"
                      className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                    >
                      الطالب والبرنامج
                    </th>
                    <th
                      scope="col"
                      className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                    >
                      التصنيف والتفاصيل
                    </th>
                    <th
                      scope="col"
                      className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                    >
                      الحالة والقرار
                    </th>
                    <th
                      scope="col"
                      className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                    >
                      إدارة الطلب والإشعار
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {managedRequests.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        لا توجد طلبات مطابقة لمعايير التصفية الحالية.
                      </td>
                    </tr>
                  ) : (
                    managedRequests.map((act) => {
                      const kind = classifyAcademicAction(act);
                      const typeLabel = getSubTypeLabel(act.subType, act);
                      const badgeVariant = STATUS_BADGE_VARIANT[act.status] || 'warning';

                      return (
                        <tr
                          key={act.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change align-top"
                        >
                          <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                            <span className="font-mono text-mono-md text-light-primary tabular-nums block">
                              {act.id}
                            </span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                              {act.date}
                            </span>
                          </td>

                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-md text-light-on-surface block">
                              {act.studentName || 'أحمد محمد السنوسي'}
                            </span>
                            <span className="font-mono text-body-sm text-light-primary tabular-nums block">
                              {act.studentId || 'LA-2025-1042'}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {act.programName || 'ماجستير هندسة البرمجيات'}
                            </span>
                          </td>

                          <td className="px-gutter-md py-gutter-md max-w-md">
                            <div className="flex flex-wrap items-center gap-gutter-xs mb-1">
                              <span
                                className={`inline-block px-2 py-0.5 rounded border font-label text-label-sm whitespace-nowrap ${
                                  kind === 'incomplete_ic'
                                    ? 'border-warning text-warning bg-warning-container/30'
                                    : kind === 'total_withdrawal'
                                      ? 'border-light-error text-light-error bg-light-error-container/30'
                                      : 'border-light-primary text-light-primary bg-light-primary-container/10'
                                }`}
                              >
                                {typeLabel}
                              </span>
                              {act.courseCode && (
                                <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-light-surface-container text-light-on-surface tabular-nums">
                                  {act.courseCode}
                                </span>
                              )}
                            </div>
                            <p className="font-body text-body-md text-light-on-surface">{act.title}</p>
                            {act.notes && (
                              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                                {act.notes}
                              </p>
                            )}
                            {act.attachmentName && (
                              <p className="font-mono text-body-sm text-light-primary mt-1 flex items-center gap-1">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  attach_file
                                </span>
                                <span>{act.attachmentName}</span>
                              </p>
                            )}
                          </td>

                          <td className="px-gutter-md py-gutter-md">
                            <Badge variant={badgeVariant}>{act.statusLabel}</Badge>
                            {act.decisionNote && (
                              <p className="font-body text-body-sm text-light-on-surface-variant mt-2 max-w-xs">
                                {act.decisionNote}
                              </p>
                            )}
                            {act.lastNotifiedAt && (
                              <p className="font-body text-body-sm text-success mt-1 flex items-center gap-1">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  notifications_active
                                </span>
                                <span>أُشعر الطالب ({act.lastNotifiedAt})</span>
                              </p>
                            )}
                          </td>

                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-wrap items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() => openStatusModal(act)}
                                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-md whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  edit_note
                                </span>
                                <span>تحديث الحالة</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openNotifyModal(act)}
                                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change font-label text-label-md whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  send
                                </span>
                                <span>إرسال إشعار</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 1: Schedules */}
        {activeTab === 'schedules' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث برمز المقرر أو اسمه..."
                  aria-label="بحث في الجداول"
                  className="w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
                <SearchableSelect
                  aria-label="تصفية حسب المدرسة"
                  value={schoolFilter}
                  onChange={(e) => setSchoolFilter(e.target.value)}
                  searchPlaceholder="ابحث باسم المدرسة..."
                  className="min-w-[215px]"
                >
                  <option value="all">جميع المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
                  {ACADEMY_SCHOOLS.map((school) => (
                    <option key={school} value={school}>
                      {school}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <Badge variant={examConflictMap.size === 0 ? 'success' : 'error'}>
                تعارضات القاعات والمواعيد: {examConflictMap.size} تعارض
              </Badge>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرمز والمقرر
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      القاعة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      موعد الامتحان النهائي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاعتماد
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredSchedules.map((row) => {
                    const scheduleKey = `exam_sched_${row.code}`;
                    const verified = Boolean(vpDecisions[scheduleKey]);
                    const conflictMsg = examConflictMap.get(row.code);
                    return (
                      <tr key={row.code} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-mono text-mono-md text-light-primary block">{row.code}</span>
                          <span className="font-body text-body-md">{row.name}</span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {row.school}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                          {row.room} ({row.enrolled} طالباً)
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                          {row.examDate}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {conflictMsg ? (
                            <Badge variant="error">{conflictMsg}</Badge>
                          ) : verified ? (
                            <Badge variant="success">معتمد ومنشور</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                approveVpDecision(
                                  scheduleKey,
                                  'مكتب الدراسة والامتحانات (EXM-OFF-01)',
                                  `اعتماد ونشر موعد امتحان مقرر ${row.code} (${row.examDate})`,
                                )
                              }
                              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                            >
                              اعتماد الجدول
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Grade Sheets */}
        {activeTab === 'grades' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-1">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  سلسلة الاعتماد الإلزامية: رفع أستاذ المقرر ← اعتماد القسم العلمي ← الاعتماد والقفل النهائي من قسم الدراسة والامتحانات
                </p>
                <div className="flex flex-wrap items-center gap-gutter-sm font-label text-label-md text-light-on-surface tabular-nums">
                  <span>إجمالي المحاضر: {deptGradeSheets.length}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-success">مقفلة نهائياً: {sealedSheetsCount}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-light-primary">جاهز للقفل الفوري: {readyToSealSheets.length}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-warning">بانتظار الأستاذ/القسم: {waitingUpstreamCount}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={readyToSealSheets.length === 0}
                onClick={() => batchSealReadyGradeSheets()}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified
                </span>
                <span className="font-label text-label-md">
                  اعتماد وقفل جميع المحاضر الجاهزة ({readyToSealSheets.length})
                </span>
              </button>
            </div>

            <GpaIntegrityNotice variant="compact" />

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المقرر
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      أستاذ المادة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نسبة النجاح
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      اعتماد القسم العلمي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التدقيق المسبق (501)
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      اعتماد قسم الدراسة والامتحانات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {deptGradeSheets.map((sheet) => {
                    const openIcForCourse = icExamActions.filter(
                      (act) =>
                        (act.status === 'pending' || act.status === 'under_review') &&
                        (act.courseCode === sheet.code || act.title.includes(sheet.code)),
                    ).length;

                    return (
                      <tr key={sheet.code} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md font-body text-body-md">
                          {sheet.title}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                          {sheet.instructor}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                          {sheet.passRate} ({sheet.studentCount} طالباً)
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {!sheet.submittedByProfessor ? (
                            <Badge variant="warning">بانتظار رفع الأستاذ</Badge>
                          ) : !sheet.approved ? (
                            <Badge variant="warning">بانتظار القسم العلمي</Badge>
                          ) : (
                            <Badge variant="success">معتمد من القسم العلمي</Badge>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                          {sheet.examsOfficeApproved ? (
                            <span className="text-success">مُطابق ومُقفل سحابياً</span>
                          ) : !sheet.submittedByProfessor || !sheet.approved ? (
                            <span className="text-light-on-surface-variant">
                              بانتظار استكمال السلسلة الأكاديمية
                            </span>
                          ) : openIcForCourse > 0 ? (
                            <span className="text-warning font-semibold tabular-nums">
                              جاهز مع تنبيه: {openIcForCourse} التماس IC مفتوح
                            </span>
                          ) : (
                            <span className="text-light-primary font-semibold">
                              مستوفٍ 100% — جاهز للقفل وتحديث المسار
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {sheet.examsOfficeApproved ? (
                            <Badge variant="success">مُقفل ومعتمد نهائياً</Badge>
                          ) : !sheet.submittedByProfessor ? (
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              مغلق — بانتظار رفع الأستاذ
                            </span>
                          ) : !sheet.approved ? (
                            <span className="font-body text-body-sm text-warning">
                              مغلق — بانتظار اعتماد القسم العلمي أولاً
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => approveExamsOfficeGradeSheet(sheet.code)}
                              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-md whitespace-nowrap"
                            >
                              اعتماد وقفل الكشف نهائياً
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 3: Appeals & Regulation 501 Standing */}
        {activeTab === 'appeals' && (
          <div className="flex flex-col gap-gutter-sm">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                ضوابط المحرك الأكاديمي المفعّلة: عتبة الإنذار GPA{' '}
                <span className="font-mono text-light-on-surface font-medium tabular-nums">
                  &lt; {academicEngineConfig.warningGpaThreshold.toFixed(2)}
                </span>{' '}
                · درجة النجاح{' '}
                <span className="font-mono text-light-on-surface font-medium tabular-nums">
                  {academicEngineConfig.minPassScore}%
                </span>
              </span>
              <Badge variant="secondary">
                الحد الأقصى للإنذارات المسموح بها: {academicEngineConfig.maxAllowedWarnings}
              </Badge>
            </div>
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطالب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النوع / المقرر
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نتيجة اللجنة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراء
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {icExamActions.map((act) => (
                    <tr key={act.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">
                        {act.studentName || 'أحمد محمد السنوسي'} ({act.studentId || 'LA-2025-1042'})
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        {act.title} ({act.id})
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {act.decisionNote || 'عذر طبي مقبول وفق ضوابط اللائحة 501'}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {act.status === 'approved' ? (
                          <Badge variant="success">{act.statusLabel}</Badge>
                        ) : act.status === 'rejected' ? (
                          <Badge variant="error">{act.statusLabel}</Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openStatusModal(act, 'approved')}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                          >
                            معالجة واعتماد غير المكمل
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      سالم فتحي الغرياني (LA-2025-1180)
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                      تظلم مراجعة ورقة — MGT-610
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-success">
                      تعديل الدرجة (+3 درجات) إلى 78
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {vpDecisions['appeal_salem'] ? (
                        <Badge variant="success">تم تنفيذ التعديل</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            approveVpDecision(
                              'appeal_salem',
                              'مكتب الدراسة والامتحانات (EXM-OFF-01)',
                              'تنفيذ قرار لجنة الطعون بتعديل درجة مقرر MGT-610 للطالب سالم الغرياني (LA-2025-1180)',
                            )
                          }
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                        >
                          تنفيذ التعديل
                        </button>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      أمل علي الشيباني (LA-2024-0932)
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                      {2.38 < academicEngineConfig.warningGpaThreshold
                        ? `إنذار أكاديمي (1 / ${academicEngineConfig.maxAllowedWarnings}) — المعدل 2.38`
                        : 'وضع أكاديمي مستقر وفق العتبة الحالية — المعدل 2.38'}
                    </td>
                    <td
                      className={`px-gutter-md py-gutter-md font-body text-body-sm ${
                        2.38 < academicEngineConfig.warningGpaThreshold ? 'text-warning' : 'text-success'
                      }`}
                    >
                      {2.38 < academicEngineConfig.warningGpaThreshold
                        ? academicEngineConfig.maxAllowedWarnings < 1
                          ? 'تجاوز حد الإنذارات المسموح به — موقوف للمراجعة'
                          : 'مقيّد بحد أقصى 6 ساعات للفصل القادم'
                        : `متوافق مع عتبة الإنذار (${academicEngineConfig.warningGpaThreshold.toFixed(2)})`}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge
                        variant={
                          2.38 < academicEngineConfig.warningGpaThreshold
                            ? academicEngineConfig.maxAllowedWarnings < 1
                              ? 'error'
                              : 'warning'
                            : 'success'
                        }
                      >
                        {2.38 < academicEngineConfig.warningGpaThreshold
                          ? academicEngineConfig.maxAllowedWarnings < 1
                            ? 'تجاوز الحد'
                            : 'مُدرج ضمن المتابعة'
                          : 'منتظم'}
                      </Badge>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Modal 1: Update Request Status & Notify Student */}
      <Modal
        open={Boolean(statusModalAction)}
        onClose={() => {
          setStatusModalAction(null);
          setStatusError(null);
        }}
        title={
          statusModalAction
            ? `تحديث حالة الطلب (${statusModalAction.id})`
            : 'تحديث حالة الطلب'
        }
      >
        {statusModalAction && (
          <form onSubmit={handleSubmitStatusUpdate} className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-1">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-primary">
                  {getSubTypeLabel(statusModalAction.subType, statusModalAction)}
                </span>
                <span className="font-mono text-body-sm tabular-nums text-light-on-surface-variant">
                  {statusModalAction.studentId || 'LA-2025-1042'}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface">
                {statusModalAction.studentName || 'أحمد محمد السنوسي'} — {statusModalAction.title}
              </p>
              {statusModalAction.notes && (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  المبرر: {statusModalAction.notes}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="action-next-status" className="font-label text-label-md">
                  الحالة الجديدة للطلب
                </label>
                <SearchableSelect
                  id="action-next-status"
                  value={nextStatus}
                  onChange={(e) => handleStatusChangeInModal(e.target.value as ManagedStatus)}
                  searchPlaceholder="ابحث في القرار المتاح..."
                  className="w-full"
                >
                  <option value="under_review">قيد المراجعة والتدقيق</option>
                  <option value="approved">مقبول ومعتمد</option>
                  <option value="rejected">مرفوض وفق اللائحة</option>
                  <option value="pending">إعادة لقائمة الانتظار</option>
                </SearchableSelect>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="action-status-label" className="font-label text-label-md">
                  التسمية الرسمية الظاهرة للطالب
                </label>
                <input
                  id="action-status-label"
                  type="text"
                  required
                  value={nextStatusLabel}
                  onChange={(e) => setNextStatusLabel(e.target.value)}
                  className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="action-decision-note" className="font-label text-label-md">
                قرار المكتب وملاحظات اللائحة 501 {nextStatus === 'rejected' ? '(مطلوب للرفض)' : '(اختياري)'}
              </label>
              <textarea
                id="action-decision-note"
                rows={2}
                value={decisionNote}
                onChange={(e) => handleDecisionNoteChange(e.target.value)}
                placeholder="مثال: استيفاء موافقة القسم العلمي واعتماد الانسحاب قبل الموعد النهائي..."
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </div>

            <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnStatusChange}
                  onChange={(e) => setNotifyOnStatusChange(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface">
                  إرسال إشعار فوري للطالب في البوابة عند حفظ التحديث
                </span>
              </label>

              {notifyOnStatusChange && (
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="status-notif-msg" className="font-label text-label-sm text-light-on-surface-variant">
                    نص الإشعار الذي سيصل للطالب
                  </label>
                  <textarea
                    id="status-notif-msg"
                    rows={3}
                    value={statusNotificationMsg}
                    onChange={(e) => setStatusNotificationMsg(e.target.value)}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                </div>
              )}
            </div>

            {statusError && (
              <p role="alert" className="font-body text-body-sm text-light-error">
                {statusError}
              </p>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setStatusModalAction(null);
                  setStatusError(null);
                }}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
              >
                حفظ التحديث{notifyOnStatusChange ? ' وإرسال الإشعار' : ''}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 2: Direct Student Notification */}
      <Modal
        open={Boolean(notifyModalAction)}
        onClose={() => {
          setNotifyModalAction(null);
          setNotifyError(null);
        }}
        title={
          notifyModalAction
            ? `إرسال إشعار للطالب — ${notifyModalAction.studentName || notifyModalAction.id}`
            : 'إرسال إشعار للطالب'
        }
      >
        {notifyModalAction && (
          <form onSubmit={handleSubmitNotification} className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-body-md text-light-on-surface">
                  {notifyModalAction.studentName || 'أحمد محمد السنوسي'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {notifyModalAction.title}
                </p>
              </div>
              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                {notifyModalAction.studentId || 'LA-2025-1042'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                قوالب سريعة:
              </span>
              <button
                type="button"
                onClick={() => applyNotificationTemplate('docs')}
                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
              >
                طلب استكمال مستند
              </button>
              <button
                type="button"
                onClick={() => applyNotificationTemplate('ic_date')}
                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
              >
                موعد امتحان غير المكمل
              </button>
              <button
                type="button"
                onClick={() => applyNotificationTemplate('clearance')}
                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
              >
                إشعار تحديث المعاملة
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="direct-notify-title" className="font-label text-label-md">
                عنوان الإشعار
              </label>
              <input
                id="direct-notify-title"
                type="text"
                required
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="direct-notify-body" className="font-label text-label-md">
                نص الرسالة للطالب
              </label>
              <textarea
                id="direct-notify-body"
                rows={4}
                required
                value={notifyMessage}
                onChange={(e) => setNotifyMessage(e.target.value)}
                placeholder="اكتب نص الإشعار الرسمي المرسل لبريد وتنبيهات الطالب..."
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
            </div>

            {notifyError && (
              <p role="alert" className="font-body text-body-sm text-light-error">
                {notifyError}
              </p>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setNotifyModalAction(null);
                  setNotifyError(null);
                }}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
              >
                إرسال الإشعار للطالب
              </button>
            </div>
          </form>
        )}
      </Modal>
    </PortalLayout>
  );
}
