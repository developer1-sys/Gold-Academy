import React, { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { AcademyLogo, PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import {
  WeeklyCourseScheduleGrid,
  mapApprovedScheduleToWeeklyItem,
} from '../components/WeeklyCourseScheduleGrid';
import { usePortal } from '../context/PortalContext';
import { buildSafeCsvContent } from '../utils/csv';
import {
  ApprovedScheduleEntry,
  CourseInstructorAssignment,
  PortalRole,
  ScreenId,
  StudentCourseEnrollmentRequest,
} from '../types/portal';
import {
  buildScheduleEntryId,
  formatInstructorsSummary,
  getEffectiveInstructors,
  getMultiGroupCourseCodes,
  validateInstructorAssignments,
} from '../utils/courseSchedule';

type EnrollmentWorkspaceTab = 'approvals' | 'schedule' | 'reports' | 'alerts';
type StatusFilter = 'all' | 'fast_track' | 'pending' | 'approved' | 'returned' | 'attention';
type ProgramFilter = 'all' | 'msc' | 'phd' | 'diploma';

function inferProgramKey(req: StudentCourseEnrollmentRequest): 'msc' | 'phd' | 'diploma' {
  if (req.programKey) return req.programKey;
  if (req.programName.includes('دكتوراه')) return 'phd';
  if (req.programName.includes('دبلوم')) return 'diploma';
  return 'msc';
}

export function DepartmentCourseEnrollment() {
  const {
    approvedSemesterSchedule,
    upsertScheduleSection,
    facultyMembers,
    studentEnrollmentQueue,
    semesterPhases,
    isEnrollmentCalendarWindowOpen,
    getEnrollmentEligibility,
    approveStudentCourseEnrollment,
    approveAllEligibleEnrollments,
    coordinatorAssignments,
    coordinatorAlerts,
    autoNotifyCoordinators,
    setAutoNotifyCoordinators,
    notifyCoordinatorForEnrollment,
    setPrintDocKey,
    setPrintStudentId,
    openStudentFilePage,
    navigate,
    showToast,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<EnrollmentWorkspaceTab>('approvals');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [programFilter, setProgramFilter] = useState<ProgramFilter>('all');
  const [scheduleDayFilter, setScheduleDayFilter] = useState<string>('all');
  const [scheduleViewMode, setScheduleViewMode] = useState<'weekly' | 'table'>('weekly');
  const [alertDecisionFilter, setAlertDecisionFilter] = useState<'all' | 'approved' | 'returned'>(
    'all',
  );
  const [alertAckFilter, setAlertAckFilter] = useState<'all' | 'unread' | 'ack'>('all');

  const [returnTarget, setReturnTarget] = useState<StudentCourseEnrollmentRequest | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [notifyTarget, setNotifyTarget] = useState<StudentCourseEnrollmentRequest | null>(null);
  const [notifyMessage, setNotifyMessage] = useState('');
  const [selectedScheduleCourse, setSelectedScheduleCourse] =
    useState<ApprovedScheduleEntry | null>(null);

  // Add / Edit Section & Co-Teaching Instructors Modal State
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSectionKey, setEditingSectionKey] = useState<string | null>(null);
  const [draftCode, setDraftCode] = useState('SE-612');
  const [draftGroupCode, setDraftGroupCode] = useState('G3');
  const [draftName, setDraftName] = useState('');
  const [draftProgramKey, setDraftProgramKey] = useState<'msc' | 'phd' | 'diploma'>('msc');
  const [draftCredits, setDraftCredits] = useState(3);
  const [draftDaySlot, setDraftDaySlot] = useState('الأحد');
  const [draftTimeRange, setDraftTimeRange] = useState('16:00 – 18:00');
  const [draftRoom, setDraftRoom] = useState('قاعة 204');
  const [draftMaxSeats, setDraftMaxSeats] = useState(25);
  const [draftIsCoTaughtSpec, setDraftIsCoTaughtSpec] = useState(false);
  const [draftInstructors, setDraftInstructors] = useState<CourseInstructorAssignment[]>([
    { instructorName: 'د. خالد المنصوري', evaluationWeight: 100 },
  ]);
  const [sectionFormError, setSectionFormError] = useState<string | null>(null);

  const registrationPhase = semesterPhases.find((p) => p.id === 2);
  const addDropPhase = semesterPhases.find((p) => p.id === 3);

  const multiGroupCourseCodes = useMemo(
    () => getMultiGroupCourseCodes(approvedSemesterSchedule),
    [approvedSemesterSchedule],
  );

  const scheduleByCode = useMemo(() => {
    const map = new Map<string, ApprovedScheduleEntry>();
    approvedSemesterSchedule.forEach((entry) => {
      if (!map.has(entry.code)) {
        map.set(entry.code, entry);
      }
      if (entry.groupCode) {
        map.set(`${entry.code}::${entry.groupCode}`, entry);
      }
    });
    return map;
  }, [approvedSemesterSchedule]);

  // Live course occupancy & demand metrics derived from the queue + approved schedule
  const courseEnrollmentMetrics = useMemo(() => {
    return approvedSemesterSchedule.map((entry) => {
      const matchesCourseSlot = (c: { code: string; groupCode?: string }) =>
        c.code === entry.code && (!c.groupCode || !entry.groupCode || c.groupCode === entry.groupCode);

      const approvedFromQueue = studentEnrollmentQueue.filter(
        (req) => req.deptStatus === 'approved' && req.courses.some(matchesCourseSlot),
      );
      const pendingFromQueue = studentEnrollmentQueue.filter(
        (req) => req.deptStatus === 'pending' && req.courses.some(matchesCourseSlot),
      );
      const returnedFromQueue = studentEnrollmentQueue.filter(
        (req) => req.deptStatus === 'returned' && req.courses.some(matchesCourseSlot),
      );

      // Avoid double counting LA-2024-0891 if initially approved in baseline
      const dynamicApprovedCount = Math.max(
        entry.baseEnrolled,
        entry.baseEnrolled + approvedFromQueue.length - (entry.programKey === 'diploma' ? 1 : 0),
      );
      const remainingSeats = Math.max(0, entry.maxSeats - dynamicApprovedCount);
      const occupancyPct = Math.min(
        100,
        Math.round((dynamicApprovedCount / Math.max(1, entry.maxSeats)) * 100),
      );

      return {
        entry,
        approvedStudents: approvedFromQueue,
        pendingStudents: pendingFromQueue,
        returnedStudents: returnedFromQueue,
        totalApprovedSeats: dynamicApprovedCount,
        pendingCount: pendingFromQueue.length,
        remainingSeats,
        occupancyPct,
      };
    });
  }, [approvedSemesterSchedule, studentEnrollmentQueue]);

  // Program-level registration statistics
  const programReportRows = useMemo(() => {
    const programs: Array<{ key: 'msc' | 'phd' | 'diploma'; label: string }> = [
      { key: 'msc', label: 'ماجستير هندسة البرمجيات' },
      { key: 'phd', label: 'دكتوراه علوم الحاسوب' },
      { key: 'diploma', label: 'دبلوم عالي الأمن السيبراني' },
    ];
    return programs.map((prog) => {
      const items = studentEnrollmentQueue.filter((r) => inferProgramKey(r) === prog.key);
      const approved = items.filter((r) => r.deptStatus === 'approved');
      const pending = items.filter((r) => r.deptStatus === 'pending');
      const returned = items.filter((r) => r.deptStatus === 'returned');
      const conflicts = items.filter((r) => r.hasScheduleConflict);
      const approvedCredits = approved.reduce(
        (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
        0,
      );
      const totalRequestedCredits = items.reduce(
        (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
        0,
      );
      const approvalPct = items.length > 0 ? Math.round((approved.length / items.length) * 100) : 0;

      return {
        ...prog,
        totalStudents: items.length,
        approvedCount: approved.length,
        pendingCount: pending.length,
        returnedCount: returned.length,
        conflictCount: conflicts.length,
        approvedCredits,
        totalRequestedCredits,
        approvalPct,
      };
    });
  }, [studentEnrollmentQueue]);

  const eligibilityByStudentId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getEnrollmentEligibility>>();
    studentEnrollmentQueue.forEach((req) => {
      map.set(req.studentId, getEnrollmentEligibility(req));
    });
    return map;
  }, [studentEnrollmentQueue, getEnrollmentEligibility]);

  const summaryStats = useMemo(() => {
    const totalRequests = studentEnrollmentQueue.length;
    const approvedRequests = studentEnrollmentQueue.filter((r) => r.deptStatus === 'approved');
    const pendingRequests = studentEnrollmentQueue.filter((r) => r.deptStatus === 'pending');
    const returnedRequests = studentEnrollmentQueue.filter((r) => r.deptStatus === 'returned');
    const conflictRequests = studentEnrollmentQueue.filter((r) => r.hasScheduleConflict);
    const eligiblePending = pendingRequests.filter(
      (r) => eligibilityByStudentId.get(r.studentId)?.fastTrackEligible,
    );
    const blockedPendingCount = pendingRequests.length - eligiblePending.length;

    const approvedCredits = approvedRequests.reduce(
      (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
      0,
    );
    const totalCredits = studentEnrollmentQueue.reduce(
      (sum, r) => sum + r.courses.reduce((cSum, c) => cSum + c.credits, 0),
      0,
    );

    return {
      totalRequests,
      approvedCount: approvedRequests.length,
      pendingCount: pendingRequests.length,
      returnedCount: returnedRequests.length,
      conflictCount: conflictRequests.length,
      eligiblePendingCount: eligiblePending.length,
      blockedPendingCount,
      approvedCredits,
      totalCredits,
    };
  }, [studentEnrollmentQueue, eligibilityByStudentId]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentEnrollmentQueue.filter((req) => {
      const gateResult = eligibilityByStudentId.get(req.studentId);
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'fast_track'
            ? req.deptStatus === 'pending' && Boolean(gateResult?.fastTrackEligible)
            : statusFilter === 'attention'
              ? req.deptStatus === 'returned' || req.hasScheduleConflict
              : req.deptStatus === statusFilter;
      const matchesProg = programFilter === 'all' || inferProgramKey(req) === programFilter;
      const matchesQuery =
        !q ||
        req.studentName.toLowerCase().includes(q) ||
        req.studentId.toLowerCase().includes(q) ||
        req.courses.some((c) => c.code.toLowerCase().includes(q) || c.name.includes(q));
      return matchesStatus && matchesProg && matchesQuery;
    });
  }, [studentEnrollmentQueue, eligibilityByStudentId, statusFilter, programFilter, searchQuery]);

  const filteredSchedule = useMemo(() => {
    return courseEnrollmentMetrics.filter((item) => {
      const matchesProg = programFilter === 'all' || item.entry.programKey === programFilter;
      const matchesDay = scheduleDayFilter === 'all' || item.entry.daySlot === scheduleDayFilter;
      return matchesProg && matchesDay;
    });
  }, [courseEnrollmentMetrics, programFilter, scheduleDayFilter]);

  const handleExportCsv = () => {
    const headers = [
      'الرقم الجامعي',
      'اسم الطالب',
      'البرنامج العلمي',
      'المعدل التراكمي',
      'الساعات المسجلة',
      'حالة المشرف',
      'مطابقة الجدول الفصلي',
      'قرار رئيس القسم',
      'المقررات المسجلة',
    ];
    const rows = studentEnrollmentQueue.map((req) => {
      const credits = req.courses.reduce((acc, c) => acc + c.credits, 0);
      const deptLabel =
        req.deptStatus === 'approved'
          ? 'معتمد من القسم'
          : req.deptStatus === 'returned'
            ? 'مُرجع للمراجعة'
            : 'بانتظار الاعتماد';
      return [
        req.studentId,
        req.studentName,
        req.programName,
        req.gpa,
        String(credits),
        req.advisorStatus,
        req.hasScheduleConflict ? 'تعارض زمني' : 'متوافق',
        deptLabel,
        req.courses.map((c) => c.code).join(' | '),
      ];
    });
    const csvContent = buildSafeCsvContent(headers, rows);

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'registration_report_fall_2026.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('تم تصدير تقرير التسجيل وقيد المواد بصيغة CSV بنجاح.');
  };

  const handleConfirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    approveStudentCourseEnrollment(
      returnTarget.studentId,
      'returned',
      returnReason.trim() || 'يرجى مراجعة تعارض التوقيت مع الجدول الفصلي المعتمد',
    );
    setReturnTarget(null);
    setReturnReason('');
  };

  const handleConfirmNotifyCoordinator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyTarget) return;
    notifyCoordinatorForEnrollment(notifyTarget.studentId, notifyMessage.trim() || undefined);
    setNotifyTarget(null);
    setNotifyMessage('');
  };

  const filteredAlerts = useMemo(() => {
    return coordinatorAlerts.filter((alert) => {
      const matchesProg = programFilter === 'all' || alert.programKey === programFilter;
      const matchesDecision =
        alertDecisionFilter === 'all' || alert.decision === alertDecisionFilter;
      const matchesAck =
        alertAckFilter === 'all' ||
        (alertAckFilter === 'unread' ? !alert.acknowledged : alert.acknowledged);
      return matchesProg && matchesDecision && matchesAck;
    });
  }, [coordinatorAlerts, programFilter, alertDecisionFilter, alertAckFilter]);

  const unacknowledgedAlertsCount = coordinatorAlerts.filter((a) => !a.acknowledged).length;

  const openEditSectionModal = (entry: ApprovedScheduleEntry) => {
    const key = entry.id || buildScheduleEntryId(entry.code, entry.groupCode);
    setEditingSectionKey(key);
    setDraftCode(entry.code);
    setDraftGroupCode(entry.groupCode || '');
    setDraftName(entry.name);
    setDraftProgramKey(entry.programKey);
    setDraftCredits(entry.credits);
    setDraftDaySlot(entry.daySlot);
    setDraftTimeRange(entry.timeRange);
    setDraftRoom(entry.room);
    setDraftMaxSeats(entry.maxSeats);
    setDraftIsCoTaughtSpec(Boolean(entry.isMedicalOrFieldTraining));
    setDraftInstructors(getEffectiveInstructors(entry).map((i) => ({ ...i })));
    setSectionFormError(null);
    setSectionModalOpen(true);
  };

  const openNewSectionModal = () => {
    setEditingSectionKey(null);
    setDraftCode('SE-624');
    setDraftGroupCode('G2');
    setDraftName('معمارية النظم الموزعة');
    setDraftProgramKey('msc');
    setDraftCredits(3);
    setDraftDaySlot('الأربعاء');
    setDraftTimeRange('16:00 – 18:00');
    setDraftRoom('قاعة 208');
    setDraftMaxSeats(25);
    setDraftIsCoTaughtSpec(false);
    setDraftInstructors([
      {
        instructorName: facultyMembers[0]?.name || 'د. خالد محمد المنصوري',
        facultyId: facultyMembers[0]?.id,
        evaluationWeight: 100,
      },
    ]);
    setSectionFormError(null);
    setSectionModalOpen(true);
  };

  const handleAddCoInstructorRow = () => {
    setDraftInstructors((prev) => {
      const nextCount = prev.length + 1;
      const evenShare = Math.floor(100 / nextCount);
      const remainder = 100 - evenShare * nextCount;
      const nextList = prev.map((item, idx) => ({
        ...item,
        evaluationWeight: idx === 0 ? evenShare + remainder : evenShare,
      }));
      const usedNames = new Set(prev.map((p) => p.instructorName));
      const candidate = facultyMembers.find((f) => !usedNames.has(f.name));
      nextList.push({
        instructorName: candidate?.name || '',
        facultyId: candidate?.id,
        evaluationWeight: evenShare,
        roleLabel: draftIsCoTaughtSpec ? 'تقييم ميداني / سريري' : 'تقييم مشارك',
      });
      return nextList;
    });
    setSectionFormError(null);
  };

  const handleSaveScheduleSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCode.trim() || !draftName.trim()) {
      setSectionFormError('يرجى إدخال رمز المقرر واسمه.');
      return;
    }
    const validation = validateInstructorAssignments(draftInstructors);
    if (!validation.valid) {
      setSectionFormError(validation.error || 'تحقق من أسماء الأساتذة ومجموع النسب (100%).');
      return;
    }

    const cleanCode = draftCode.trim().toUpperCase();
    const cleanGroup = draftGroupCode.trim() ? draftGroupCode.trim().toUpperCase() : undefined;
    const programLabel =
      draftProgramKey === 'phd'
        ? 'دكتوراه علوم الحاسوب'
        : draftProgramKey === 'diploma'
          ? 'دبلوم عالي الأمن السيبراني'
          : draftIsCoTaughtSpec
            ? 'التخصصات الطبية والتدريب الميداني'
            : 'ماجستير هندسة البرمجيات';
    const startHour = draftTimeRange.split('–')[0]?.trim() || draftTimeRange.trim();
    const existing = editingSectionKey
      ? approvedSemesterSchedule.find((s) => (s.id || s.code) === editingSectionKey)
      : undefined;

    const ok = upsertScheduleSection({
      id: editingSectionKey || buildScheduleEntryId(cleanCode, cleanGroup),
      code: cleanCode,
      groupCode: cleanGroup,
      name: draftName.trim(),
      programKey: existing?.programName === 'التخصصات الطبية والتدريب الميداني' ? existing.programKey : draftProgramKey,
      programName: existing?.programName || programLabel,
      credits: draftCredits,
      daySlot: draftDaySlot,
      timeRange: draftTimeRange.trim(),
      scheduleLabel: `${draftDaySlot} ${startHour}`,
      room: draftRoom.trim() || 'قاعة 101',
      instructor: formatInstructorsSummary({
        instructor: draftInstructors[0]?.instructorName || '',
        instructors: draftInstructors,
      }),
      instructors: draftInstructors,
      isMedicalOrFieldTraining: draftIsCoTaughtSpec || draftInstructors.length > 1,
      maxSeats: Math.max(5, draftMaxSeats),
      baseEnrolled: existing?.baseEnrolled ?? 0,
    });

    if (ok) {
      setSectionModalOpen(false);
    }
  };

  const selectedCourseMetric = selectedScheduleCourse
    ? courseEnrollmentMetrics.find(
        (m) =>
          (m.entry.id || m.entry.code) ===
          (selectedScheduleCourse.id || selectedScheduleCourse.code),
      )
    : undefined;

  if (selectedScheduleCourse) {
    const courseQueueRequests = studentEnrollmentQueue.filter((req) =>
      req.courses.some(
        (c) =>
          c.code === selectedScheduleCourse.code &&
          (!c.groupCode ||
            !selectedScheduleCourse.groupCode ||
            c.groupCode === selectedScheduleCourse.groupCode),
      ),
    );
    const totalSeats = selectedCourseMetric?.totalApprovedSeats ?? selectedScheduleCourse.baseEnrolled;
    const occupancy = selectedCourseMetric?.occupancyPct ?? 0;
    const pendingInCourse = selectedCourseMetric?.pendingCount ?? 0;
    const remainingSeats =
      selectedCourseMetric?.remainingSeats ??
      Math.max(0, selectedScheduleCourse.maxSeats - selectedScheduleCourse.baseEnrolled);
    const showGroupBadge =
      Boolean(selectedScheduleCourse.groupCode) && multiGroupCourseCodes.has(selectedScheduleCourse.code);

    return (
      <PortalLayout
        role={PortalRole.Department}
        title={`قائمة المسجلين في مقرر ${selectedScheduleCourse.code}${showGroupBadge ? ` (${selectedScheduleCourse.groupCode})` : ''} — ${selectedScheduleCourse.name}`}
        subtitle={`${selectedScheduleCourse.programName} · ${selectedScheduleCourse.daySlot} (${selectedScheduleCourse.timeRange}) · ${selectedScheduleCourse.room} · ${selectedScheduleCourse.instructor}`}
      >
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => setSelectedScheduleCourse(null)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة إلى اعتماد قيد الطلاب والجدول الفصلي</span>
          </button>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              {selectedScheduleCourse.credits} ساعات معتمدة · السجل الأساسي: {selectedScheduleCourse.baseEnrolled} طالباً
            </span>
          </div>
        </div>

        <section
          aria-label="مؤشرات إشغال المقرر"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              المقيدون المعتمدون / السعة
            </span>
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {totalSeats} / {selectedScheduleCourse.maxSeats}
            </span>
            <svg viewBox="0 0 100 6" className="w-full h-1.5 rounded-full overflow-hidden" aria-hidden="true">
              <rect x="0" y="0" width="100" height="6" rx="3" className="fill-light-surface-container-high" />
              <rect
                x="0"
                y="0"
                width={Math.min(100, Math.max(0, occupancy))}
                height="6"
                rx="3"
                className={occupancy >= 85 ? 'fill-warning' : 'fill-light-primary'}
              />
            </svg>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              المقاعد الشاغرة المتاحة
            </span>
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {remainingSeats}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              نسبة الإشغال الحالية {occupancy}%
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              طلبات قيد معلقة في المقرر
            </span>
            <span className="font-mono text-headline-lg text-warning tabular-nums">
              {pendingInCourse}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              بانتظار اعتماد رئيس القسم
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              الموعد والقاعة والأستاذ
            </span>
            <span className="font-title text-title-md text-light-on-surface">
              {selectedScheduleCourse.daySlot} · {selectedScheduleCourse.timeRange}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {selectedScheduleCourse.room} · {selectedScheduleCourse.instructor}
            </span>
          </article>
        </section>

        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                الطلبة المسجلون ومقدمو طلبات القيد في المقرر
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {courseQueueRequests.length} سجلات نشطة في قائمة القسم الفصلي (بالإضافة إلى {selectedScheduleCourse.baseEnrolled} مقيداً في الدفعة الأساسية)
              </p>
            </div>
          </header>

          {courseQueueRequests.length === 0 ? (
            <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant" aria-hidden="true">
                groups
              </span>
              <p className="font-title text-title-md text-light-on-surface">
                لا توجد طلبات فردية معلقة أو معدلة حالياً لهذا المقرر
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                يبلغ عدد المقيدين المعتمدين في السجل الأساسي {selectedScheduleCourse.baseEnrolled} طالباً من أصل {selectedScheduleCourse.maxSeats} مقعداً.
              </p>
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم الجامعي والطالب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      البرنامج والمعدل
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      حالة المشرف والجدول
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      قرار رئيس القسم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      إجراءات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {courseQueueRequests.map((req) => {
                    const gate = eligibilityByStudentId.get(req.studentId) || getEnrollmentEligibility(req);
                    const canApproveRow = gate.academicGatesPassed && req.deptStatus !== 'approved';
                    return (
                      <tr key={req.studentId} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-body text-body-md text-light-on-surface">{req.studentName}</span>
                            <span className="font-mono text-body-sm text-light-primary tabular-nums">{req.studentId}</span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-body text-body-sm text-light-on-surface">{req.programName}</span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                              المعدل: {req.gpa}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-body text-body-sm text-light-on-surface">{req.advisorStatus}</span>
                            <span
                              className={`font-body text-body-sm ${
                                req.hasScheduleConflict ? 'text-light-error' : 'text-success'
                              }`}
                            >
                              {req.hasScheduleConflict ? req.conflictNote : 'متوافق مع الجدول الفصلي'}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-label text-label-md whitespace-nowrap">
                          {req.deptStatus === 'approved' ? (
                            <span className="text-success">معتمد ومقيد</span>
                          ) : req.deptStatus === 'returned' ? (
                            <span className="text-light-error">مُرجع للمراجعة</span>
                          ) : (
                            <span className="text-warning">بانتظار الاعتماد</span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-wrap items-center gap-gutter-sm">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedScheduleCourse(null);
                                openStudentFilePage(req.studentId, ScreenId.DepartmentCourseEnrollment, 'overview');
                              }}
                              className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                person_search
                              </span>
                              <span>ملف الطالب</span>
                            </button>
                            {req.deptStatus !== 'approved' && (
                              <button
                                type="button"
                                disabled={!canApproveRow}
                                onClick={() => approveStudentCourseEnrollment(req.studentId, 'approved')}
                                className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm disabled:opacity-45 whitespace-nowrap shrink-0"
                              >
                                اعتماد القيد
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      role={PortalRole.Department}
      title="اعتماد قيد الطلاب وتقارير التسجيل"
      subtitle="مراجعة واعتماد تنزيل المواد الدراسية وفق الجدول الفصلي المعتمد والمواعيد الأكاديمية — فصل الخريف 2026"
    >
      {/* Print-Only Formal Header */}
      <div className="hidden print:flex items-center justify-between gap-4 pb-4 border-b-2 border-light-primary">
        <div className="flex items-center gap-3">
          <AcademyLogo sizeClass="w-14 h-14" />
          <div className="flex flex-col gap-0.5">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              الأكاديمية الليبية للدراسات العليا — منظومة اللائحة 501
            </span>
            <h2 className="font-headline text-headline-md text-light-primary">
              التقرير الرسمي لاعتماد قيد الطلبة وتقارير التسجيل — فصل الخريف 2026
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              مدرسة العلوم التطبيقية والهندسية · قسم هندسة البرمجيات وعلوم الحاسوب
            </p>
          </div>
        </div>
        <div className="text-left font-mono text-body-sm text-light-on-surface-variant tabular-nums">
          <span className="block">REG-DEPT-2026</span>
          <span className="block">2026/12/03</span>
        </div>
      </div>

      {/* 4-Column Interactive Summary Strip */}
      <section
        aria-label="ملخص قيد المواد والتسجيل الفصلي"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          aria-pressed={activeTab === 'approvals' && statusFilter === 'all'}
          onClick={() => {
            setActiveTab('approvals');
            setStatusFilter('all');
          }}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'approvals' && statusFilter === 'all'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات قيد المواد
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              assignment_turned_in
            </span>
          </div>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {summaryStats.totalRequests}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              طلبات تسجيل نشطة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {summaryStats.approvedCount} معتمد · {summaryStats.pendingCount} بانتظار القرار
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'reports'}
          onClick={() => setActiveTab('reports')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'reports'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الساعات المعتمدة المقيدة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              schedule
            </span>
          </div>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {summaryStats.approvedCredits}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              من أصل {summaryStats.totalCredits} ساعة مطلوبة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            النصاب وفق اللائحة 501 (6 – 12 ساعة)
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'schedule'}
          onClick={() => setActiveTab('schedule')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'schedule'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الجدول الفصلي والمواعيد
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              calendar_month
            </span>
          </div>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {approvedSemesterSchedule.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مقرراً بالجدول المعتمد
            </span>
          </div>
          <p
            className={`font-body text-body-sm ${
              isEnrollmentCalendarWindowOpen ? 'text-success' : 'text-light-error'
            }`}
          >
            {isEnrollmentCalendarWindowOpen
              ? 'نافذة التسجيل الأكاديمية مفتوحة'
              : 'نافذة التسجيل الأكاديمية مغلقة'}
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'approvals' && statusFilter === 'attention'}
          onClick={() => {
            setActiveTab('approvals');
            setStatusFilter('attention');
          }}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'approvals' && statusFilter === 'attention'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              التعارضات وحالات الإرجاع
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              warning
            </span>
          </div>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {summaryStats.conflictCount + summaryStats.returnedCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              حالات تتطلب معالجة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {summaryStats.conflictCount} تعارض جدول · {summaryStats.returnedCount} طلب مُرجع
          </p>
        </button>
      </section>

      {/* Academic Calendar Window & Primary Toolbar */}
      <section className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                ضوابط التقويم الأكاديمي والجدول الفصلي
              </h2>
              <span className="text-light-outline-variant" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-label text-label-md ${
                  isEnrollmentCalendarWindowOpen ? 'text-success' : 'text-light-error'
                }`}
              >
                {isEnrollmentCalendarWindowOpen
                  ? 'الاعتماد متاح ضمن المواعيد الرسمية'
                  : 'الاعتماد موقوف لإغلاق نافذة التسجيل'}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {registrationPhase
                ? `${registrationPhase.name}: ${registrationPhase.startDate} إلى ${registrationPhase.endDate} (${
                    registrationPhase.state === 'open' ? 'مفتوحة' : 'مغلقة'
                  })`
                : ''}
              {addDropPhase
                ? ` · ${addDropPhase.name}: ${addDropPhase.startDate} إلى ${addDropPhase.endDate} (${
                    addDropPhase.state === 'open'
                      ? 'مفتوحة'
                      : addDropPhase.state === 'closed'
                        ? 'مغلقة'
                        : 'مجدولة'
                  })`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate(ScreenId.DepartmentSchoolDashboard)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
              <span className="font-label text-label-md">العودة للوحة القسم</span>
            </button>

            <button
              type="button"
              disabled={!isEnrollmentCalendarWindowOpen || summaryStats.eligiblePendingCount === 0}
              onClick={approveAllEligibleEnrollments}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                done_all
              </span>
              <span className="font-label text-label-md">
                اعتماد جميع الطلبات المستوفية ({summaryStats.eligiblePendingCount})
              </span>
            </button>
          </div>
        </div>

        {/* Coordinator Notification Policy Strip */}
        <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <label className="inline-flex items-center gap-gutter-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoNotifyCoordinators}
              onChange={(e) => {
                setAutoNotifyCoordinators(e.target.checked);
                showToast(
                  e.target.checked
                    ? 'تم تفعيل الإشعار التلقائي لمنسقي البرامج عند اعتماد أو رفض القيد.'
                    : 'تم إيقاف الإشعار التلقائي؛ يمكنك إرسال التنبيهات يدوياً عند الحاجة.',
                );
              }}
            />
            <span className="font-body text-body-sm text-light-on-surface">
              إشعار منسقي البرامج العلمية تلقائياً عند اعتماد قيد الطلاب أو رفضه وإرجاعه
            </span>
          </label>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              notifications_active
            </span>
            <span className="tabular-nums">
              سجل التنبيهات المرسلة للمنسقين ({coordinatorAlerts.length} · {unacknowledgedAlertsCount}{' '}
              بانتظار الاطلاع)
            </span>
          </button>
        </div>
      </section>

      {/* Workspace Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام اعتماد القيد وتقارير التسجيل"
          className="print:hidden flex items-center justify-between gap-gutter-md border-b border-light-outline-variant overflow-x-auto"
        >
          <div className="flex items-center gap-gutter-lg">
            {[
              { id: 'approvals' as const, label: 'اعتماد قيد الطلاب' },
              { id: 'schedule' as const, label: 'الجدول الفصلي المعتمد' },
              { id: 'reports' as const, label: 'تقارير التسجيل والإحصائيات' },
              {
                id: 'alerts' as const,
                label: `تنبيهات منسقي البرامج (${coordinatorAlerts.length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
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

          <div className="flex items-center gap-gutter-xs pb-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                setPrintStudentId(studentEnrollmentQueue[0]?.studentId || 'LA-2025-1042');
                setPrintDocKey('registration');
                navigate(ScreenId.PrintingPdfViewer);
              }}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="font-label text-label-sm">تصدير تقرير التسجيل PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span className="font-label text-label-sm">تصدير CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                print
              </span>
              <span className="font-label text-label-sm">طباعة مباشرة</span>
            </button>
          </div>
        </div>

        {/* View 1: Student Enrollment Approvals */}
        {activeTab === 'approvals' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Filters */}
            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الطالب، الرقم الجامعي، أو رمز المقرر..."
                  aria-label="البحث في طلبات قيد المواد"
                  className="w-72 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
                />

                <SearchableSelect
                  aria-label="تصفية حسب البرنامج العلمي"
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value as ProgramFilter)}
                  searchPlaceholder="ابحث في البرامج العلمية..."
                  className="min-w-[210px]"
                >
                  <option value="all">جميع البرامج العلمية</option>
                  <option value="msc">ماجستير هندسة البرمجيات</option>
                  <option value="phd">دكتوراه علوم الحاسوب</option>
                  <option value="diploma">دبلوم عالي الأمن السيبراني</option>
                </SearchableSelect>
              </div>

              {/* Segmented status filter */}
              <div
                role="group"
                aria-label="تصفية حسب حالة الطلب"
                className="flex items-center gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant overflow-x-auto"
              >
                {[
                  { id: 'all' as const, label: `الكل (${studentEnrollmentQueue.length})` },
                  {
                    id: 'fast_track' as const,
                    label: `المسار السريع 5/5 (${summaryStats.eligiblePendingCount})`,
                  },
                  { id: 'pending' as const, label: `معلق (${summaryStats.pendingCount})` },
                  { id: 'approved' as const, label: `معتمد (${summaryStats.approvedCount})` },
                  { id: 'returned' as const, label: `مُرجع (${summaryStats.returnedCount})` },
                  {
                    id: 'attention' as const,
                    label: `تعارض/إرجاع (${summaryStats.conflictCount + summaryStats.returnedCount})`,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      statusFilter === opt.id
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant" aria-hidden="true">
                  filter_list_off
                </span>
                <p className="font-title text-title-md text-light-on-surface">
                  لا توجد طلبات قيد مطابقة لمعايير البحث والتصفية الحالية
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  أعد ضبط المرشحات لعرض كافة طلبات قيد الطلبة في المواد الدراسية.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setProgramFilter('all');
                  }}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
                >
                  إظهار جميع الطلبات
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {filteredRequests.map((req) => {
                  const totalCredits = req.courses.reduce((sum, c) => sum + c.credits, 0);
                  const progKey = inferProgramKey(req);
                  const assignedCoord = coordinatorAssignments.find(
                    (a) => a.programKey === progKey,
                  );
                  const latestAlert = coordinatorAlerts.find((a) => a.studentId === req.studentId);
                  const gateResult =
                    eligibilityByStudentId.get(req.studentId) || getEnrollmentEligibility(req);
                  const canApprove =
                    gateResult.academicGatesPassed && req.deptStatus !== 'approved';

                  const statusText =
                    req.deptStatus === 'approved'
                      ? 'معتمد من رئيس القسم'
                      : req.deptStatus === 'returned'
                        ? 'مرفوض / مُرجع للمراجعة'
                        : gateResult.fastTrackEligible
                          ? 'جاهز للمسار السريع (5/5)'
                          : 'يتطلب معالجة بوابة غير مستوفاة';

                  const statusColorClass =
                    req.deptStatus === 'approved'
                      ? 'text-success'
                      : req.deptStatus === 'returned'
                        ? 'text-light-error'
                        : gateResult.fastTrackEligible
                          ? 'text-light-primary'
                          : 'text-warning';

                  return (
                    <article
                      key={req.studentId}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
                    >
                      <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-gutter-sm">
                            <h3 className="font-title text-title-lg text-light-on-surface">
                              {req.studentName}
                            </h3>
                            <span className="font-mono text-mono-md text-light-primary tabular-nums">
                              {req.studentId}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            <span>{req.programName}</span>
                            <span aria-hidden="true">·</span>
                            <span>المعدل {req.gpa}</span>
                            <span aria-hidden="true">·</span>
                            <span>{totalCredits} ساعات مسجلة</span>
                            <span aria-hidden="true">·</span>
                            <span>{req.advisorStatus}</span>
                            {assignedCoord && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>منسق البرنامج: {assignedCoord.coordinatorName}</span>
                              </>
                            )}
                          </div>
                          {latestAlert && (
                            <span className="font-body text-body-sm text-light-primary">
                              إخطار المنسق: أُرسل ({latestAlert.timestamp}) —{' '}
                              {latestAlert.acknowledged ? 'تم اطلاع المنسق' : 'بانتظار اطلاع المنسق'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <span className={`font-label text-label-md ${statusColorClass}`}>
                            {statusText}
                          </span>
                          <span
                            className={`font-body text-body-sm ${
                              req.hasScheduleConflict ? 'text-light-error' : 'text-success'
                            }`}
                          >
                            {req.conflictNote}
                          </span>
                        </div>
                      </header>

                      {/* 5-Gate Regulation 501 Compliance Strip */}
                      <div className="py-gutter-xs border-y border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                            بوابات اللائحة 501 ({gateResult.passedCount}/{gateResult.totalGates}):
                          </span>
                          {gateResult.gates.map((gate) => (
                            <span
                              key={gate.key}
                              title={gate.detail}
                              className={`inline-flex items-center gap-1 font-body text-body-sm ${
                                gate.passed
                                  ? gate.provisional
                                    ? 'text-warning'
                                    : 'text-success'
                                  : 'text-light-error font-semibold'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                {gate.passed ? (gate.provisional ? 'schedule' : 'check_circle') : 'cancel'}
                              </span>
                              <span>{gate.label}</span>
                            </span>
                          ))}
                        </div>
                        {gateResult.blockingReasons.length > 0 && (
                          <span className="font-body text-body-sm text-light-error">
                            المانع: {gateResult.blockingReasons.join(' · ')}
                          </span>
                        )}
                      </div>

                      {/* Cross-check table against Approved Semester Schedule */}
                      <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                        <table className="w-full text-right border-collapse">
                          <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                            <tr>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                المقرر المطلوب
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                الساعات
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                الموعد في الجدول الفصلي المعتمد
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                القاعة والأستاذ
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                السعة المتاحة
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                حالة المطابقة
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-light-outline-variant">
                            {req.courses.map((course, idx) => {
                              const scheduleMatch = scheduleByCode.get(course.code);
                              const metric = courseEnrollmentMetrics.find(
                                (m) => m.entry.code === course.code,
                              );
                              const hasSameSlotConflict =
                                req.courses.filter((other) => other.schedule === course.schedule)
                                  .length > 1;
                              const isScheduleValid =
                                Boolean(scheduleMatch) &&
                                scheduleMatch?.scheduleLabel === course.schedule &&
                                !hasSameSlotConflict;

                              return (
                                <tr key={`${course.code}-${course.groupCode || 'single'}-${idx}`} className="hover:bg-light-surface-container-low/50">
                                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                                    <span className="font-mono text-light-primary tabular-nums">
                                      {course.code}
                                    </span>{' '}
                                    — {course.name}
                                  </td>
                                  <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                                    {course.credits}
                                  </td>
                                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm tabular-nums">
                                    {scheduleMatch
                                      ? `${scheduleMatch.daySlot} (${scheduleMatch.timeRange})`
                                      : course.schedule}
                                  </td>
                                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                                    {course.room} · {course.instructor}
                                  </td>
                                  <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                                    {metric
                                      ? `${metric.totalApprovedSeats}/${metric.entry.maxSeats}`
                                      : 'متاح'}
                                  </td>
                                  <td className="px-gutter-md py-gutter-sm font-label text-label-sm">
                                    {hasSameSlotConflict ? (
                                      <span className="text-light-error">تعارض توقيت بالجدول</span>
                                    ) : isScheduleValid ? (
                                      <span className="text-success">مطابق للجدول المعتمد</span>
                                    ) : (
                                      <span className="text-warning">يتطلب مراجعة الجدول</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <footer className="print:hidden pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="flex flex-wrap items-center gap-gutter-md">
                          <button
                            type="button"
                            onClick={() =>
                              openStudentFilePage(
                                req.studentId,
                                ScreenId.DepartmentCourseEnrollment,
                                'overview',
                              )
                            }
                            className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              person_search
                            </span>
                            <span>فتح ملف الطالب الشامل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setPrintStudentId(req.studentId);
                              setPrintDocKey('registration');
                              navigate(ScreenId.PrintingPdfViewer);
                            }}
                            className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-primary hover:underline whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              picture_as_pdf
                            </span>
                            <span>استمارة القيد PDF</span>
                          </button>

                          {req.deptStatus !== 'pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifyTarget(req);
                                setNotifyMessage(
                                  req.deptStatus === 'approved'
                                    ? `تم اعتماد قيد الطالب ${req.studentName} في المقررات المعتمدة وفق الجدول الفصلي.`
                                    : `تم رفض/إرجاع طلب قيد الطالب ${req.studentName}: ${req.conflictNote}.`,
                                );
                              }}
                              className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                send
                              </span>
                              <span>إرسال تنبيه للمنسق</span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          {req.deptStatus !== 'approved' && (
                            <button
                              type="button"
                              disabled={!canApprove}
                              onClick={() =>
                                approveStudentCourseEnrollment(req.studentId, 'approved')
                              }
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                            >
                              <span className="font-label text-label-md">اعتماد القيد في المواد</span>
                            </button>
                          )}

                          {req.deptStatus !== 'returned' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnTarget(req);
                                setReturnReason(
                                  req.hasScheduleConflict
                                    ? req.conflictNote
                                    : 'مراجعة النصاب أو المواعيد مع المرشد الأكاديمي',
                                );
                              }}
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                            >
                              <span className="font-label text-label-md">
                                {req.deptStatus === 'approved' ? 'رفض وإرجاع للمراجعة' : 'رفض / إرجاع مع ملاحظة'}
                              </span>
                            </button>
                          )}
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* View 2: Master Approved Semester Schedule */}
        {activeTab === 'schedule' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  aria-label="تصفية الجدول حسب البرنامج"
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value as ProgramFilter)}
                  searchPlaceholder="ابحث في البرامج..."
                  className="min-w-[200px]"
                >
                  <option value="all">جميع البرامج بالجدول</option>
                  <option value="msc">ماجستير هندسة البرمجيات / التخصصات</option>
                  <option value="phd">دكتوراه علوم الحاسوب</option>
                  <option value="diploma">دبلوم عالي الأمن السيبراني</option>
                </SearchableSelect>

                <SearchableSelect
                  aria-label="تصفية حسب يوم المحاضرة"
                  value={scheduleDayFilter}
                  onChange={(e) => setScheduleDayFilter(e.target.value)}
                  searchPlaceholder="ابحث باسم اليوم..."
                  className="min-w-[170px]"
                >
                  <option value="all">جميع الأيام الدراسية</option>
                  <option value="الأحد">الأحد</option>
                  <option value="الإثنين">الإثنين</option>
                  <option value="الثلاثاء">الثلاثاء</option>
                  <option value="الأربعاء">الأربعاء</option>
                  <option value="الخميس">الخميس</option>
                </SearchableSelect>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  عرض {filteredSchedule.length} شعبة / مقرراً بالجدول
                </span>
                <div className="inline-flex items-center gap-1 p-1 bg-light-surface-container-low rounded-md border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('weekly')}
                    className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      scheduleViewMode === 'weekly'
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    الشبكة الأسبوعية
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('table')}
                    className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      scheduleViewMode === 'table'
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    الجدول التفصيلي
                  </button>
                </div>
                <button
                  type="button"
                  onClick={openNewSectionModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    group_add
                  </span>
                  <span>إضافة مجموعة / أستاذ للجدول</span>
                </button>
              </div>
            </div>

            {scheduleViewMode === 'weekly' && (
              <WeeklyCourseScheduleGrid
                items={filteredSchedule.map(({ entry, totalApprovedSeats }) =>
                  mapApprovedScheduleToWeeklyItem(entry, {
                    occupancyLabel: `${totalApprovedSeats} / ${entry.maxSeats} مقعد`,
                  }),
                )}
                multiGroupCodes={multiGroupCourseCodes}
                showProgramName
                emptyMessage="لا توجد شعب أو مقررات مجدولة مطابقة لخيارات التصفية الحالية."
                caption="الجدول الأسبوعي المعتمد لشعب القسم (انقر على أي شعبة لتعديل الأساتذة والنسب)"
                onItemClick={(item) => {
                  const matched = filteredSchedule.find(
                    ({ entry }) =>
                      (entry.id ||
                        `${entry.code}${entry.groupCode ? `::${entry.groupCode}` : ''}`) ===
                      item.id,
                  );
                  if (matched) {
                    openEditSectionModal(matched.entry);
                  }
                }}
              />
            )}

            {scheduleViewMode === 'table' && (
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المقرر والمجموعة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      اليوم والتوقيت
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      القاعة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      أستاذ المقرر وتوزيع التقييم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المقيدون / السعة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراءات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredSchedule.map(
                    ({ entry, totalApprovedSeats, pendingCount, occupancyPct }, rowIdx) => {
                      const hasMultiGroups = multiGroupCourseCodes.has(entry.code);
                      const instructors = getEffectiveInstructors(entry);
                      const rowKey = `${entry.id || buildScheduleEntryId(entry.code, entry.groupCode)}-${rowIdx}`;

                      return (
                        <tr
                          key={rowKey}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-col">
                              <span className="font-body text-body-md text-light-on-surface">
                                <span className="font-mono font-semibold text-light-primary tabular-nums">
                                  {entry.code}
                                </span>
                                {hasMultiGroups && entry.groupCode && (
                                  <span className="mr-1.5 font-mono text-label-sm font-bold text-light-secondary">
                                    · مجموعة {entry.groupCode}
                                  </span>
                                )}{' '}
                                — {entry.name}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {entry.programName} · {entry.credits} ساعات
                                {entry.isMedicalOrFieldTraining ? ' · تدريب ميداني / سريري' : ''}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-sm tabular-nums whitespace-nowrap">
                            {entry.daySlot} · {entry.timeRange}
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                            {entry.room}
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            {instructors.length <= 1 ? (
                              <span className="font-body text-body-sm text-light-on-surface">
                                {instructors[0]?.instructorName || entry.instructor}
                              </span>
                            ) : (
                              <div className="flex flex-col gap-1">
                                {instructors.map((inst, idx) => (
                                  <div
                                    key={`${rowKey}-inst-${idx}`}
                                    className="flex flex-wrap items-center gap-1.5 font-body text-body-sm"
                                  >
                                    <span className="font-medium text-light-on-surface">
                                      {inst.instructorName}
                                    </span>
                                    <span className="font-mono text-label-sm font-bold text-light-primary tabular-nums">
                                      ({inst.evaluationWeight}%)
                                    </span>
                                    {inst.roleLabel && (
                                      <span className="text-label-sm text-light-on-surface-variant">
                                        · {inst.roleLabel}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums whitespace-nowrap">
                            <div>
                              {totalApprovedSeats} / {entry.maxSeats} ({occupancyPct}%)
                            </div>
                            {pendingCount > 0 && (
                              <div className="text-label-sm text-warning">
                                {pendingCount} بانتظار الاعتماد
                              </div>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditSectionModal(entry)}
                                className="font-label text-label-md text-light-secondary hover:underline whitespace-nowrap shrink-0"
                              >
                                الأساتذة والنسب
                              </button>
                              <span aria-hidden="true" className="text-light-outline-variant">
                                ·
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedScheduleCourse(entry)}
                                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                              >
                                المسجلين
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
            )}
          </div>
        )}

        {/* View 3: Registration Reports */}
        {activeTab === 'reports' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Report 1: By Program */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    تقرير التسجيل حسب البرنامج العلمي
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    توزيع أعداد الطلبة والساعات المعتمدة وحالة الاعتماد عبر برامج القسم العلمي
                  </p>
                </div>
                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  الإجمالي: {summaryStats.totalRequests} طلاب · {summaryStats.approvedCredits} ساعة معتمدة
                </span>
              </div>

              <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البرنامج العلمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        إجمالي المتقدمين
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        معتمد
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        معلق
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        مُرجع / تعارض
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الساعات المعتمدة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نسبة الإنجاز
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {programReportRows.map((row) => (
                      <tr key={row.key}>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                          {row.label}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                          {row.totalStudents}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-success tabular-nums">
                          {row.approvedCount}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-warning tabular-nums">
                          {row.pendingCount}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-error tabular-nums">
                          {row.returnedCount + row.conflictCount}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                          {row.approvedCredits} / {row.totalRequestedCredits} ساعة
                        </td>
                        <td className="px-gutter-md py-gutter-md min-w-[160px]">
                          <div className="flex items-center gap-gutter-sm">
                            <div className="flex-1 h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                              <div
                                className="h-full bg-light-primary transition-all"
                                style={{ width: `${row.approvalPct}%` }}
                              />
                            </div>
                            <span className="font-mono text-body-sm tabular-nums">
                              {row.approvalPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Report 2: Course Demand & Capacity Report */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  تقرير الإقبال وإشغال المقاعد في المقررات المعتمدة
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  بيان السعة الاستيعابية للمقررات المطروحة في الجدول الفصلي مقارنة بالطلبة المقيدين والطلبات المعلقة
                </p>
              </div>

              <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقرر
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الموعد والقاعة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقيدون المعتمدون
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        طلبات معلقة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقاعد الشاغرة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        مؤشر الإشغال
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {courseEnrollmentMetrics.map(
                      ({
                        entry,
                        totalApprovedSeats,
                        pendingCount,
                        remainingSeats,
                        occupancyPct,
                      }, idx) => (
                        <tr key={`${entry.id || buildScheduleEntryId(entry.code, entry.groupCode)}-${idx}`}>
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-mono text-body-sm text-light-primary tabular-nums">
                              {entry.code}
                            </span>
                            {multiGroupCourseCodes.has(entry.code) && entry.groupCode && (
                              <span className="mr-1 font-mono text-label-sm font-bold text-light-secondary">
                                ({entry.groupCode})
                              </span>
                            )}{' '}
                            <span className="font-body text-body-sm text-light-on-surface">
                              — {entry.name}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {entry.daySlot} {entry.timeRange} · {entry.room}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                            {totalApprovedSeats} / {entry.maxSeats}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                            {pendingCount}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                            {remainingSeats}
                          </td>
                          <td className="px-gutter-md py-gutter-sm min-w-[160px]">
                            <div className="flex items-center gap-gutter-sm">
                              <div className="flex-1 h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    occupancyPct >= 85 ? 'bg-warning' : 'bg-success'
                                  }`}
                                  style={{ width: `${occupancyPct}%` }}
                                />
                              </div>
                              <span className="font-mono text-body-sm tabular-nums">
                                {occupancyPct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Report 3: Student Registration Status Ledger */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  كشف حصر حالات التسجيل والاعتماد الفردية
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  سجل تفصيلي لحالة قيد كل طالب وملاحظات الجدول الفصلي الجاهز للأرشفة أو الطباعة
                </p>
              </div>

              <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرقم الجامعي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البرنامج
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقررات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الساعات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة الجدول والقيد
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {studentEnrollmentQueue.map((req) => {
                      const credits = req.courses.reduce((sum, c) => sum + c.credits, 0);
                      return (
                        <tr key={req.studentId}>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums">
                            {req.studentId}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                            {req.studentName}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {req.programName}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                            {req.courses.map((c) => c.code).join('، ')}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                            {credits}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-label text-label-sm">
                            <span
                              className={
                                req.deptStatus === 'approved'
                                  ? 'text-success'
                                  : req.deptStatus === 'returned' || req.hasScheduleConflict
                                    ? 'text-light-error'
                                    : 'text-warning'
                              }
                            >
                              {req.deptStatus === 'approved'
                                ? 'معتمد رسمياً'
                                : req.deptStatus === 'returned'
                                  ? 'مُرجع للمراجعة'
                                  : req.hasScheduleConflict
                                    ? req.conflictNote
                                    : 'بانتظار اعتماد القسم'}
                            </span>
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

        {/* View 4: Program Coordinator Notification Log */}
        {activeTab === 'alerts' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  aria-label="تصفية التنبيهات حسب البرنامج"
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value as ProgramFilter)}
                  searchPlaceholder="ابحث في البرامج..."
                  className="min-w-[200px]"
                >
                  <option value="all">جميع البرامج العلمية</option>
                  <option value="msc">ماجستير هندسة البرمجيات</option>
                  <option value="phd">دكتوراه علوم الحاسوب</option>
                  <option value="diploma">دبلوم عالي الأمن السيبراني</option>
                </SearchableSelect>

                <SearchableSelect
                  aria-label="تصفية حسب نوع القرار"
                  value={alertDecisionFilter}
                  onChange={(e) =>
                    setAlertDecisionFilter(e.target.value as 'all' | 'approved' | 'returned')
                  }
                  searchPlaceholder="ابحث في نوع القرار..."
                  className="min-w-[210px]"
                >
                  <option value="all">جميع القرارات (اعتماد / رفض)</option>
                  <option value="approved">اعتماد القيد فقط</option>
                  <option value="returned">رفض / إرجاع القيد فقط</option>
                </SearchableSelect>

                <SearchableSelect
                  aria-label="تصفية حسب حالة اطلاع المنسق"
                  value={alertAckFilter}
                  onChange={(e) => setAlertAckFilter(e.target.value as 'all' | 'unread' | 'ack')}
                  searchPlaceholder="ابحث في حالة الاطلاع..."
                  className="min-w-[180px]"
                >
                  <option value="all">جميع حالات الاطلاع</option>
                  <option value="unread">بانتظار اطلاع المنسق</option>
                  <option value="ack">تم اطلاع المنسق</option>
                </SearchableSelect>
              </div>

              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                عرض {filteredAlerts.length} من أصل {coordinatorAlerts.length} تنبيهات مرسلة للمنسقين
              </span>
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant" aria-hidden="true">
                  notifications_none
                </span>
                <p className="font-title text-title-md text-light-on-surface">
                  لا توجد تنبيهات مطابقة لمعايير التصفية الحالية
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  عند اعتماد أو رفض قيد أي طالب مع تفعيل الإشعار التلقائي ستظهر التنبيهات الموجهة لمنسقي البرامج هنا.
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نوع القرار والتوقيت
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب والمقررات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        منسق البرنامج المستلم
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نص الإخطار والملاحظة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة الاستلام
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        إجراء
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredAlerts.map((alert) => (
                      <tr key={alert.id} className="hover:bg-light-surface-container-low/50">
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            className={`font-label text-label-md block ${
                              alert.decision === 'approved' ? 'text-success' : 'text-light-error'
                            }`}
                          >
                            {alert.decision === 'approved' ? 'اعتماد قيد' : 'رفض / إرجاع قيد'}
                          </span>
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            {alert.timestamp}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {alert.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {alert.studentId} · {alert.coursesSummary}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-sm text-light-on-surface block">
                            {alert.coordinatorName}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {alert.programName} · {alert.coordinatorId}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant max-w-xs">
                          {alert.note || '—'}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-label text-label-sm whitespace-nowrap">
                          {alert.acknowledged ? (
                            <span className="text-success">تم اطلاع المنسق</span>
                          ) : (
                            <span className="text-warning">مُرسل · بانتظار الاطلاع</span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <button
                            type="button"
                            onClick={() =>
                              notifyCoordinatorForEnrollment(
                                alert.studentId,
                                `تذكير للمتابعة: ${alert.note || ''}`,
                              )
                            }
                            className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                          >
                            إعادة إرسال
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

      {/* Modal: Send Direct/Custom Notification to Program Coordinator */}
      <Modal
        open={Boolean(notifyTarget)}
        onClose={() => setNotifyTarget(null)}
        title="إرسال تنبيه فوري إلى منسق البرنامج العلمي"
      >
        {notifyTarget && (
          <form onSubmit={handleConfirmNotifyCoordinator} className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface">
              توجيه إشعار بشأن قرار قيد الطالب{' '}
              <span className="font-semibold">{notifyTarget.studentName}</span> (
              <span className="font-mono tabular-nums">{notifyTarget.studentId}</span>) إلى منسق
              برنامج <span className="font-semibold">{notifyTarget.programName}</span>:
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor="coord-notify-msg" className="font-label text-label-md text-light-on-surface">
                ملاحظة أو توجيه إضافي للمنسق
              </label>
              <textarea
                id="coord-notify-msg"
                rows={3}
                required
                value={notifyMessage}
                onChange={(e) => setNotifyMessage(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
              />
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
              >
                إرسال التنبيه للمنسق
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Add / Edit Schedule Section, Group Code & Multi-Instructor Evaluation Split */}
      <Modal
        open={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        title={
          editingSectionKey
            ? `تعديل الشعبة وتوزيع الأساتذة — ${draftCode}${draftGroupCode ? ` (${draftGroupCode})` : ''}`
            : 'إضافة مجموعة / شعبة وتحديد أساتذة المقرر'
        }
        subtitle="يدعم تعدد المجموعات بأساتذة مختلفين، والتدريس المشترك في التخصصات الطبية والتدريب الميداني بنسب تقييم معتمدة (100%)."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveScheduleSection} className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-code" className="font-label text-label-sm text-light-on-surface">
                رمز المقرر
              </label>
              <input
                id="sec-code"
                type="text"
                required
                disabled={Boolean(editingSectionKey)}
                value={draftCode}
                onChange={(e) => setDraftCode(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm disabled:opacity-70"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="sec-group" className="font-label text-label-sm text-light-on-surface">
                رمز المجموعة (عند التعدد)
              </label>
              <input
                id="sec-group"
                type="text"
                value={draftGroupCode}
                onChange={(e) => setDraftGroupCode(e.target.value)}
                placeholder="مثال: G1، G2 (اختياري)"
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="sec-program" className="font-label text-label-sm text-light-on-surface">
                البرنامج
              </label>
              <select
                id="sec-program"
                value={draftProgramKey}
                onChange={(e) => setDraftProgramKey(e.target.value as 'msc' | 'phd' | 'diploma')}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="msc">ماجستير</option>
                <option value="phd">دكتوراه</option>
                <option value="diploma">دبلوم عالي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-name" className="font-label text-label-sm text-light-on-surface">
                اسم المقرر الدراسي
              </label>
              <input
                id="sec-name"
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-room" className="font-label text-label-sm text-light-on-surface">
                القاعة / موقع التدريب
              </label>
              <input
                id="sec-room"
                type="text"
                required
                value={draftRoom}
                onChange={(e) => setDraftRoom(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-day" className="font-label text-label-sm text-light-on-surface">
                اليوم
              </label>
              <select
                id="sec-day"
                value={draftDaySlot}
                onChange={(e) => setDraftDaySlot(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="الأحد">الأحد</option>
                <option value="الإثنين">الإثنين</option>
                <option value="الثلاثاء">الثلاثاء</option>
                <option value="الأربعاء">الأربعاء</option>
                <option value="الخميس">الخميس</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-time" className="font-label text-label-sm text-light-on-surface">
                التوقيت
              </label>
              <input
                id="sec-time"
                type="text"
                required
                value={draftTimeRange}
                onChange={(e) => setDraftTimeRange(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-seats" className="font-label text-label-sm text-light-on-surface">
                السعة القصوى
              </label>
              <input
                id="sec-seats"
                type="number"
                min={5}
                max={120}
                value={draftMaxSeats}
                onChange={(e) => setDraftMaxSeats(Number(e.target.value) || 20)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-body text-body-sm text-light-on-surface">
            <input
              type="checkbox"
              checked={draftIsCoTaughtSpec}
              onChange={(e) => setDraftIsCoTaughtSpec(e.target.checked)}
            />
            <span>مقرر تخصص طبي أو تدريب ميداني (يتيح مشاركة أكثر من أستاذ بتقييم نسبي)</span>
          </label>

          {/* Instructors & Evaluation Weight Distribution */}
          <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-label text-label-md text-light-on-surface">
                  أساتذة الشعبة ونسب التقييم المعتمدة
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  مجموع النسب الحالي:{' '}
                  <span
                    className={`font-mono font-bold ${
                      draftInstructors.reduce((s, i) => s + i.evaluationWeight, 0) === 100
                        ? 'text-success'
                        : 'text-light-error'
                    }`}
                  >
                    {draftInstructors.reduce((s, i) => s + i.evaluationWeight, 0)}%
                  </span>{' '}
                  (يجب أن يساوي 100%)
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCoInstructorRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-sm hover:border-light-primary whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  person_add
                </span>
                <span>إضافة أستاذ مشارك في التقييم</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {draftInstructors.map((inst, idx) => (
                <div
                  key={`draft-inst-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded border border-light-outline-variant bg-light-surface-container-lowest p-2"
                >
                  <div className="sm:col-span-5">
                    <select
                      aria-label={`أستاذ المقرر ${idx + 1}`}
                      value={inst.instructorName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const fac = facultyMembers.find((f) => f.name === val);
                        setDraftInstructors((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, instructorName: val, facultyId: fac?.id }
                              : row,
                          ),
                        );
                      }}
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    >
                      <option value="">— اختر أستاذ المادة —</option>
                      {facultyMembers.map((f) => (
                        <option key={f.id} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                      {inst.instructorName &&
                        !facultyMembers.some((f) => f.name === inst.instructorName) && (
                          <option value={inst.instructorName}>{inst.instructorName}</option>
                        )}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      aria-label={`مكون التقييم للأستاذ ${idx + 1}`}
                      value={inst.roleLabel || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftInstructors((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, roleLabel: val } : row)),
                        );
                      }}
                      placeholder="جزء التقييم (مثال: سريري / ميداني)"
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      aria-label={`نسبة التقييم للأستاذ ${idx + 1}`}
                      value={inst.evaluationWeight}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setDraftInstructors((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, evaluationWeight: val } : row,
                          ),
                        );
                      }}
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm tabular-nums"
                    />
                    <span className="font-mono text-body-sm">%</span>
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    {draftInstructors.length > 1 && (
                      <button
                        type="button"
                        aria-label="إزالة الأستاذ"
                        onClick={() =>
                          setDraftInstructors((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded text-light-error hover:bg-light-error-container/40"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {sectionFormError && (
            <div
              role="alert"
              className="rounded border border-light-error bg-light-error-container/40 px-3 py-2 font-body text-body-sm text-light-error"
            >
              {sectionFormError}
            </div>
          )}

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setSectionModalOpen(false)}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
            >
              حفظ في الجدول الدراسي
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Return Enrollment Request with Note */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title="إرجاع طلب قيد المواد للمراجعة"
      >
        {returnTarget && (
          <form onSubmit={handleConfirmReturn} className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface">
              إرجاع طلب الطالب <span className="font-semibold">{returnTarget.studentName}</span> (
              <span className="font-mono tabular-nums">{returnTarget.studentId}</span>) لمعالجة الجدول الفصلي:
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor="return-note-input" className="font-label text-label-md text-light-on-surface">
                سبب الإرجاع والتوجيه الأكاديمي
              </label>
              <textarea
                id="return-note-input"
                rows={3}
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="أدخل سبب الإرجاع أو المقرر البديل المقترح في الجدول الفصلي..."
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
              />
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-label text-label-md whitespace-nowrap shrink-0"
              >
                تأكيد إرجاع الطلب
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Print-Only Signature Block */}
      <footer className="hidden print:grid grid-cols-3 gap-6 pt-6 mt-6 border-t border-light-outline-variant text-center print-avoid-break">
        <div className="flex flex-col gap-8 p-3 border border-dashed border-light-outline-variant rounded">
          <span className="font-label text-label-sm text-light-on-surface-variant">منسق البرنامج العلمي</span>
          <span className="font-body text-body-sm border-t border-light-outline-variant pt-1">التوقيع والمراجعة</span>
        </div>
        <div className="flex flex-col gap-8 p-3 border border-dashed border-light-outline-variant rounded">
          <span className="font-label text-label-sm text-light-on-surface-variant">رئيس القسم العلمي</span>
          <span className="font-body text-body-sm border-t border-light-outline-variant pt-1">د. علي المبروك الترهوني</span>
        </div>
        <div className="flex flex-col gap-8 p-3 border border-dashed border-light-outline-variant rounded">
          <span className="font-label text-label-sm text-light-on-surface-variant">مكتب المسجل العام</span>
          <span className="font-body text-body-sm border-t border-light-outline-variant pt-1">الختم والاعتماد</span>
        </div>
      </footer>
    </PortalLayout>
  );
}
