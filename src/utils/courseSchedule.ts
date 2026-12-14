import {
  ApprovedScheduleEntry,
  CourseGroupRosterStudent,
  CourseInstructorAssignment,
  OfferedCourse,
  StudentCourseEnrollmentRequest,
} from '../types/portal';

export function buildScheduleEntryId(code: string, groupCode?: string): string {
  const cleanCode = code.trim().toUpperCase();
  const cleanGroup = (groupCode || '').trim().toUpperCase();
  return cleanGroup ? `${cleanCode}::${cleanGroup}` : cleanCode;
}

export function getEffectiveInstructors(item: {
  instructor: string;
  instructors?: CourseInstructorAssignment[];
}): CourseInstructorAssignment[] {
  if (item.instructors && item.instructors.length > 0) {
    return item.instructors;
  }
  return [
    {
      instructorName: item.instructor,
      evaluationWeight: 100,
    },
  ];
}

export function formatInstructorsSummary(item: {
  instructor: string;
  instructors?: CourseInstructorAssignment[];
}): string {
  const list = getEffectiveInstructors(item);
  if (list.length <= 1) {
    return list[0]?.instructorName || item.instructor;
  }
  return list
    .map((inst) => `${inst.instructorName} (${inst.evaluationWeight}%)`)
    .join(' + ');
}

export function getMultiGroupCourseCodes(
  entries: Array<{ code: string; groupCode?: string }>,
): Set<string> {
  const counts = new Map<string, number>();
  entries.forEach((entry) => {
    const key = entry.code.trim().toUpperCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const multi = new Set<string>();
  counts.forEach((count, code) => {
    if (count > 1) {
      multi.add(code);
    }
  });
  return multi;
}

export function validateInstructorAssignments(
  assignments: CourseInstructorAssignment[],
): { valid: boolean; error?: string; totalWeight: number } {
  if (assignments.length === 0) {
    return { valid: false, error: 'يجب تحديد أستاذ واحد على الأقل للمقرر.', totalWeight: 0 };
  }
  for (const item of assignments) {
    if (!item.instructorName.trim()) {
      return { valid: false, error: 'يرجى اختيار أو كتابة اسم كل أستاذ مشارك.', totalWeight: 0 };
    }
    if (!Number.isFinite(item.evaluationWeight) || item.evaluationWeight <= 0 || item.evaluationWeight > 100) {
      return {
        valid: false,
        error: `نسبة التقييم للأستاذ (${item.instructorName}) يجب أن تكون بين 1% و100%.`,
        totalWeight: 0,
      };
    }
  }
  const seenNames = new Set<string>();
  for (const item of assignments) {
    const norm = item.instructorName.trim();
    if (seenNames.has(norm)) {
      return {
        valid: false,
        error: `تم تكرار الأستاذ (${norm}) داخل نفس المجموعة.`,
        totalWeight: 0,
      };
    }
    seenNames.add(norm);
  }
  const totalWeight = assignments.reduce((sum, item) => sum + item.evaluationWeight, 0);
  if (totalWeight !== 100) {
    return {
      valid: false,
      error: `مجموع نسب التقييم للأستاذة يجب أن يساوي 100% (المجموع الحالي: ${totalWeight}%).`,
      totalWeight,
    };
  }
  return { valid: true, totalWeight };
}

export function calculateWeightedEvaluationScore(
  instructorScores: number[],
  assignments: CourseInstructorAssignment[],
): number {
  const totalWeight = assignments.reduce((sum, item) => sum + item.evaluationWeight, 0) || 100;
  const weighted = assignments.reduce((sum, item, idx) => {
    const raw = Math.min(100, Math.max(0, Number(instructorScores[idx] ?? 0)));
    return sum + (raw * item.evaluationWeight) / totalWeight;
  }, 0);
  return Math.round(weighted);
}

export function resolveCourseGroupRoster(params: {
  section: ApprovedScheduleEntry;
  offeredCourses: OfferedCourse[];
  registrationConfirmed: boolean;
  studentEnrollmentQueue: StudentCourseEnrollmentRequest[];
  baselineRosterBySection: Record<
    string,
    Array<{ studentId: string; studentName: string; programName: string }>
  >;
}): CourseGroupRosterStudent[] {
  const {
    section,
    offeredCourses,
    registrationConfirmed,
    studentEnrollmentQueue,
    baselineRosterBySection,
  } = params;

  const sectionId = section.id || buildScheduleEntryId(section.code, section.groupCode);
  const byStudentId = new Map<string, CourseGroupRosterStudent>();

  // 1. Live primary student registration (LA-2025-1042) strictly driven by offeredCourses group selection
  const livePrimaryCourse = offeredCourses.find((oc) => {
    if (!oc.selected) return false;
    const ocSectionId = oc.id || buildScheduleEntryId(oc.code, oc.groupCode);
    if (ocSectionId === sectionId) return true;
    return (
      oc.code.trim().toUpperCase() === section.code.trim().toUpperCase() &&
      (oc.groupCode || '').trim().toUpperCase() === (section.groupCode || '').trim().toUpperCase()
    );
  });

  if (livePrimaryCourse) {
    const primaryReq = studentEnrollmentQueue.find((r) => r.studentId === 'LA-2025-1042');
    const deptStatus = primaryReq?.deptStatus;
    const statusLabel =
      deptStatus === 'approved'
        ? 'معتمد من القسم'
        : deptStatus === 'returned'
          ? 'مُعاد للمراجعة'
          : registrationConfirmed
            ? 'مؤكد من الطالب'
            : 'مسجل بالتنزيل النشط';
    byStudentId.set('LA-2025-1042', {
      studentId: 'LA-2025-1042',
      studentName: primaryReq?.studentName || 'أحمد محمد السنوسي',
      programName: primaryReq?.programName || section.programName,
      enrollmentSource: 'live_registration',
      enrollmentStatusLabel: statusLabel,
    });
  }

  // 2. Live enrollment queue students (excluding LA-2025-1042, handled dynamically above)
  studentEnrollmentQueue.forEach((req) => {
    if (req.studentId === 'LA-2025-1042' || byStudentId.has(req.studentId)) return;
    const matched = req.courses.some((slot) => {
      if (slot.code.trim().toUpperCase() !== section.code.trim().toUpperCase()) return false;
      const sectionGroup = (section.groupCode || '').trim().toUpperCase();
      if (!sectionGroup) return true;
      const slotGroup = (slot.groupCode || 'G1').trim().toUpperCase();
      return slotGroup === sectionGroup;
    });
    if (!matched) return;
    byStudentId.set(req.studentId, {
      studentId: req.studentId,
      studentName: req.studentName,
      programName: req.programName,
      enrollmentSource: 'enrollment_queue',
      enrollmentStatusLabel:
        req.deptStatus === 'approved'
          ? 'معتمد من القسم'
          : req.deptStatus === 'returned'
            ? 'مُعاد للمراجعة'
            : 'قيد اعتماد القسم',
    });
  });

  // 3. Section-specific baseline enrolled students (excluding LA-2025-1042 so live selection controls them)
  const baseline = baselineRosterBySection[sectionId] || [];
  baseline.forEach((student) => {
    if (student.studentId === 'LA-2025-1042' || byStudentId.has(student.studentId)) return;
    byStudentId.set(student.studentId, {
      studentId: student.studentId,
      studentName: student.studentName,
      programName: student.programName,
      enrollmentSource: 'section_roster',
      enrollmentStatusLabel: 'قيد مفعّل بالمجموعة',
    });
  });

  return Array.from(byStudentId.values());
}

export const REGULATION_501_MIN_ATTENDANCE_PCT = 75;
export const REGULATION_501_WARNING_ATTENDANCE_PCT = 85;

export interface StudentAttendanceEligibility {
  sectionId: string;
  studentId: string;
  totalSessions: number;
  attendedSessions: number;
  excusedSessions: number;
  unexcusedAbsences: number;
  attendancePct: number;
  status: 'eligible' | 'warning' | 'barred';
  examEligible: boolean;
  labelAr: string;
}

export function evaluateStudentAttendanceEligibility(params: {
  sectionId: string;
  studentId: string;
  sessions: Array<{
    sectionId: string;
    courseCode?: string;
    rosterStudentIds: string[];
    presentStudentIds: string[];
    excusedStudentIds: string[];
  }>;
  minAttendancePct?: number;
}): StudentAttendanceEligibility {
  const {
    sectionId,
    studentId,
    sessions,
    minAttendancePct = REGULATION_501_MIN_ATTENDANCE_PCT,
  } = params;
  const normalizedTarget = sectionId.trim().toUpperCase();
  const baseCourse = normalizedTarget.split('::')[0];

  const matching = sessions.filter((s) => {
    const sessSection = s.sectionId.trim().toUpperCase();
    const isSameSection =
      sessSection === normalizedTarget ||
      (!normalizedTarget.includes('::') && (s.courseCode || '').trim().toUpperCase() === baseCourse);
    return isSameSection && s.rosterStudentIds.includes(studentId);
  });

  if (matching.length === 0) {
    return {
      sectionId,
      studentId,
      totalSessions: 0,
      attendedSessions: 0,
      excusedSessions: 0,
      unexcusedAbsences: 0,
      attendancePct: 100,
      status: 'eligible',
      examEligible: true,
      labelAr: 'مستوفٍ للامتحان النهائي',
    };
  }

  let attended = 0;
  let excused = 0;
  matching.forEach((s) => {
    if (s.presentStudentIds.includes(studentId)) {
      attended += 1;
    } else if (s.excusedStudentIds.includes(studentId)) {
      excused += 1;
    }
  });

  const totalSessions = matching.length;
  const unexcusedAbsences = Math.max(0, totalSessions - attended - excused);
  // Excused absences do not penalize unexcused attendance threshold
  const effectivePresent = attended + excused;
  const attendancePct = Math.round((effectivePresent / totalSessions) * 100);

  if (attendancePct < minAttendancePct) {
    return {
      sectionId,
      studentId,
      totalSessions,
      attendedSessions: attended,
      excusedSessions: excused,
      unexcusedAbsences,
      attendancePct,
      status: 'barred',
      examEligible: false,
      labelAr: `محروم من النهائي (حضور ${attendancePct}% < ${minAttendancePct}%)`,
    };
  }
  if (attendancePct < REGULATION_501_WARNING_ATTENDANCE_PCT) {
    return {
      sectionId,
      studentId,
      totalSessions,
      attendedSessions: attended,
      excusedSessions: excused,
      unexcusedAbsences,
      attendancePct,
      status: 'warning',
      examEligible: true,
      labelAr: `إنذار غياب (${attendancePct}%)`,
    };
  }
  return {
    sectionId,
    studentId,
    totalSessions,
    attendedSessions: attended,
    excusedSessions: excused,
    unexcusedAbsences,
    attendancePct,
    status: 'eligible',
    examEligible: true,
    labelAr: `مستوفٍ للامتحان (${attendancePct}%)`,
  };
}


