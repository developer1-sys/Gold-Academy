import { TranscriptRecord } from '../types/portal';

export const GPA_INTEGRITY_POLICY = {
  titleAr: 'ضوابط احتساب المعدل العام وحماية السجل الأكاديمي (اللائحة 501)',
  statementAr:
    'المعدل العام يتم احتسابه تلقائياً من واقع سجل الدرجات المعتمدة لآخر محاولات الطالب في المواد الدراسية، ولا يمكن التلاعب به أو تعديله يدوياً.',
  detailAr:
    'تُحتسب النقاط التراكمية حصراً من المحاضر الامتحانية المقفلة والمعتمدة نهائياً لآخر محاولة مسجلة لكل مقرر دراسي، وتُغلق المنظومة أي مسار للتعديل المباشر أو اليدوي على قيمة المعدل.',
  badgeAr: 'احتساب آلي لآخر المحاولات المعتمدة · محمي من التعديل',
  shortNoteAr: 'محتسب تلقائياً من آخر محاولات المواد المعتمدة — غير قابل للتعديل',
  statementEn:
    'The Cumulative GPA is automatically calculated strictly from officially approved course grades based on the student’s most recent attempt per course, and is system-protected against unauthorized manual adjustments or tampering.',
} as const;

/**
 * Converts a percentage grade (0-100) into Regulation 501 4.00-scale grade points.
 * Minimum passing grade in graduate studies under Regulation 501 is 70% (B-).
 */
export function scoreToGradePoints(score: number): number {
  if (!Number.isFinite(score) || score < 70) {
    return 0;
  }
  const points = ((score - 50) / 10) * 0.8 + 0.5;
  return Math.max(0, points);
}

/**
 * Parses Arabic/standard academic term labels (e.g. "خريف 2025", "ربيع 2026")
 * into a comparable chronological integer so the latest course attempt wins.
 */
export function parseAcademicTermOrder(term: string): number {
  const yearMatches = term.match(/\d{4}/g);
  const year = yearMatches ? Number.parseInt(yearMatches[yearMatches.length - 1], 10) : 0;
  let seasonWeight = 0;
  if (term.includes('ربيع') || /spring/i.test(term)) {
    seasonWeight = 1;
  } else if (term.includes('صيف') || /summer/i.test(term)) {
    seasonWeight = 2;
  } else if (term.includes('خريف') || /fall|autumn/i.test(term)) {
    seasonWeight = 3;
  }
  return year * 10 + seasonWeight;
}

/**
 * Only officially approved / sealed grades enter the automatic GPA calculation.
 * Incomplete (IC), withdrawn (W), or pending/unsealed grades are excluded.
 */
export function isOfficialApprovedGrade(record: TranscriptRecord): boolean {
  const letter = (record.letter || '').trim().toUpperCase();
  const status = (record.status || '').trim();
  if (letter === 'IC' || letter === 'W' || letter === 'IP') {
    return false;
  }
  if (
    status.includes('غير مكمل') ||
    status.includes('منسحب') ||
    status.includes('بانتظار') ||
    status.includes('قيد الاعتماد') ||
    status.includes('معلق')
  ) {
    return false;
  }
  return Number.isFinite(record.score) && Number.isFinite(record.credits) && record.credits > 0;
}

export interface LatestAttemptResolution {
  latestRecords: TranscriptRecord[];
  supersededKeys: Set<string>;
  officialRecordsCount: number;
}

export function buildTranscriptRecordKey(record: TranscriptRecord, index: number): string {
  return `${record.term}::${record.code}::${index}`;
}

/**
 * Resolves the most recent official grade attempt for each unique course code.
 */
export function getLatestAttemptTranscriptRecords(
  records: TranscriptRecord[],
): LatestAttemptResolution {
  const latestByCode = new Map<
    string,
    { record: TranscriptRecord; index: number; order: number }
  >();
  let officialRecordsCount = 0;

  records.forEach((record, index) => {
    if (!isOfficialApprovedGrade(record)) {
      return;
    }
    officialRecordsCount += 1;
    const normalizedCode = record.code.trim().toUpperCase();
    const order = parseAcademicTermOrder(record.term);
    const existing = latestByCode.get(normalizedCode);

    if (!existing) {
      latestByCode.set(normalizedCode, { record, index, order });
      return;
    }

    // Newer chronological term wins; if same term, earlier index (top/newest-first array) or explicit higher attempt wins
    if (order > existing.order) {
      latestByCode.set(normalizedCode, { record, index, order });
    } else if (order === existing.order && index < existing.index) {
      latestByCode.set(normalizedCode, { record, index, order });
    }
  });

  const winningKeys = new Set<string>();
  const latestRecords: TranscriptRecord[] = [];
  latestByCode.forEach((entry) => {
    winningKeys.add(buildTranscriptRecordKey(entry.record, entry.index));
    latestRecords.push(entry.record);
  });

  const supersededKeys = new Set<string>();
  records.forEach((record, index) => {
    if (!isOfficialApprovedGrade(record)) return;
    const key = buildTranscriptRecordKey(record, index);
    if (!winningKeys.has(key)) {
      supersededKeys.add(key);
    }
  });

  return {
    latestRecords,
    supersededKeys,
    officialRecordsCount,
  };
}

export interface OfficialGpaResult {
  gpa: string;
  numericGpa: number;
  countedCredits: number;
  countedCoursesCount: number;
  supersededCount: number;
  latestAttemptRecords: TranscriptRecord[];
  supersededKeys: Set<string>;
  standingLabel: string;
}

export function getGpaStandingLabel(numericGpa: number): string {
  if (!Number.isFinite(numericGpa) || numericGpa <= 0) return 'قيد الاحتساب';
  if (numericGpa >= 3.5) return 'ممتاز';
  if (numericGpa >= 3.0) return 'جيد جداً';
  if (numericGpa >= 2.5) return 'جيد';
  return 'تحت الملاحظة الأكاديمية';
}

/**
 * Automatically computes the immutable Cumulative GPA from the student's
 * most recent officially approved grade in each course.
 */
export function calculateOfficialGpa(records: TranscriptRecord[]): OfficialGpaResult {
  const { latestRecords, supersededKeys } = getLatestAttemptTranscriptRecords(records);

  const totalCredits = latestRecords.reduce((sum, rec) => sum + rec.credits, 0);
  if (latestRecords.length === 0 || totalCredits <= 0) {
    return {
      gpa: '0.00',
      numericGpa: 0,
      countedCredits: 0,
      countedCoursesCount: 0,
      supersededCount: supersededKeys.size,
      latestAttemptRecords: latestRecords,
      supersededKeys,
      standingLabel: 'قيد الاحتساب',
    };
  }

  const weightedPoints = latestRecords.reduce(
    (sum, rec) => sum + scoreToGradePoints(rec.score) * rec.credits,
    0,
  );
  const rawGpa = weightedPoints / totalCredits;
  const clampedGpa = Math.min(4.0, Math.max(0, Number(rawGpa.toFixed(2))));

  return {
    gpa: clampedGpa.toFixed(2),
    numericGpa: clampedGpa,
    countedCredits: totalCredits,
    countedCoursesCount: latestRecords.length,
    supersededCount: supersededKeys.size,
    latestAttemptRecords: latestRecords,
    supersededKeys,
    standingLabel: getGpaStandingLabel(clampedGpa),
  };
}
