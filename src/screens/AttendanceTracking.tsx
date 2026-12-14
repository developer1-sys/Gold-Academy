import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { usePortal } from '../context/PortalContext';
import { ApprovedScheduleEntry, AttendanceSessionRecord, PortalRole, ScreenId } from '../types/portal';
import { buildSafeCsvContent } from '../utils/csv';
import {
  buildScheduleEntryId,
  getEffectiveInstructors,
  getMultiGroupCourseCodes,
} from '../utils/courseSchedule';

type GroupFilterMode = 'all' | 'mine' | 'multi';
type StudentRowFilter = 'all' | 'present' | 'absent' | 'excused';

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AttendanceTracking() {
  const {
    sessionRole,
    isPortalAdmin,
    navigate,
    approvedSemesterSchedule,
    attendanceSessions,
    getCourseGroupStudents,
    getStudentSectionAttendanceEligibility,
    saveCourseGroupAttendanceSession,
    showToast,
  } = usePortal();

  const effectivePortalRole = isPortalAdmin
    ? PortalRole.Admin
    : sessionRole === PortalRole.Department
      ? PortalRole.Department
      : PortalRole.Professor;

  const multiGroupCodes = useMemo(
    () => getMultiGroupCourseCodes(approvedSemesterSchedule),
    [approvedSemesterSchedule],
  );

  const [groupFilter, setGroupFilter] = useState<GroupFilterMode>('all');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => {
    const first = approvedSemesterSchedule[0];
    return first ? first.id || buildScheduleEntryId(first.code, first.groupCode) : 'SE-612::G1';
  });

  const visibleSections = useMemo(() => {
    return approvedSemesterSchedule.filter((sec) => {
      if (groupFilter === 'mine') {
        return getEffectiveInstructors(sec).some(
          (inst) =>
            inst.facultyId === 'FAC-1084' ||
            inst.instructorName.includes('خالد المنصوري'),
        );
      }
      if (groupFilter === 'multi') {
        return multiGroupCodes.has(sec.code);
      }
      return true;
    });
  }, [approvedSemesterSchedule, groupFilter, multiGroupCodes]);

  const selectedSection: ApprovedScheduleEntry | undefined = useMemo(() => {
    return (
      visibleSections.find(
        (s) => (s.id || buildScheduleEntryId(s.code, s.groupCode)) === selectedSectionId,
      ) ||
      approvedSemesterSchedule.find(
        (s) => (s.id || buildScheduleEntryId(s.code, s.groupCode)) === selectedSectionId,
      ) ||
      visibleSections[0] ||
      approvedSemesterSchedule[0]
    );
  }, [visibleSections, approvedSemesterSchedule, selectedSectionId]);

  const activeSectionId = selectedSection
    ? selectedSection.id || buildScheduleEntryId(selectedSection.code, selectedSection.groupCode)
    : 'SE-612::G1';

  const rosterStudents = useMemo(
    () => (selectedSection ? getCourseGroupStudents(selectedSection) : []),
    [selectedSection, getCourseGroupStudents],
  );

  const sectionSessions = useMemo(
    () =>
      attendanceSessions
        .filter((s) => s.sectionId === activeSectionId)
        .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate)),
    [attendanceSessions, activeSectionId],
  );

  const [sessionDate, setSessionDate] = useState<string>(() => todayIsoDate());
  const [topic, setTopic] = useState<string>('المحاضرة الأسبوعية — متابعة المقرر والمناقشة');
  const [presentIds, setPresentIds] = useState<string[]>([]);
  const [excusedIds, setExcusedIds] = useState<string[]>([]);
  const [studentNotes, setStudentNotes] = useState<Record<string, string>>({});
  const [studentSearch, setStudentSearch] = useState('');
  const [rowFilter, setRowFilter] = useState<StudentRowFilter>('all');

  const masterCheckboxRef = useRef<HTMLInputElement>(null);

  const loadSessionIntoEditor = (session: AttendanceSessionRecord | undefined) => {
    const rosterIdSet = new Set(rosterStudents.map((r) => r.studentId));
    if (session) {
      setSessionDate(session.sessionDate);
      setTopic(session.topic);
      setPresentIds(session.presentStudentIds.filter((id) => rosterIdSet.has(id)));
      setExcusedIds(session.excusedStudentIds.filter((id) => rosterIdSet.has(id)));
      setStudentNotes({ ...session.studentNotes });
      return;
    }
    setSessionDate(todayIsoDate());
    setTopic(
      selectedSection
        ? `جلسة ${selectedSection.code}${selectedSection.groupCode ? ` (${selectedSection.groupCode})` : ''} — ${selectedSection.name}`
        : 'جلسة دراسية',
    );
    setPresentIds(rosterStudents.map((r) => r.studentId));
    setExcusedIds([]);
    setStudentNotes({});
  };

  useEffect(() => {
    const matchingForDate = sectionSessions.find((s) => s.sessionDate === sessionDate);
    if (matchingForDate) {
      loadSessionIntoEditor(matchingForDate);
    } else if (sectionSessions.length > 0 && sessionDate === todayIsoDate()) {
      // Start fresh for today with full dynamic roster pre-checked unless today already exists
      setPresentIds(rosterStudents.map((r) => r.studentId));
      setExcusedIds([]);
      setStudentNotes({});
      setTopic(
        selectedSection
          ? `جلسة ${selectedSection.code}${selectedSection.groupCode ? ` (${selectedSection.groupCode})` : ''} — ${selectedSection.name}`
          : 'جلسة دراسية',
      );
    } else {
      setPresentIds(rosterStudents.map((r) => r.studentId));
      setExcusedIds([]);
      setStudentNotes({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSectionId, rosterStudents.length]);

  const presentSet = useMemo(() => new Set(presentIds), [presentIds]);
  const excusedSet = useMemo(
    () => new Set(excusedIds.filter((id) => !presentSet.has(id))),
    [excusedIds, presentSet],
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return rosterStudents.filter((student) => {
      const isPresent = presentSet.has(student.studentId);
      const isExcused = !isPresent && excusedSet.has(student.studentId);
      const isAbsent = !isPresent && !isExcused;
      if (rowFilter === 'present' && !isPresent) return false;
      if (rowFilter === 'excused' && !isExcused) return false;
      if (rowFilter === 'absent' && !isAbsent) return false;
      if (!q) return true;
      return (
        student.studentName.toLowerCase().includes(q) ||
        student.studentId.toLowerCase().includes(q) ||
        student.programName.toLowerCase().includes(q)
      );
    });
  }, [rosterStudents, studentSearch, rowFilter, presentSet, excusedSet]);

  const visiblePresentCount = filteredStudents.filter((s) => presentSet.has(s.studentId)).length;
  const allVisiblePresent =
    filteredStudents.length > 0 && visiblePresentCount === filteredStudents.length;
  const someVisiblePresent =
    visiblePresentCount > 0 && visiblePresentCount < filteredStudents.length;

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someVisiblePresent;
    }
  }, [someVisiblePresent]);

  const totalRoster = rosterStudents.length;
  const presentCount = rosterStudents.filter((s) => presentSet.has(s.studentId)).length;
  const excusedCount = rosterStudents.filter(
    (s) => !presentSet.has(s.studentId) && excusedSet.has(s.studentId),
  ).length;
  const absentCount = Math.max(0, totalRoster - presentCount - excusedCount);
  const sessionAttendanceRate =
    totalRoster > 0 ? Math.round((presentCount / totalRoster) * 100) : 0;

  const groupHistoricalRate = useMemo(() => {
    if (sectionSessions.length === 0) return sessionAttendanceRate;
    const totalMarks = sectionSessions.reduce((sum, s) => sum + s.totalStudents, 0);
    const totalPresent = sectionSessions.reduce((sum, s) => sum + s.presentCount, 0);
    return totalMarks > 0 ? Math.round((totalPresent / totalMarks) * 100) : 0;
  }, [sectionSessions, sessionAttendanceRate]);

  const getStudentCumulativeStats = (studentId: string) => {
    const attended = sectionSessions.filter((s) => s.presentStudentIds.includes(studentId)).length;
    const total = sectionSessions.filter((s) => s.rosterStudentIds.includes(studentId)).length;
    const pct = total > 0 ? Math.round((attended / total) * 100) : 100;
    return { attended, total, pct };
  };

  const toggleStudentPresent = (studentId: string) => {
    setPresentIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      setExcusedIds((ex) => ex.filter((id) => id !== studentId));
      return [...prev, studentId];
    });
  };

  const toggleStudentExcused = (studentId: string) => {
    if (presentSet.has(studentId)) return;
    setExcusedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
    );
  };

  const handleToggleAllVisible = () => {
    const visibleIds = filteredStudents.map((s) => s.studentId);
    if (allVisiblePresent) {
      const visibleSet = new Set(visibleIds);
      setPresentIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setPresentIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
      setExcusedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    }
  };

  const handleMarkAllPresent = () => {
    setPresentIds(rosterStudents.map((s) => s.studentId));
    setExcusedIds([]);
    showToast('تم تحديد جميع طلبة المجموعة كحاضرين — اضغط حفظ لاعتماد الجلسة.');
  };

  const handleMarkAllAbsent = () => {
    setPresentIds([]);
    setExcusedIds([]);
    showToast('تم إلغاء تحديد الحضور للجميع — اضغط حفظ لاعتماد الجلسة.');
  };

  const handleSaveAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    saveCourseGroupAttendanceSession({
      sectionId: activeSectionId,
      courseCode: selectedSection.code,
      groupCode: selectedSection.groupCode,
      courseName: selectedSection.name,
      instructorName: selectedSection.instructor,
      sessionDate,
      topic,
      presentStudentIds: presentIds,
      excusedStudentIds: excusedIds,
      rosterStudentIds: rosterStudents.map((s) => s.studentId),
      studentNotes,
    });
  };

  const handleExportCsv = () => {
    if (!selectedSection) return;
    const headers = [
      'الرقم الجامعي',
      'اسم الطالب',
      'البرنامج',
      'المجموعة',
      'حالة القيد',
      'التاريخ',
      'الحالة',
      'نسبة الحضور التراكمية',
      'ملاحظات',
    ];
    const rows = rosterStudents.map((student) => {
      const isPresent = presentSet.has(student.studentId);
      const isExcused = !isPresent && excusedSet.has(student.studentId);
      const statusLabel = isPresent ? 'حاضر' : isExcused ? 'غائب بعذر' : 'غائب';
      const stats = getStudentCumulativeStats(student.studentId);
      return [
        student.studentId,
        student.studentName,
        student.programName,
        selectedSection.groupCode || 'مجموعة وحيدة',
        student.enrollmentStatusLabel,
        sessionDate,
        statusLabel,
        `${stats.pct}% (${stats.attended}/${stats.total})`,
        studentNotes[student.studentId] || '',
      ];
    });
    const csv = buildSafeCsvContent(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${selectedSection.code}${selectedSection.groupCode ? `-${selectedSection.groupCode}` : ''}-${sessionDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير كشف الحضور والغياب بصيغة CSV.');
  };

  const selectedInstructors = selectedSection ? getEffectiveInstructors(selectedSection) : [];
  const hasMultipleGroups = selectedSection ? multiGroupCodes.has(selectedSection.code) : false;

  return (
    <PortalLayout
      role={effectivePortalRole}
      title="رصد الحضور والغياب حسب المجموعات"
      subtitle="قائمة حضور تفاعلية مرتبطة آلياً بتسجيل المجموعات والشعب وتوزيع الأساتذة"
    >
      {/* Top Action Strip */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() =>
              navigate(
                effectivePortalRole === PortalRole.Department
                  ? ScreenId.DepartmentCourseEnrollment
                  : ScreenId.ProfessorDashboard,
              )
            }
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة للوحة الرئيسية</span>
          </button>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            يرتبط كشف الطلبة في كل مجموعة تلقائياً بانتقالات الطلبة بين الشعب في التسجيل الفصلي.
          </span>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            download
          </span>
          <span>تصدير كشف المجموعة (CSV)</span>
        </button>
      </section>

      {/* Unified KPI Metric Strip */}
      <section
        aria-label="ملخص الحضور للمجموعة المختارة"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-light-outline-variant"
      >
        <div className="p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            الشعب والمجموعات المطروحة
          </span>
          <span className="font-mono text-headline-sm text-light-primary tabular-nums">
            {approvedSemesterSchedule.length} مجموعة
          </span>
          <span className="font-body text-body-xs text-light-on-surface-variant">
            منها {multiGroupCodes.size} مقررات متعددة المجموعات
          </span>
        </div>

        <div className="p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            قائمة طلبة المجموعة النشطة
          </span>
          <span className="font-mono text-headline-sm text-light-on-surface tabular-nums">
            {totalRoster} طلبة
          </span>
          <span className="font-body text-body-xs text-light-on-surface-variant">
            {selectedSection?.code}
            {selectedSection?.groupCode ? ` · ${selectedSection.groupCode}` : ''} — قائمة ديناميكية
          </span>
        </div>

        <div className="p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            حصيلة الجلسة ({sessionDate})
          </span>
          <span className="font-mono text-headline-sm text-success tabular-nums">
            {presentCount} حاضر · {absentCount} غائب
          </span>
          <span className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
            {excusedCount > 0 ? `${excusedCount} غياب بعذر موثق` : `نسبة حضور الجلسة ${sessionAttendanceRate}%`}
          </span>
        </div>

        <div className="p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            السجل التراكمي للمجموعة
          </span>
          <span className="font-mono text-headline-sm text-light-on-surface tabular-nums">
            {groupHistoricalRate}%
          </span>
          <span className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
            عبر {sectionSessions.length} جلسات محفوظة لهذه المجموعة
          </span>
        </div>
      </section>

      {/* Main Split Workspace: Course Groups + Dynamic Student Checkbox Roster */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Right Column (4 cols): Course Group Directory */}
        <aside className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              المقررات والمجموعات
            </h2>
            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
              {visibleSections.length} شعبة
            </span>
          </div>

          <div
            role="tablist"
            aria-label="تصفية المجموعات الدراسية"
            className="grid grid-cols-3 gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant"
          >
            {[
              { id: 'all' as const, label: 'الكل' },
              { id: 'mine' as const, label: 'مقرراتي' },
              { id: 'multi' as const, label: 'متعددة الشعب' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={groupFilter === tab.id}
                onClick={() => setGroupFilter(tab.id)}
                className={`px-2 py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                  groupFilter === tab.id
                    ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-gutter-xs max-h-[640px] overflow-y-auto pl-0.5">
            {visibleSections.map((sec, idx) => {
              const secId = sec.id || buildScheduleEntryId(sec.code, sec.groupCode);
              const isSelected = secId === activeSectionId;
              const isMultiGroup = multiGroupCodes.has(sec.code);
              const secInstructors = getEffectiveInstructors(sec);
              const dynamicCount = getCourseGroupStudents(sec).length;
              return (
                <button
                  key={`${secId}-${idx}`}
                  type="button"
                  onClick={() => setSelectedSectionId(secId)}
                  className={`w-full text-right p-gutter-md rounded border transition-colors duration-state-change flex flex-col gap-gutter-xs ${
                    isSelected
                      ? 'border-light-primary bg-light-primary/5'
                      : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <div className="flex items-center gap-gutter-xs min-w-0">
                      <span className="font-mono text-title-md text-light-primary tabular-nums shrink-0">
                        {sec.code}
                      </span>
                      {sec.groupCode && (
                        <Badge variant={isMultiGroup ? 'secondary' : 'success'}>
                          مجموعة {sec.groupCode}
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {dynamicCount} طلبة
                    </span>
                  </div>
                  <span className="font-title text-title-sm text-light-on-surface line-clamp-1">
                    {sec.name}
                  </span>
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    {sec.scheduleLabel} · {sec.room}
                  </span>
                  <span className="font-body text-body-xs text-light-on-surface-variant truncate">
                    {secInstructors.length > 1
                      ? `تقييم مشترك (${secInstructors.length}): ${sec.instructor}`
                      : sec.instructor}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Left Column (8 cols): Active Course Group Session & Checkbox Attendance Roster */}
        <section className="xl:col-span-8 flex flex-col gap-gutter-md">
          {selectedSection && (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      {selectedSection.code}
                      {selectedSection.groupCode ? ` — مجموعة ${selectedSection.groupCode}` : ''}:{' '}
                      {selectedSection.name}
                    </h2>
                    {hasMultipleGroups && (
                      <Badge variant="secondary">مقرر متعدد المجموعات</Badge>
                    )}
                    {selectedInstructors.length > 1 && (
                      <Badge variant="warning">تدريس مشترك ({selectedInstructors.length})</Badge>
                    )}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {selectedSection.programName} · {selectedSection.scheduleLabel} ·{' '}
                    {selectedSection.room}
                  </p>
                  <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                    {selectedInstructors.map((inst, i) => (
                      <span
                        key={`${activeSectionId}-inst-${inst.instructorName}-${i}`}
                        className="font-label text-label-sm text-light-on-surface bg-light-surface-container-low border border-light-outline-variant rounded px-2 py-0.5 tabular-nums"
                      >
                        {inst.instructorName} ({inst.evaluationWeight}%)
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Session Metadata Form & Saved Sessions Picker */}
              <form onSubmit={handleSaveAttendance} className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
                  <div className="md:col-span-3 flex flex-col gap-1">
                    <label
                      htmlFor="attendance-date-input"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      تاريخ المحاضرة / الجلسة
                    </label>
                    <input
                      id="attendance-date-input"
                      type="date"
                      value={sessionDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setSessionDate(nextDate);
                        const match = sectionSessions.find((s) => s.sessionDate === nextDate);
                        if (match) {
                          loadSessionIntoEditor(match);
                        }
                      }}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-6 flex flex-col gap-1">
                    <label
                      htmlFor="attendance-topic-input"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      عنوان المحاضرة أو النشاط الميداني
                    </label>
                    <input
                      id="attendance-topic-input"
                      type="text"
                      maxLength={180}
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="مثال: المحاضرة 6 — مراجعة الحالات التطبيقية"
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                    />
                  </div>

                  <div className="md:col-span-3 flex items-center justify-end">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        save
                      </span>
                      <span className="font-label text-label-lg">اعتماد وحفظ الكشف</span>
                    </button>
                  </div>
                </div>

                {/* Previous Sessions Switcher */}
                {sectionSessions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant/60">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      جلسات مسجلة لهذه المجموعة:
                    </span>
                    {sectionSessions.map((sess) => {
                      const activeSess = sess.sessionDate === sessionDate;
                      return (
                        <button
                          key={sess.sessionKey}
                          type="button"
                          onClick={() => loadSessionIntoEditor(sess)}
                          className={`px-2.5 py-1 rounded border font-mono text-label-sm tabular-nums transition-colors duration-state-change whitespace-nowrap ${
                            activeSess
                              ? 'border-light-primary bg-light-primary/10 text-light-primary'
                              : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          {sess.sessionDate} ({sess.presentCount}/{sess.totalStudents})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Dynamic Checkbox Controls & Search */}
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={handleMarkAllPresent}
                      className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-success/40 bg-success-container/20 text-success hover:bg-success-container/35 font-label text-label-sm whitespace-nowrap shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        check_box
                      </span>
                      <span>تحديد الكل حاضر</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkAllAbsent}
                      className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm whitespace-nowrap shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        check_box_outline_blank
                      </span>
                      <span>إلغاء تحديد الكل</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="ابحث بالاسم أو الرقم الجامعي..."
                      aria-label="بحث في قائمة طلبة المجموعة"
                      className="w-52 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                    <div
                      role="group"
                      aria-label="تصفية حالة الحضور"
                      className="inline-flex items-center gap-0.5 p-0.5 rounded bg-light-surface-container-low border border-light-outline-variant"
                    >
                      {[
                        { id: 'all' as const, label: `الكل (${totalRoster})` },
                        { id: 'present' as const, label: `حاضر (${presentCount})` },
                        { id: 'absent' as const, label: `غائب (${absentCount})` },
                        { id: 'excused' as const, label: `بعذر (${excusedCount})` },
                      ].map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setRowFilter(flt.id)}
                          className={`px-2 py-1 rounded font-label text-label-sm tabular-nums whitespace-nowrap transition-colors duration-state-change ${
                            rowFilter === flt.id
                              ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                              : 'text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Dynamic Checkbox List of Enrolled Students for Selected Course Group */}
                <div className="w-full overflow-x-auto border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm w-14">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                            <input
                              ref={masterCheckboxRef}
                              type="checkbox"
                              checked={allVisiblePresent}
                              onChange={handleToggleAllVisible}
                              aria-label="تحديد أو إلغاء تحديد جميع الطلبة المعروضين"
                              className="w-5 h-5 rounded border-light-outline text-light-primary focus:ring-light-primary cursor-pointer"
                            />
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              حضور
                            </span>
                          </label>
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                        >
                          الرقم الجامعي والطالب
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                        >
                          ارتباط القيد بالمجموعة
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                        >
                          التراكمي
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                        >
                          الحالة والعذر
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                        >
                          ملاحظة الجلسة
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-gutter-lg py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
                          >
                            لا يوجد طلبة مطابقون لمعايير البحث أو التسجيل في هذه المجموعة حالياً.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((student) => {
                          const isPresent = presentSet.has(student.studentId);
                          const isExcused = !isPresent && excusedSet.has(student.studentId);
                          const stats = getStudentCumulativeStats(student.studentId);
                          const attEligibility = getStudentSectionAttendanceEligibility(
                            activeSectionId,
                            student.studentId,
                          );
                          return (
                            <tr
                              key={`${activeSectionId}::${student.studentId}`}
                              className={`transition-colors duration-state-change ${
                                isPresent
                                  ? 'hover:bg-light-surface-container-low'
                                  : isExcused
                                    ? 'bg-warning-container/10 hover:bg-warning-container/20'
                                    : 'bg-error-container/10 hover:bg-error-container/20'
                              }`}
                            >
                              <td className="px-gutter-md py-gutter-sm">
                                <label className="inline-flex items-center justify-center w-10 h-10 rounded hover:bg-light-surface-container cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isPresent}
                                    onChange={() => toggleStudentPresent(student.studentId)}
                                    aria-label={`تسجيل حضور الطالب ${student.studentName}`}
                                    className="w-5 h-5 rounded border-light-outline text-light-primary focus:ring-light-primary cursor-pointer"
                                  />
                                </label>
                              </td>
                              <td className="px-gutter-md py-gutter-sm">
                                <span className="font-body text-body-md text-light-on-surface block">
                                  {student.studentName}
                                </span>
                                <span className="font-mono text-body-xs text-light-primary tabular-nums">
                                  {student.studentId} · {student.programName}
                                </span>
                              </td>
                              <td className="px-gutter-md py-gutter-sm">
                                <Badge
                                  variant={
                                    student.enrollmentSource === 'live_registration'
                                      ? 'secondary'
                                      : 'success'
                                  }
                                >
                                  {student.enrollmentStatusLabel}
                                </Badge>
                              </td>
                              <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums text-light-on-surface">
                                <span className="block">
                                  {stats.pct}% ({stats.attended}/{stats.total})
                                </span>
                                <span
                                  className={`font-label text-label-sm ${
                                    attEligibility.status === 'barred'
                                      ? 'text-light-error'
                                      : attEligibility.status === 'warning'
                                        ? 'text-warning'
                                        : 'text-success'
                                  }`}
                                >
                                  {attEligibility.labelAr}
                                </span>
                              </td>
                              <td className="px-gutter-md py-gutter-sm">
                                <div className="flex items-center gap-gutter-xs">
                                  <Badge
                                    variant={
                                      isPresent ? 'success' : isExcused ? 'warning' : 'error'
                                    }
                                  >
                                    {isPresent ? 'حاضر' : isExcused ? 'غائب بعذر' : 'غائب'}
                                  </Badge>
                                  {!isPresent && (
                                    <button
                                      type="button"
                                      onClick={() => toggleStudentExcused(student.studentId)}
                                      className={`px-2 py-1 rounded border font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                                        isExcused
                                          ? 'border-warning bg-warning-container/40 text-on-warning-container'
                                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface'
                                      }`}
                                    >
                                      {isExcused ? 'إلغاء العذر' : 'احتساب بعذر'}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-gutter-md py-gutter-sm min-w-[180px]">
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={studentNotes[student.studentId] || ''}
                                  onChange={(e) =>
                                    setStudentNotes((prev) => ({
                                      ...prev,
                                      [student.studentId]: e.target.value,
                                    }))
                                  }
                                  placeholder="إذن، تأخر، أو ملاحظة..."
                                  aria-label={`ملاحظة حضور ${student.studentName}`}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                                />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </form>
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}
