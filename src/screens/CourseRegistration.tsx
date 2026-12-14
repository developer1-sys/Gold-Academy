import { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import {
  WeeklyCourseScheduleGrid,
  mapOfferedCourseToWeeklyItem,
} from '../components/WeeklyCourseScheduleGrid';
import { usePortal } from '../context/PortalContext';
import { schedulesOverlap } from '../data/lifecycleGovernance';
import { OfferedCourse, PortalRole, ScreenId } from '../types/portal';
import { getEffectiveInstructors, getMultiGroupCourseCodes } from '../utils/courseSchedule';

type FilterMode = 'all' | 'multi_group' | 'selected' | 'co_taught';

const GROUP_ACCENT_STYLES = [
  'bg-light-primary/10 text-light-primary border-light-primary/30',
  'bg-light-secondary/10 text-light-secondary border-light-secondary/30',
  'bg-light-tertiary/10 text-light-tertiary border-light-tertiary/30',
];

const ARABIC_GROUP_ORDINALS = [
  'المجموعة الأولى',
  'المجموعة الثانية',
  'المجموعة الثالثة',
  'المجموعة الرابعة',
];

function getGroupStyle(groupIndex: number): string {
  return GROUP_ACCENT_STYLES[groupIndex % GROUP_ACCENT_STYLES.length];
}

function getGroupOrdinalLabel(groupIndex: number, groupCode?: string): string {
  const ordinal = ARABIC_GROUP_ORDINALS[groupIndex] || `المجموعة ${groupIndex + 1}`;
  return groupCode ? `${ordinal} (${groupCode})` : ordinal;
}

export function CourseRegistration() {
  const {
    offeredCourses,
    approvedSemesterSchedule,
    toggleCourseSelection,
    switchCourseGroup,
    registrationConfirmed,
    confirmRegistration,
    isEnrollmentCalendarWindowOpen,
    setPrintDocKey,
    setPrintStudentId,
    navigate,
  } = usePortal();

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showWeeklyGrid, setShowWeeklyGrid] = useState(true);
  const [weeklyGridScope, setWeeklyGridScope] = useState<'selected' | 'all'>('selected');

  const selectedCourses = offeredCourses.filter((c) => c.selected);
  const totalCredits = selectedCourses.reduce((sum, c) => sum + c.credits, 0);
  const multiGroupCodes = getMultiGroupCourseCodes(offeredCourses);

  let hasIntraConflict = false;
  for (let i = 0; i < selectedCourses.length; i += 1) {
    for (let j = i + 1; j < selectedCourses.length; j += 1) {
      if (schedulesOverlap(selectedCourses[i].schedule, selectedCourses[j].schedule)) {
        hasIntraConflict = true;
      }
    }
  }

  const courseGroups = useMemo(() => {
    const groupedMap = new Map<string, OfferedCourse[]>();
    offeredCourses.forEach((course) => {
      const existing = groupedMap.get(course.code);
      if (existing) {
        existing.push(course);
      } else {
        groupedMap.set(course.code, [course]);
      }
    });

    const normalizedQuery = searchQuery.trim().toLowerCase();

    return Array.from(groupedMap.entries())
      .map(([code, sections]) => ({
        code,
        title: sections[0]?.name || '',
        credits: sections[0]?.credits || 0,
        sections,
        isMultiGroup: multiGroupCodes.has(code) || sections.length > 1,
      }))
      .filter((group) => {
        if (filterMode === 'multi_group' && !group.isMultiGroup) return false;
        if (filterMode === 'selected' && !group.sections.some((s) => s.selected)) return false;
        if (
          filterMode === 'co_taught' &&
          !group.sections.some((s) => getEffectiveInstructors(s).length > 1)
        ) {
          return false;
        }
        if (!normalizedQuery) return true;

        const matchesHeader =
          group.code.toLowerCase().includes(normalizedQuery) ||
          group.title.toLowerCase().includes(normalizedQuery);
        if (matchesHeader) return true;

        return group.sections.some((section) => {
          const instructors = getEffectiveInstructors(section);
          return (
            (section.groupCode || '').toLowerCase().includes(normalizedQuery) ||
            section.instructor.toLowerCase().includes(normalizedQuery) ||
            section.room.toLowerCase().includes(normalizedQuery) ||
            instructors.some(
              (inst) =>
                inst.instructorName.toLowerCase().includes(normalizedQuery) ||
                (inst.roleLabel || '').toLowerCase().includes(normalizedQuery),
            )
          );
        });
      });
  }, [offeredCourses, multiGroupCodes, filterMode, searchQuery]);

  const multiGroupCourseCount = useMemo(
    () => multiGroupCodes.size,
    [multiGroupCodes],
  );
  const coTaughtCourseCount = useMemo(() => {
    const codes = new Set<string>();
    offeredCourses.forEach((c) => {
      if (getEffectiveInstructors(c).length > 1) {
        codes.add(c.code);
      }
    });
    return codes.size;
  }, [offeredCourses]);

  const getSectionEvaluation = (course: OfferedCourse) => {
    const courseKey =
      course.id || (course.groupCode ? `${course.code}::${course.groupCode}` : course.code);
    const sameCourseOtherGroup = !course.selected
      ? selectedCourses.find(
          (sel) => sel.code === course.code && (sel.id || sel.code) !== courseKey,
        )
      : undefined;
    const conflictingCourse = !course.selected
      ? selectedCourses.find(
          (sel) =>
            sel.code !== course.code &&
            schedulesOverlap(sel.schedule, course.schedule),
        )
      : undefined;
    const adjustedCredits = sameCourseOtherGroup
      ? totalCredits - sameCourseOtherGroup.credits + course.credits
      : totalCredits + course.credits;
    const exceedsMaxCredits = !course.selected && adjustedCredits > 12;
    const calendarClosedBlock = !course.selected && !isEnrollmentCalendarWindowOpen;

    const scheduleEntry =
      approvedSemesterSchedule.find((s) => (s.id || s.code) === courseKey) ??
      approvedSemesterSchedule.find(
        (s) =>
          s.code === course.code &&
          (!course.groupCode || s.groupCode === course.groupCode),
      );
    const maxSeats = scheduleEntry?.maxSeats ?? 25;
    const baseEnrolled = scheduleEntry?.baseEnrolled ?? 0;
    const isFull = !course.selected && scheduleEntry ? baseEnrolled >= maxSeats : false;

    const canSelectDirect =
      course.selected ||
      (course.prereqMet &&
        !sameCourseOtherGroup &&
        !conflictingCourse &&
        !exceedsMaxCredits &&
        !calendarClosedBlock &&
        !isFull);

    const canSwitchGroup =
      !course.selected &&
      Boolean(sameCourseOtherGroup) &&
      course.prereqMet &&
      !conflictingCourse &&
      !exceedsMaxCredits &&
      !calendarClosedBlock &&
      !isFull;

    return {
      courseKey,
      sameCourseOtherGroup,
      conflictingCourse,
      exceedsMaxCredits,
      calendarClosedBlock,
      isFull,
      maxSeats,
      baseEnrolled,
      canSelectDirect,
      canSwitchGroup,
    };
  };

  const renderFacultyList = (course: OfferedCourse) => {
    const instructors = getEffectiveInstructors(course);
    if (instructors.length <= 1) {
      const single = instructors[0];
      return (
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            أستاذ المقرر المكلف
          </span>
          <div className="flex items-center gap-gutter-xs text-light-on-surface">
            <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
              person
            </span>
            <span className="font-body text-body-md font-medium">
              {single?.instructorName || course.instructor}
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-1.5">
        <span className="font-label text-label-sm text-light-on-surface-variant">
          فريق التدريس والتقييم المشترك ({instructors.length} أساتذة)
        </span>
        <ul className="flex flex-col gap-1">
          {instructors.map((inst, instIdx) => (
            <li
              key={`${course.id || course.code}-${inst.instructorName}-${instIdx}`}
              className="flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm bg-light-surface-container-low/70 px-gutter-sm py-1 rounded border border-light-outline-variant/60"
            >
              <div className="flex items-center gap-gutter-xs min-w-0">
                <span className="material-symbols-outlined text-[16px] text-light-secondary shrink-0" aria-hidden="true">
                  person
                </span>
                <span className="font-body text-body-sm font-medium text-light-on-surface">
                  {inst.instructorName}
                </span>
                {inst.roleLabel && (
                  <>
                    <span className="text-light-on-surface-variant" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-body text-body-xs text-light-on-surface-variant">
                      {inst.roleLabel}
                    </span>
                  </>
                )}
              </div>
              <span className="font-mono text-mono-sm text-light-primary tabular-nums whitespace-nowrap shrink-0">
                {inst.evaluationWeight}% من التقييم
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="التسجيل وتنزيل المواد الدراسية"
      subtitle="مدرسة العلوم التطبيقية والهندسية — قسم هندسة البرمجيات (ماجستير)"
    >
      {/* Regulation 501 Credit Limits & Advisor Approval Banner */}
      <section
        aria-label="ضوابط التسجيل وفق اللائحة 501"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-center"
      >
        <div className="flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-light-primary text-[24px]" aria-hidden="true">
            rule
          </span>
          <div>
            <p className="font-label text-label-md text-light-on-surface">
              النصاب الفصلي ومنع التعارض (المادة 12)
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              6–12 ساعة معتمدة · {isEnrollmentCalendarWindowOpen ? 'بوابة التقويم مفتوحة' : 'بوابة التقويم مغلقة'} ·{' '}
              {hasIntraConflict ? 'يوجد تعارض زمني' : '0 تعارضات زمنية'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              الساعات المختارة
            </p>
            <p className="font-mono text-title-lg text-light-primary tabular-nums">
              <span>{totalCredits}</span> / 12 ساعة
            </p>
          </div>
          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">اعتماد المشرف</p>
            {registrationConfirmed ? (
              <Badge variant="success">تم الإرسال للمشرف</Badge>
            ) : (
              <Badge variant="warning">بانتظار التأكيد</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-start md:justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={() => confirmRegistration(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-lg">حفظ كمسودة</span>
          </button>
          <button
            type="button"
            disabled={!isEnrollmentCalendarWindowOpen || hasIntraConflict || totalCredits < 6 || totalCredits > 12}
            onClick={() => confirmRegistration(false)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="font-label text-label-lg">اعتماد وتأكيد التسجيل</span>
          </button>
        </div>
      </section>

      {/* Weekly Timetable Preview */}
      <section aria-label="عرض الجدول الأسبوعي للكورسات" className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              الجدول الأسبوعي للكورسات
            </h2>
            <button
              type="button"
              onClick={() => setShowWeeklyGrid((prev) => !prev)}
              className="px-3 py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-sm whitespace-nowrap shrink-0"
            >
              {showWeeklyGrid ? 'إخفاء الشبكة' : 'إظهار الشبكة الأسبوعية'}
            </button>
          </div>

          {showWeeklyGrid && (
            <div className="inline-flex items-center gap-1 p-1 bg-light-surface-container-low rounded-md border border-light-outline-variant">
              <button
                type="button"
                onClick={() => setWeeklyGridScope('selected')}
                className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                  weeklyGridScope === 'selected'
                    ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                المختارة في جدولي ({selectedCourses.length})
              </button>
              <button
                type="button"
                onClick={() => setWeeklyGridScope('all')}
                className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                  weeklyGridScope === 'all'
                    ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                كل الشعب المطروحة ({offeredCourses.length})
              </button>
            </div>
          )}
        </div>

        {showWeeklyGrid && (
          <WeeklyCourseScheduleGrid
            items={(weeklyGridScope === 'selected' ? selectedCourses : offeredCourses).map(
              (course) => {
                const ev = getSectionEvaluation(course);
                const statusNote = course.selected
                  ? 'مختار'
                  : ev.conflictingCourse
                    ? `تعارض: ${ev.conflictingCourse.code}`
                    : ev.canSwitchGroup
                      ? 'متاح للتبديل'
                      : !course.prereqMet
                        ? 'متطلب سابق'
                        : undefined;
                return mapOfferedCourseToWeeklyItem(course, {
                  hasConflict: Boolean(ev.conflictingCourse),
                  statusNote,
                });
              },
            )}
            multiGroupCodes={multiGroupCodes}
            emptyMessage="اختر مقرراً أو أكثر من القائمة أدناه ليظهر فوراً في الجدول الأسبوعي."
            caption={
              weeklyGridScope === 'selected'
                ? 'معاينة جدولك الأسبوعي الفوري (انقر على أي مقرر لإلغائه أو تعديله)'
                : 'جميع المجموعات والشعب المطروحة في القسم (انقر على أي شعبة لاختيارها أو التبديل إليها)'
            }
            onItemClick={(item) => {
              const targetCourse = offeredCourses.find(
                (c) => (c.id || c.code) === item.id,
              );
              if (!targetCourse) return;
              const ev = getSectionEvaluation(targetCourse);
              if (targetCourse.selected || ev.canSelectDirect) {
                toggleCourseSelection(ev.courseKey);
              } else if (ev.canSwitchGroup) {
                switchCourseGroup(ev.courseKey);
              }
            }}
          />
        )}
      </section>

      {/* Available Courses Section */}
      <section aria-label="المقررات المطروحة للتسجيل" className="flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              المقررات والمجموعات الدراسية المطروحة
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تُعرض مجموعات المقرر الواحد مع الأستاذ المكلّف لكل مجموعة؛ ويمكنك اختيار مجموعة واحدة أو التبديل بينها مباشرةً.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPrintStudentId('LA-2025-1042');
              setPrintDocKey('registration');
              navigate(ScreenId.PrintingPdfViewer);
            }}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              picture_as_pdf
            </span>
            <span className="font-label text-label-md">تصدير استمارة التسجيل PDF</span>
          </button>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-light-surface-container-low rounded-md">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                filterMode === 'all'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              جميع المقررات
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('multi_group')}
              className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                filterMode === 'multi_group'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              متعددة المجموعات ({multiGroupCourseCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('co_taught')}
              className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                filterMode === 'co_taught'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              التدريس المشترك ({coTaughtCourseCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('selected')}
              className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                filterMode === 'selected'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              المقررات المختارة ({selectedCourses.length})
            </button>
          </div>

          <div className="relative w-full lg:w-80">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برمز المقرر، اسم المادة، أو الأستاذ..."
              aria-label="بحث في المقررات والأساتذة"
              className="w-full pr-9 pl-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-light-primary"
            />
          </div>
        </div>

        {/* Course & Group List */}
        {courseGroups.length === 0 ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant" aria-hidden="true">
              search_off
            </span>
            <p className="font-title text-title-md text-light-on-surface">
              لا توجد مقررات مطابقة لخيارات البحث أو التصفية الحالية
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              جرّب مسح نص البحث أو اختيار عرض جميع المقررات المطروحة.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setSearchQuery('');
              }}
              className="mt-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              إعادة ضبط البحث والفلترة
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {courseGroups.map((group) => {
              const selectedSection = group.sections.find((s) => s.selected);
              const selectedInstructorSummary = selectedSection
                ? getEffectiveInstructors(selectedSection)
                    .map((inst) => inst.instructorName)
                    .join(' + ')
                : '';

              if (group.isMultiGroup) {
                return (
                  <article
                    key={group.code}
                    aria-label={`مجموعات مقرر ${group.code}`}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
                  >
                    {/* Unified Course Header Strip */}
                    <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <span className="font-mono text-title-md font-bold text-light-primary tabular-nums">
                            {group.code}
                          </span>
                          <span className="text-light-on-surface-variant" aria-hidden="true">
                            ·
                          </span>
                          <h3 className="font-headline text-title-md text-light-on-surface">
                            {group.title}
                          </h3>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {group.credits} ساعات معتمدة · {group.sections.length} مجموعات بأساتذة مختلفين · اختيار مجموعة واحدة فقط
                        </p>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0">
                        {selectedSection ? (
                          <Badge variant="success">
                            مختارة: {selectedSection.groupCode || 'الشعبة'} ({selectedInstructorSummary})
                          </Badge>
                        ) : (
                          <Badge variant="secondary">
                            {group.sections.length} مجموعات متاحة للمقارنة
                          </Badge>
                        )}
                      </div>
                    </header>

                    {/* Distinct Group Rows */}
                    <div className="divide-y divide-light-outline-variant">
                      {group.sections.map((section, idx) => {
                        const ev = getSectionEvaluation(section);
                        const groupStyle = getGroupStyle(idx);
                        const groupLabel = getGroupOrdinalLabel(idx, section.groupCode);

                        return (
                          <div
                            key={`${ev.courseKey}-${idx}`}
                            aria-selected={section.selected}
                            className={`px-gutter-lg py-gutter-md grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-center transition-colors duration-state-change ${
                              section.selected
                                ? 'bg-light-primary/[0.06]'
                                : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low/50'
                            }`}
                          >
                            {/* Column 1: Distinct Group Identifier */}
                            <div className="lg:col-span-3 flex items-center gap-gutter-sm">
                              <div
                                className={`w-12 h-11 rounded border flex flex-col items-center justify-center shrink-0 font-mono tabular-nums ${groupStyle}`}
                              >
                                <span className="text-title-sm font-bold leading-none">
                                  {section.groupCode || `G${idx + 1}`}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="font-label text-label-lg text-light-on-surface">
                                  {groupLabel}
                                </p>
                                <p className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                                  {section.schedule} · {section.room}
                                </p>
                                <p className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                                  المقاعد المسجلة: {ev.baseEnrolled} / {ev.maxSeats}
                                </p>
                              </div>
                            </div>

                            {/* Column 2: Assigned Faculty for this Group */}
                            <div className="lg:col-span-5">{renderFacultyList(section)}</div>

                            {/* Column 3: Eligibility Status */}
                            <div className="lg:col-span-2 flex flex-wrap lg:justify-center">
                              {section.selected ? (
                                <Badge variant="success">المجموعة المختارة</Badge>
                              ) : !section.prereqMet ? (
                                <Badge variant="error">{section.prereqNote}</Badge>
                              ) : ev.conflictingCourse ? (
                                <Badge variant="error">
                                  تعارض زمني مع {ev.conflictingCourse.code}
                                </Badge>
                              ) : ev.isFull ? (
                                <Badge variant="error">شعبة ممتلئة</Badge>
                              ) : ev.exceedsMaxCredits ? (
                                <Badge variant="warning">يتجاوز سقف 12 ساعة</Badge>
                              ) : ev.sameCourseOtherGroup ? (
                                <Badge variant="secondary">مجموعة بديلة متاحة</Badge>
                              ) : (
                                <Badge variant="success">{section.prereqNote}</Badge>
                              )}
                            </div>

                            {/* Column 4: Selection / Direct Group Switch Action */}
                            <div className="lg:col-span-2 flex lg:justify-end">
                              {section.selected ? (
                                <button
                                  type="button"
                                  onClick={() => toggleCourseSelection(ev.courseKey)}
                                  className="w-full lg:w-auto px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error/10 font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change"
                                >
                                  إلغاء الاختيار
                                </button>
                              ) : ev.canSwitchGroup ? (
                                <button
                                  type="button"
                                  onClick={() => switchCourseGroup(ev.courseKey)}
                                  className="w-full lg:w-auto px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-primary bg-light-surface-container-lowest text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change"
                                >
                                  التبديل إلى {section.groupCode || `G${idx + 1}`}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!ev.canSelectDirect}
                                  onClick={() => toggleCourseSelection(ev.courseKey)}
                                  title={
                                    ev.conflictingCourse
                                      ? `تعارض زمني مع ${ev.conflictingCourse.code} (${ev.conflictingCourse.schedule})`
                                      : ev.exceedsMaxCredits
                                        ? 'تجاوز الحد الأقصى للنصاب (12 ساعة)'
                                        : ev.calendarClosedBlock
                                          ? 'بوابة التسجيل مغلقة في التقويم الأكاديمي'
                                          : ev.isFull
                                            ? 'الشعبة ممتلئة'
                                            : !section.prereqMet
                                              ? section.prereqNote
                                              : undefined
                                  }
                                  className="w-full lg:w-auto px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  اختيار {section.groupCode || `المجموعة`}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              }

              // Single-group course card
              const section = group.sections[0];
              if (!section) return null;
              const ev = getSectionEvaluation(section);

              return (
                <article
                  key={ev.courseKey}
                  aria-selected={section.selected}
                  className={`border border-light-outline-variant rounded-md px-gutter-lg py-gutter-md grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-center transition-colors duration-state-change ${
                    section.selected
                      ? 'bg-light-primary/[0.06]'
                      : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low/50'
                  }`}
                >
                  {/* Column 1: Course Info */}
                  <div className="lg:col-span-3 flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <span className="font-mono text-title-md font-bold text-light-primary tabular-nums">
                        {section.code}
                      </span>
                      <span className="text-light-on-surface-variant" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                        {section.credits} ساعات
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface">
                      {section.name}
                    </h3>
                    <p className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                      {section.schedule} · {section.room} · المقاعد: {ev.baseEnrolled} / {ev.maxSeats}
                    </p>
                  </div>

                  {/* Column 2: Assigned Faculty */}
                  <div className="lg:col-span-5">{renderFacultyList(section)}</div>

                  {/* Column 3: Status */}
                  <div className="lg:col-span-2 flex flex-wrap lg:justify-center">
                    {section.selected ? (
                      <Badge variant="success">مختار في الجدول</Badge>
                    ) : !section.prereqMet ? (
                      <Badge variant="error">{section.prereqNote}</Badge>
                    ) : ev.conflictingCourse ? (
                      <Badge variant="error">تعارض زمني مع {ev.conflictingCourse.code}</Badge>
                    ) : ev.isFull ? (
                      <Badge variant="error">شعبة ممتلئة</Badge>
                    ) : ev.exceedsMaxCredits ? (
                      <Badge variant="warning">يتجاوز سقف 12 ساعة</Badge>
                    ) : (
                      <Badge variant="success">{section.prereqNote}</Badge>
                    )}
                  </div>

                  {/* Column 4: Toggle Action */}
                  <div className="lg:col-span-2 flex lg:justify-end">
                    <button
                      type="button"
                      disabled={!section.selected && !ev.canSelectDirect}
                      onClick={() => toggleCourseSelection(ev.courseKey)}
                      title={
                        ev.conflictingCourse
                          ? `تعارض زمني مع ${ev.conflictingCourse.code} (${ev.conflictingCourse.schedule})`
                          : ev.exceedsMaxCredits
                            ? 'تجاوز الحد الأقصى للنصاب (12 ساعة)'
                            : ev.calendarClosedBlock
                              ? 'بوابة التسجيل مغلقة في التقويم الأكاديمي'
                              : ev.isFull
                                ? 'الشعبة ممتلئة'
                                : !section.prereqMet
                                  ? section.prereqNote
                                  : undefined
                      }
                      className={`w-full lg:w-auto px-gutter-md py-gutter-xs min-h-[40px] rounded font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed ${
                        section.selected
                          ? 'border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error/10'
                          : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                      }`}
                    >
                      {section.selected ? 'إلغاء الاختيار' : 'اختيار المقرر'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
