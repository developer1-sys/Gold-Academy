import {
  AcademicActionState,
  AcademicActionStatus,
  AcademicActionSubType,
} from '../types/portal';

export type WithdrawalAndIcCategory =
  | 'all'
  | 'partial_withdrawal'
  | 'total_withdrawal'
  | 'incomplete_ic';

export interface StudyExamsActionFilter {
  category?: WithdrawalAndIcCategory;
  status?: 'all' | 'pending' | 'under_review' | 'approved' | 'rejected';
  searchQuery?: string;
}

export interface UpdateActionStatusPayload {
  actionId: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  statusLabel?: string;
  decisionNote?: string;
  reviewedBy?: string;
  notifyStudent?: boolean;
  notificationTitle?: string;
  notificationMessage?: string;
}

export interface SendStudentNotificationPayload {
  actionId: string;
  title: string;
  message: string;
  actorLabel?: string;
}

export interface ApiOperationResult<T> {
  ok: boolean;
  code: number;
  endpoint: string;
  timestamp: string;
  data?: T;
  error?: string;
}

export interface StudyExamsActionMetrics {
  total: number;
  pending: number;
  underReview: number;
  approved: number;
  rejected: number;
  partialCount: number;
  totalWithdrawalCount: number;
  incompleteCount: number;
  notifiedCount: number;
}

export const STATUS_LABEL_MAP: Record<
  'pending' | 'under_review' | 'approved' | 'rejected',
  string
> = {
  pending: 'بانتظار البت',
  under_review: 'قيد المراجعة والتدقيق',
  approved: 'مقبول ومعتمد',
  rejected: 'مرفوض وفق اللائحة',
};

export const SUBTYPE_ARABIC_LABEL: Record<
  'partial_withdrawal' | 'total_withdrawal' | 'incomplete_ic',
  string
> = {
  partial_withdrawal: 'انسحاب جزئي من مقرر',
  total_withdrawal: 'انسحاب كلي / سحب ملف',
  incomplete_ic: 'امتحان غير المكمل (IC)',
};

export function classifyAcademicAction(
  action: AcademicActionState,
): 'partial_withdrawal' | 'total_withdrawal' | 'incomplete_ic' | null {
  if (action.category === 'ic_exam' || action.subType === 'incomplete_ic') {
    return 'incomplete_ic';
  }
  if (action.category === 'withdrawal') {
    if (action.subType === 'total_withdrawal' || action.subType === 'file_withdrawal') {
      return 'total_withdrawal';
    }
    if (action.subType === 'partial_withdrawal') {
      return 'partial_withdrawal';
    }
    if (action.title.includes('كلي') || action.title.includes('سحب ملف')) {
      return 'total_withdrawal';
    }
    return 'partial_withdrawal';
  }
  return null;
}

export function isWithdrawalOrIcAction(action: AcademicActionState): boolean {
  return classifyAcademicAction(action) !== null;
}

export function computeStudyExamsActionMetrics(
  actions: AcademicActionState[],
): StudyExamsActionMetrics {
  const managed = actions.filter(isWithdrawalOrIcAction);
  let pending = 0;
  let underReview = 0;
  let approved = 0;
  let rejected = 0;
  let partialCount = 0;
  let totalWithdrawalCount = 0;
  let incompleteCount = 0;
  let notifiedCount = 0;

  managed.forEach((act) => {
    if (act.status === 'pending') pending += 1;
    else if (act.status === 'under_review') underReview += 1;
    else if (act.status === 'approved') approved += 1;
    else if (act.status === 'rejected') rejected += 1;

    const kind = classifyAcademicAction(act);
    if (kind === 'partial_withdrawal') partialCount += 1;
    else if (kind === 'total_withdrawal') totalWithdrawalCount += 1;
    else if (kind === 'incomplete_ic') incompleteCount += 1;

    if (act.lastNotificationMessage) notifiedCount += 1;
  });

  return {
    total: managed.length,
    pending,
    underReview,
    approved,
    rejected,
    partialCount,
    totalWithdrawalCount,
    incompleteCount,
    notifiedCount,
  };
}

export function filterStudyExamsActions(
  actions: AcademicActionState[],
  filter: StudyExamsActionFilter,
): AcademicActionState[] {
  const queryText = (filter.searchQuery || '').trim().toLowerCase();
  return actions.filter((act) => {
    const kind = classifyAcademicAction(act);
    if (!kind) return false;
    if (filter.category && filter.category !== 'all' && kind !== filter.category) {
      return false;
    }
    if (filter.status && filter.status !== 'all' && act.status !== filter.status) {
      return false;
    }
    if (queryText) {
      const haystack = [
        act.id,
        act.title,
        act.studentId || '',
        act.studentName || '',
        act.courseCode || '',
        act.programName || '',
        act.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(queryText)) return false;
    }
    return true;
  });
}

export function buildDefaultStudentNotification(
  action: AcademicActionState,
  nextStatus: AcademicActionStatus,
  statusLabel: string,
  decisionNote?: string,
): { title: string; message: string } {
  const kind = classifyAcademicAction(action) || 'partial_withdrawal';
  const kindLabel = SUBTYPE_ARABIC_LABEL[kind];
  const studentLabel = action.studentName
    ? `${action.studentName} (${action.studentId || '—'})`
    : 'الطالب';
  const statusVerb =
    nextStatus === 'approved'
      ? 'تم قبول واعتماد'
      : nextStatus === 'rejected'
        ? 'تعذر قبول / تم رفض'
        : nextStatus === 'under_review'
          ? 'جاري مراجعة وتدقيق'
          : 'تم تحديث حالة';

  const title = `إشعار مكتب الدراسة والامتحانات (${action.id}): ${statusLabel}`;
  const noteSuffix = decisionNote?.trim()
    ? ` ملاحظات المكتب: ${decisionNote.trim()}.`
    : '';
  const message = `عزيزي ${studentLabel}، ${statusVerb} طلبك رقم ${action.id} (${kindLabel} — ${action.title}) والحالة الحالية هي: "${statusLabel}".${noteSuffix}`;
  return { title, message };
}

export function getSubTypeLabel(subType?: AcademicActionSubType, action?: AcademicActionState): string {
  if (action) {
    const kind = classifyAcademicAction(action);
    if (kind) return SUBTYPE_ARABIC_LABEL[kind];
  }
  if (subType === 'partial_withdrawal') return SUBTYPE_ARABIC_LABEL.partial_withdrawal;
  if (subType === 'total_withdrawal' || subType === 'file_withdrawal') {
    return SUBTYPE_ARABIC_LABEL.total_withdrawal;
  }
  if (subType === 'incomplete_ic') return SUBTYPE_ARABIC_LABEL.incomplete_ic;
  return 'إجراء أكاديمي';
}

export interface StudyExamsActionsBridge {
  getActions: () => AcademicActionState[];
  updateStatus: (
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
  sendNotification: (
    actionId: string,
    title: string,
    message: string,
    actorLabel?: string,
  ) => AcademicActionState | null;
}

export function createStudyExamsActionsApi(bridge: StudyExamsActionsBridge) {
  const stamp = () => new Date().toISOString();

  return {
    listRequests(
      filter: StudyExamsActionFilter = {},
    ): ApiOperationResult<AcademicActionState[]> {
      const filtered = filterStudyExamsActions(bridge.getActions(), filter);
      return {
        ok: true,
        code: 200,
        endpoint: 'GET /api/study-exams/actions',
        timestamp: stamp(),
        data: filtered,
      };
    },

    getMetrics(): ApiOperationResult<StudyExamsActionMetrics> {
      return {
        ok: true,
        code: 200,
        endpoint: 'GET /api/study-exams/actions/metrics',
        timestamp: stamp(),
        data: computeStudyExamsActionMetrics(bridge.getActions()),
      };
    },

    updateRequestStatus(
      payload: UpdateActionStatusPayload,
    ): ApiOperationResult<AcademicActionState> {
      const endpoint = `PATCH /api/study-exams/actions/${payload.actionId}/status`;
      if (!payload.actionId.trim()) {
        return {
          ok: false,
          code: 400,
          endpoint,
          timestamp: stamp(),
          error: 'معرّف الطلب مطلوب لتحديث الحالة.',
        };
      }
      if (
        payload.status === 'rejected' &&
        (!payload.decisionNote || payload.decisionNote.trim().length < 4)
      ) {
        return {
          ok: false,
          code: 422,
          endpoint,
          timestamp: stamp(),
          error: 'يرجى توضيح سبب الرفض وفق ضوابط اللائحة 501 قبل الحفظ.',
        };
      }
      const nextLabel = payload.statusLabel?.trim() || STATUS_LABEL_MAP[payload.status];
      const updated = bridge.updateStatus(payload.actionId, payload.status, nextLabel, {
        decisionNote: payload.decisionNote,
        actorLabel: payload.reviewedBy || 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
        notifyStudent: payload.notifyStudent ?? true,
        notificationTitle: payload.notificationTitle,
        notificationMessage: payload.notificationMessage,
      });
      if (!updated) {
        return {
          ok: false,
          code: 404,
          endpoint,
          timestamp: stamp(),
          error: `تعذر العثور على الطلب رقم ${payload.actionId}.`,
        };
      }
      return {
        ok: true,
        code: 200,
        endpoint,
        timestamp: stamp(),
        data: updated,
      };
    },

    sendStudentNotification(
      payload: SendStudentNotificationPayload,
    ): ApiOperationResult<AcademicActionState> {
      const endpoint = `POST /api/study-exams/actions/${payload.actionId}/notify`;
      if (!payload.message.trim()) {
        return {
          ok: false,
          code: 400,
          endpoint,
          timestamp: stamp(),
          error: 'نص الإشعار المرسل للطالب لا يمكن أن يكون فارغاً.',
        };
      }
      const updated = bridge.sendNotification(
        payload.actionId,
        payload.title.trim() || `إشعار من مكتب الدراسة والامتحانات (${payload.actionId})`,
        payload.message.trim(),
        payload.actorLabel || 'مكتب الدراسة والامتحانات (EXM-OFF-01)',
      );
      if (!updated) {
        return {
          ok: false,
          code: 404,
          endpoint,
          timestamp: stamp(),
          error: `الطلب رقم ${payload.actionId} غير موجود.`,
        };
      }
      return {
        ok: true,
        code: 200,
        endpoint,
        timestamp: stamp(),
        data: updated,
      };
    },
  };
}
