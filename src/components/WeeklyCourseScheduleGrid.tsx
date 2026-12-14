import React, { useMemo } from 'react';
import {
  ApprovedScheduleEntry,
  CourseInstructorAssignment,
  OfferedCourse,
} from '../types/portal';
import { getEffectiveInstructors } from '../utils/courseSchedule';

export const ACADEMIC_WEEK_DAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
] as const;

export interface WeeklyScheduleItem {
  id: string;
  code: string;
  groupCode?: string;
  name: string;
  credits?: number;
  daySlot: string;
  timeRange: string;
  startTimeKey: string;
  room: string;
  instructor: string;
  instructors?: CourseInstructorAssignment[];
  programName?: string;
  selected?: boolean;
  hasConflict?: boolean;
  statusNote?: string;
  occupancyLabel?: string;
  isMedicalOrFieldTraining?: boolean;
}

function normalizeDayName(rawDay: string): string {
  const cleaned = rawDay.trim();
  if (cleaned === 'الاثنين') return 'الإثنين';
  if (cleaned === 'الاحد') return 'الأحد';
  if (cleaned === 'الاربعاء') return 'الأربعاء';
  return cleaned;
}

function extractStartTime(text: string): string {
  const match = text.match(/(\d{1,2}:\d{2})/);
  if (!match) return '16:00';
  const [h, m] = match[1].split(':');
  return `${h.padStart(2, '0')}:${m}`;
}

function addHoursToTime(timeStr: string, hoursToAdd = 2): string {
  const [hStr, mStr] = timeStr.split(':');
  const hour = Number.parseInt(hStr, 10);
  if (!Number.isFinite(hour)) return timeStr;
  const endHour = (hour + hoursToAdd) % 24;
  return `${String(endHour).padStart(2, '0')}:${mStr || '00'}`;
}

export function parseScheduleString(schedule: string): {
  daySlot: string;
  startTimeKey: string;
  timeRange: string;
} {
  const normalized = schedule.replace('–', '-').trim();
  const matchedDay =
    ACADEMIC_WEEK_DAYS.find((d) => normalizeDayName(normalized).includes(d)) ||
    'الأحد';
  const startTimeKey = extractStartTime(normalized);
  const rangeMatch = normalized.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  const timeRange = rangeMatch
    ? `${rangeMatch[1].padStart(5, '0')} – ${rangeMatch[2].padStart(5, '0')}`
    : `${startTimeKey} – ${addHoursToTime(startTimeKey, 2)}`;

  return {
    daySlot: matchedDay,
    startTimeKey,
    timeRange,
  };
}

export function mapOfferedCourseToWeeklyItem(
  course: OfferedCourse,
  options?: {
    hasConflict?: boolean;
    statusNote?: string;
  },
): WeeklyScheduleItem {
  const parsed = parseScheduleString(course.schedule);
  return {
    id: course.id || `${course.code}${course.groupCode ? `::${course.groupCode}` : ''}`,
    code: course.code,
    groupCode: course.groupCode,
    name: course.name,
    credits: course.credits,
    daySlot: parsed.daySlot,
    timeRange: parsed.timeRange,
    startTimeKey: parsed.startTimeKey,
    room: course.room,
    instructor: course.instructor,
    instructors: course.instructors,
    selected: course.selected,
    hasConflict: options?.hasConflict,
    statusNote: options?.statusNote,
  };
}

export function mapApprovedScheduleToWeeklyItem(
  entry: ApprovedScheduleEntry,
  options?: {
    occupancyLabel?: string;
  },
): WeeklyScheduleItem {
  const daySlot = normalizeDayName(entry.daySlot || parseScheduleString(entry.scheduleLabel).daySlot);
  const startTimeKey = extractStartTime(entry.timeRange || entry.scheduleLabel);
  const timeRange =
    entry.timeRange || `${startTimeKey} – ${addHoursToTime(startTimeKey, 2)}`;

  return {
    id: entry.id || `${entry.code}${entry.groupCode ? `::${entry.groupCode}` : ''}`,
    code: entry.code,
    groupCode: entry.groupCode,
    name: entry.name,
    credits: entry.credits,
    daySlot,
    timeRange,
    startTimeKey,
    room: entry.room,
    instructor: entry.instructor,
    instructors: entry.instructors,
    programName: entry.programName,
    occupancyLabel: options?.occupancyLabel,
    isMedicalOrFieldTraining: entry.isMedicalOrFieldTraining,
  };
}

interface WeeklyCourseScheduleGridProps {
  items: WeeklyScheduleItem[];
  multiGroupCodes?: Set<string>;
  emptyMessage?: string;
  onItemClick?: (item: WeeklyScheduleItem) => void;
  showProgramName?: boolean;
  caption?: string;
}

export function WeeklyCourseScheduleGrid({
  items,
  multiGroupCodes,
  emptyMessage = 'لا توجد مقررات مجدولة للعرض في الشبكة الأسبوعية حالياً.',
  onItemClick,
  showProgramName = false,
  caption = 'توزيع الحصص والمقررات عبر أيام الأسبوع الدراسي (الأحد – الخميس)',
}: WeeklyCourseScheduleGridProps) {
  const { timeSlots, cellMap, totalCredits } = useMemo(() => {
    const slotLabelByStart = new Map<string, string>();
    const map = new Map<string, WeeklyScheduleItem[]>();
    const seenCourseCodes = new Set<string>();
    let creditsSum = 0;

    items.forEach((item) => {
      const startKey = item.startTimeKey || extractStartTime(item.timeRange);
      if (!slotLabelByStart.has(startKey)) {
        slotLabelByStart.set(startKey, item.timeRange);
      }

      const day = normalizeDayName(item.daySlot);
      const cellKey = `${day}::${startKey}`;
      const existing = map.get(cellKey);
      if (existing) {
        existing.push(item);
      } else {
        map.set(cellKey, [item]);
      }

      if (item.credits && !seenCourseCodes.has(item.id)) {
        seenCourseCodes.add(item.id);
        creditsSum += item.credits;
      }
    });

    const sortedSlots = Array.from(slotLabelByStart.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([startKey, label]) => ({ startKey, label }));

    return {
      timeSlots: sortedSlots,
      cellMap: map,
      totalCredits: creditsSum,
    };
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-xs">
        <span
          className="material-symbols-outlined text-[28px] text-light-on-surface-variant"
          aria-hidden="true"
        >
          calendar_view_week
        </span>
        <p className="font-title text-title-md text-light-on-surface">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
      <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs">
          <span
            className="material-symbols-outlined text-[18px] text-light-primary"
            aria-hidden="true"
          >
            calendar_view_week
          </span>
          <span className="font-label text-label-md text-light-on-surface">{caption}</span>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md font-mono text-label-sm text-light-on-surface-variant tabular-nums">
          <span>الأيام: الأحد – الخميس</span>
          <span>الشعب المعروضة: {items.length}</span>
          {totalCredits > 0 && <span>مجموع الساعات: {totalCredits}</span>}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[840px] border-collapse text-right table-fixed">
          <thead className="bg-light-surface-container-low/70 border-b border-light-outline-variant">
            <tr>
              <th
                scope="col"
                className="w-32 px-gutter-sm py-gutter-sm font-label text-label-md text-light-on-surface-variant border-l border-light-outline-variant"
              >
                الفترة الزمنية
              </th>
              {ACADEMIC_WEEK_DAYS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className="px-gutter-sm py-gutter-sm font-headline text-title-sm text-light-on-surface text-center border-l last:border-l-0 border-light-outline-variant"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {timeSlots.map((slot) => (
              <tr key={slot.startKey} className="align-top">
                <th
                  scope="row"
                  className="px-gutter-sm py-gutter-md bg-light-surface-container-low/40 border-l border-light-outline-variant font-mono text-mono-sm text-light-primary tabular-nums text-center align-middle whitespace-nowrap"
                >
                  {slot.label}
                </th>
                {ACADEMIC_WEEK_DAYS.map((day) => {
                  const cellItems = cellMap.get(`${day}::${slot.startKey}`) || [];
                  return (
                    <td
                      key={`${day}-${slot.startKey}`}
                      className="p-2 border-l last:border-l-0 border-light-outline-variant align-top min-h-[96px]"
                    >
                      {cellItems.length === 0 ? (
                        <div className="min-h-[72px] rounded border border-dashed border-light-outline-variant/50 flex items-center justify-center">
                          <span className="font-body text-label-sm text-light-on-surface-variant/50">
                            —
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {cellItems.map((item, itemIdx) => {
                            const showGroup =
                              Boolean(item.groupCode) &&
                              (!multiGroupCodes || multiGroupCodes.has(item.code.trim().toUpperCase()));
                            const instructors = getEffectiveInstructors(item);
                            const cardToneClass = item.hasConflict
                              ? 'border-error bg-error-container/25 hover:bg-error-container/35'
                              : item.selected
                                ? 'border-light-primary bg-light-primary/[0.08] hover:bg-light-primary/[0.12]'
                                : 'border-light-outline-variant bg-light-surface-container-low/80 hover:border-light-primary hover:bg-light-surface-container-low';

                            const innerContent = (
                              <>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-label-md font-bold text-light-primary tabular-nums">
                                    {item.code}
                                    {showGroup && (
                                      <span className="mr-1 text-light-secondary">
                                        · {item.groupCode}
                                      </span>
                                    )}
                                  </span>
                                  {item.credits !== undefined && (
                                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                                      {item.credits}س
                                    </span>
                                  )}
                                </div>

                                <p className="font-body text-body-sm font-medium text-light-on-surface leading-snug">
                                  {item.name}
                                </p>

                                {showProgramName && item.programName && (
                                  <p className="font-body text-label-sm text-light-on-surface-variant">
                                    {item.programName}
                                  </p>
                                )}

                                <div className="font-body text-label-sm text-light-on-surface-variant flex flex-col gap-0.5 pt-0.5 border-t border-light-outline-variant/60">
                                  <span>{item.room}</span>
                                  {instructors.length <= 1 ? (
                                    <span className="text-light-on-surface">
                                      {instructors[0]?.instructorName || item.instructor}
                                    </span>
                                  ) : (
                                    instructors.map((inst, idx) => (
                                      <span
                                        key={`${item.id}-${itemIdx}-inst-${idx}`}
                                        className="text-light-on-surface tabular-nums"
                                      >
                                        {inst.instructorName}{' '}
                                        <span className="font-mono text-light-primary">
                                          ({inst.evaluationWeight}%)
                                        </span>
                                      </span>
                                    ))
                                  )}
                                </div>

                                {(item.occupancyLabel || item.statusNote) && (
                                  <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5 font-mono text-label-sm tabular-nums">
                                    {item.occupancyLabel && (
                                      <span className="text-light-secondary">
                                        {item.occupancyLabel}
                                      </span>
                                    )}
                                    {item.statusNote && (
                                      <span
                                        className={
                                          item.hasConflict ? 'text-error font-semibold' : 'text-light-primary'
                                        }
                                      >
                                        {item.statusNote}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </>
                            );

                            if (onItemClick) {
                              return (
                                <button
                                  key={`${item.id}-${itemIdx}`}
                                  type="button"
                                  onClick={() => onItemClick(item)}
                                  className={`w-full text-right rounded border p-2 flex flex-col gap-1 transition-colors duration-state-change cursor-pointer ${cardToneClass}`}
                                >
                                  {innerContent}
                                </button>
                              );
                            }

                            return (
                              <div
                                key={`${item.id}-${itemIdx}`}
                                className={`w-full text-right rounded border p-2 flex flex-col gap-1 ${cardToneClass}`}
                              >
                                {innerContent}
                              </div>
                            );
                          })}
                        </div>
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
  );
}
