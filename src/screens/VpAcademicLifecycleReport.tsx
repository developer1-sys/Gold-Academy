import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import { LIFECYCLE_STAGES } from '../data/lifecycleGovernance';
import {
  AcademicLifecycleStageId,
  PortalRole,
  ScreenId,
  StudentLifecycleCardState,
} from '../types/portal';
import { buildSafeCsvContent } from '../utils/csv';

type DegreeFilter = 'all' | 'msc' | 'phd' | 'diploma';
type StackMode = 'count' | 'percent';
type DataScope = 'institutional' | 'live_only';

interface DepartmentBaselineCohort {
  id: string;
  code: string;
  departmentName: string;
  schoolName: string;
  headName: string;
  programKeys: Array<'msc' | 'phd' | 'diploma'>;
  avgDwellDays: number;
  baseCounts: Record<'msc' | 'phd' | 'diploma', Record<AcademicLifecycleStageId, number>>;
  baseExamPassRate: number;
  baseThesisProgress: number;
}

interface DepartmentLifecycleAggregate {
  id: string;
  code: string;
  departmentName: string;
  schoolName: string;
  headName: string;
  facultyCount: number;
  liveCards: StudentLifecycleCardState[];
  stageCounts: Record<AcademicLifecycleStageId, number>;
  totalStudents: number;
  holdRate: number;
  completionRate: number;
  examPassRate: number;
  avgResearchProgress: number;
  avgDwellDays: number;
  bottleneckStage: AcademicLifecycleStageId;
}

interface HoverTooltipState {
  visible: boolean;
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  lines: Array<{ label: string; value: string }>;
}

const STAGE_ORDER: AcademicLifecycleStageId[] = [
  'coursework_in_progress',
  'academic_review_hold',
  'exams_passed_promoted',
  'research_thesis_stage',
  'defense_committee_ready',
  'graduation_cleared',
];

const STAGE_STYLE_META: Record<
  AcademicLifecycleStageId,
  {
    shortLabel: string;
    fillVar: string;
    swatchClass: string;
    badgeVariant: 'secondary' | 'warning' | 'success' | 'error';
  }
> = {
  coursework_in_progress: {
    shortLabel: 'مقررات وامتحانات جارية',
    fillVar: 'var(--color-light-tertiary)',
    swatchClass: 'bg-light-tertiary',
    badgeVariant: 'secondary',
  },
  academic_review_hold: {
    shortLabel: 'تعثر / غير مكمل (IC)',
    fillVar: 'var(--color-light-error)',
    swatchClass: 'bg-light-error',
    badgeVariant: 'error',
  },
  exams_passed_promoted: {
    shortLabel: 'اجتياز معتمد (≥ 70%)',
    fillVar: 'var(--color-light-secondary)',
    swatchClass: 'bg-light-secondary',
    badgeVariant: 'warning',
  },
  research_thesis_stage: {
    shortLabel: 'البحث والرسالة العلمية',
    fillVar: 'var(--color-warning)',
    swatchClass: 'bg-warning',
    badgeVariant: 'warning',
  },
  defense_committee_ready: {
    shortLabel: 'أهليّة المناقشة العلمية',
    fillVar: 'var(--color-light-primary)',
    swatchClass: 'bg-light-primary',
    badgeVariant: 'success',
  },
  graduation_cleared: {
    shortLabel: 'تخرج وبراءة ذمة 4/4',
    fillVar: 'var(--color-success)',
    swatchClass: 'bg-success',
    badgeVariant: 'success',
  },
};

const EMPTY_STAGE_COUNTS: Record<AcademicLifecycleStageId, number> = {
  coursework_in_progress: 0,
  academic_review_hold: 0,
  exams_passed_promoted: 0,
  research_thesis_stage: 0,
  defense_committee_ready: 0,
  graduation_cleared: 0,
};

const DEPARTMENT_BASELINES: DepartmentBaselineCohort[] = [
  {
    id: 'dept-se',
    code: 'DEPT-SE-01',
    departmentName: 'قسم هندسة البرمجيات',
    schoolName: 'العلوم التطبيقية والهندسية',
    headName: 'د. علي المبروك الترهوني',
    programKeys: ['msc'],
    avgDwellDays: 14,
    baseExamPassRate: 91,
    baseThesisProgress: 74,
    baseCounts: {
      msc: {
        coursework_in_progress: 14,
        academic_review_hold: 4,
        exams_passed_promoted: 12,
        research_thesis_stage: 18,
        defense_committee_ready: 9,
        graduation_cleared: 11,
      },
      phd: { ...EMPTY_STAGE_COUNTS },
      diploma: { ...EMPTY_STAGE_COUNTS },
    },
  },
  {
    id: 'dept-cs',
    code: 'DEPT-CS-02',
    departmentName: 'قسم علوم الحاسوب',
    schoolName: 'العلوم التطبيقية والهندسية',
    headName: 'أ.د. سالم عمر الفيتوري',
    programKeys: ['phd'],
    avgDwellDays: 19,
    baseExamPassRate: 88,
    baseThesisProgress: 79,
    baseCounts: {
      msc: { ...EMPTY_STAGE_COUNTS },
      phd: {
        coursework_in_progress: 7,
        academic_review_hold: 3,
        exams_passed_promoted: 6,
        research_thesis_stage: 11,
        defense_committee_ready: 5,
        graduation_cleared: 6,
      },
      diploma: { ...EMPTY_STAGE_COUNTS },
    },
  },
  {
    id: 'dept-cy',
    code: 'DEPT-CY-03',
    departmentName: 'قسم الأمن السيبراني والشبكات',
    schoolName: 'العلوم التطبيقية والهندسية',
    headName: 'د. نادية مصطفى البرغثي',
    programKeys: ['diploma', 'msc'],
    avgDwellDays: 12,
    baseExamPassRate: 86,
    baseThesisProgress: 64,
    baseCounts: {
      msc: {
        coursework_in_progress: 8,
        academic_review_hold: 2,
        exams_passed_promoted: 7,
        research_thesis_stage: 6,
        defense_committee_ready: 3,
        graduation_cleared: 4,
      },
      phd: { ...EMPTY_STAGE_COUNTS },
      diploma: {
        coursework_in_progress: 11,
        academic_review_hold: 5,
        exams_passed_promoted: 9,
        research_thesis_stage: 6,
        defense_committee_ready: 4,
        graduation_cleared: 5,
      },
    },
  },
  {
    id: 'dept-ba',
    code: 'DEPT-BA-04',
    departmentName: 'قسم إدارة الأعمال التنفيذية',
    schoolName: 'العلوم الإدارية والمالية',
    headName: 'د. نجلاء مصطفى الترهوني',
    programKeys: ['msc', 'phd'],
    avgDwellDays: 16,
    baseExamPassRate: 89,
    baseThesisProgress: 71,
    baseCounts: {
      msc: {
        coursework_in_progress: 15,
        academic_review_hold: 4,
        exams_passed_promoted: 13,
        research_thesis_stage: 14,
        defense_committee_ready: 8,
        graduation_cleared: 10,
      },
      phd: {
        coursework_in_progress: 5,
        academic_review_hold: 2,
        exams_passed_promoted: 5,
        research_thesis_stage: 8,
        defense_committee_ready: 4,
        graduation_cleared: 3,
      },
      diploma: { ...EMPTY_STAGE_COUNTS },
    },
  },
  {
    id: 'dept-fin',
    code: 'DEPT-FIN-05',
    departmentName: 'قسم المالية والمصارف',
    schoolName: 'العلوم الإدارية والمالية',
    headName: 'أ.د. عبد السلام رجب الفيتوري',
    programKeys: ['msc', 'phd'],
    avgDwellDays: 18,
    baseExamPassRate: 84,
    baseThesisProgress: 67,
    baseCounts: {
      msc: {
        coursework_in_progress: 13,
        academic_review_hold: 7,
        exams_passed_promoted: 10,
        research_thesis_stage: 11,
        defense_committee_ready: 5,
        graduation_cleared: 6,
      },
      phd: {
        coursework_in_progress: 4,
        academic_review_hold: 2,
        exams_passed_promoted: 3,
        research_thesis_stage: 6,
        defense_committee_ready: 3,
        graduation_cleared: 2,
      },
      diploma: { ...EMPTY_STAGE_COUNTS },
    },
  },
  {
    id: 'dept-edu',
    code: 'DEPT-EDU-06',
    departmentName: 'قسم التربية وعلم النفس',
    schoolName: 'العلوم الإنسانية',
    headName: 'د. عائشة بشير الورفلي',
    programKeys: ['msc', 'diploma'],
    avgDwellDays: 21,
    baseExamPassRate: 82,
    baseThesisProgress: 61,
    baseCounts: {
      msc: {
        coursework_in_progress: 16,
        academic_review_hold: 8,
        exams_passed_promoted: 11,
        research_thesis_stage: 10,
        defense_committee_ready: 4,
        graduation_cleared: 5,
      },
      phd: { ...EMPTY_STAGE_COUNTS },
      diploma: {
        coursework_in_progress: 7,
        academic_review_hold: 3,
        exams_passed_promoted: 5,
        research_thesis_stage: 4,
        defense_committee_ready: 2,
        graduation_cleared: 3,
      },
    },
  },
  {
    id: 'dept-law',
    code: 'DEPT-LAW-07',
    departmentName: 'قسم القانون العام',
    schoolName: 'العلوم القانونية',
    headName: 'أ.د. السنوسي محمد الهوني',
    programKeys: ['msc', 'phd'],
    avgDwellDays: 15,
    baseExamPassRate: 90,
    baseThesisProgress: 76,
    baseCounts: {
      msc: {
        coursework_in_progress: 12,
        academic_review_hold: 3,
        exams_passed_promoted: 11,
        research_thesis_stage: 15,
        defense_committee_ready: 7,
        graduation_cleared: 9,
      },
      phd: {
        coursework_in_progress: 5,
        academic_review_hold: 1,
        exams_passed_promoted: 4,
        research_thesis_stage: 7,
        defense_committee_ready: 4,
        graduation_cleared: 4,
      },
      diploma: { ...EMPTY_STAGE_COUNTS },
    },
  },
];

function mapLiveCardToDepartmentId(card: StudentLifecycleCardState): string {
  if (card.programKey === 'phd' || card.programName.includes('الحاسوب')) {
    return 'dept-cs';
  }
  if (card.programKey === 'diploma' || card.programName.includes('السيبراني')) {
    return 'dept-cy';
  }
  return 'dept-se';
}

function useContainerWidth(ref: React.RefObject<HTMLDivElement | null>, defaultWidth = 640) {
  const [width, setWidth] = useState(defaultWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(300, Math.floor(el.clientWidth));
      setWidth(next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}

export function VpAcademicLifecycleReport() {
  const {
    sessionRole,
    isPortalAdmin,
    studentLifecycleCards,
    lifecycleTransitionHistory,
    lifecycleLastRunAt,
    deptGradeSheets,
    facultyMembers,
    studentEnrollmentQueue,
    getEnrollmentEligibility,
    runLifecycleTriggerScan,
    setPrintDocKey,
    setPrintStudentId,
    recordAuditAction,
    showToast,
    navigate,
  } = usePortal();

  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [degreeFilter, setDegreeFilter] = useState<DegreeFilter>('all');
  const [stageFilter, setStageFilter] = useState<'all' | AcademicLifecycleStageId>('all');
  const [selectedDeptId, setSelectedDeptId] = useState<string | 'all'>('all');
  const [stackMode, setStackMode] = useState<StackMode>('count');
  const [dataScope, setDataScope] = useState<DataScope>('institutional');
  const [activeDrillTab, setActiveDrillTab] = useState<'departments' | 'students'>('departments');
  const [searchQuery, setSearchQuery] = useState('');

  const stackContainerRef = useRef<HTMLDivElement | null>(null);
  const funnelContainerRef = useRef<HTMLDivElement | null>(null);
  const scatterContainerRef = useRef<HTMLDivElement | null>(null);

  const stackSvgRef = useRef<SVGSVGElement | null>(null);
  const funnelSvgRef = useRef<SVGSVGElement | null>(null);
  const scatterSvgRef = useRef<SVGSVGElement | null>(null);

  const stackWidth = useContainerWidth(stackContainerRef, 680);
  const funnelWidth = useContainerWidth(funnelContainerRef, 520);
  const scatterWidth = useContainerWidth(scatterContainerRef, 680);

  const [stackTooltip, setStackTooltip] = useState<HoverTooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    lines: [],
  });
  const [funnelTooltip, setFunnelTooltip] = useState<HoverTooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    lines: [],
  });
  const [scatterTooltip, setScatterTooltip] = useState<HoverTooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    lines: [],
  });

  const activeRole = isPortalAdmin ? PortalRole.Admin : sessionRole || PortalRole.Leadership;

  // Compute live department aggregates combining institutional cohorts + live reactive cards
  const allDepartments = useMemo<DepartmentLifecycleAggregate[]>(() => {
    const progKeys: Array<'msc' | 'phd' | 'diploma'> =
      degreeFilter === 'all' ? ['msc', 'phd', 'diploma'] : [degreeFilter];

    return DEPARTMENT_BASELINES.map((dept) => {
      const liveCardsForDept = studentLifecycleCards.filter(
        (card) =>
          mapLiveCardToDepartmentId(card) === dept.id &&
          (degreeFilter === 'all' || card.programKey === degreeFilter),
      );

      const stageCounts: Record<AcademicLifecycleStageId, number> = {
        ...EMPTY_STAGE_COUNTS,
      };

      if (dataScope === 'institutional') {
        progKeys.forEach((pk) => {
          STAGE_ORDER.forEach((stageId) => {
            stageCounts[stageId] += dept.baseCounts[pk][stageId];
          });
        });
      }

      liveCardsForDept.forEach((card) => {
        stageCounts[card.currentStage] += 1;
      });

      const totalStudents = STAGE_ORDER.reduce((sum, st) => sum + stageCounts[st], 0);
      const advancedCount =
        stageCounts.defense_committee_ready + stageCounts.graduation_cleared;
      const holdCount = stageCounts.academic_review_hold;

      // Live exam pass rate boost/adjustment from sealed sheets & live student cards
      const liveExamsTotal = liveCardsForDept.reduce(
        (s, c) => s + c.sealedPassedCount + c.sealedFailedCount,
        0,
      );
      const liveExamsPassed = liveCardsForDept.reduce((s, c) => s + c.sealedPassedCount, 0);
      const livePassRatio =
        liveExamsTotal > 0 ? Math.round((liveExamsPassed / liveExamsTotal) * 100) : dept.baseExamPassRate;

      const liveThesisAvg =
        liveCardsForDept.length > 0
          ? Math.round(
              liveCardsForDept.reduce((s, c) => s + c.researchProgress, 0) /
                liveCardsForDept.length,
            )
          : dept.baseThesisProgress;

      const blendedExamPass =
        dataScope === 'live_only'
          ? livePassRatio
          : liveExamsTotal > 0
            ? Math.round(dept.baseExamPassRate * 0.72 + livePassRatio * 0.28)
            : dept.baseExamPassRate;

      const blendedThesis =
        dataScope === 'live_only'
          ? liveThesisAvg
          : liveCardsForDept.length > 0
            ? Math.round(dept.baseThesisProgress * 0.7 + liveThesisAvg * 0.3)
            : dept.baseThesisProgress;

      // Identify stage with highest pending bottleneck weight (academic_review_hold weighted 1.4x)
      let bottleneckStage: AcademicLifecycleStageId = 'coursework_in_progress';
      let maxWeight = -1;
      (['coursework_in_progress', 'academic_review_hold', 'research_thesis_stage'] as const).forEach(
        (st) => {
          const weight = st === 'academic_review_hold' ? stageCounts[st] * 1.6 : stageCounts[st];
          if (weight > maxWeight) {
            maxWeight = weight;
            bottleneckStage = st;
          }
        },
      );

      const facultyCount = Math.max(
        1,
        facultyMembers.filter((f) =>
          dept.departmentName.includes(f.department.split(' ')[0] || f.department),
        ).length,
      );

      return {
        id: dept.id,
        code: dept.code,
        departmentName: dept.departmentName,
        schoolName: dept.schoolName,
        headName: dept.headName,
        facultyCount,
        liveCards: liveCardsForDept,
        stageCounts,
        totalStudents,
        holdRate: totalStudents > 0 ? Math.round((holdCount / totalStudents) * 1000) / 10 : 0,
        completionRate:
          totalStudents > 0 ? Math.round((advancedCount / totalStudents) * 1000) / 10 : 0,
        examPassRate: blendedExamPass,
        avgResearchProgress: blendedThesis,
        avgDwellDays: dept.avgDwellDays,
        bottleneckStage,
      };
    });
  }, [studentLifecycleCards, degreeFilter, dataScope, facultyMembers]);

  const schoolFilteredDepartments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDepartments.filter((d) => {
      if (schoolFilter !== 'all' && d.schoolName !== schoolFilter) return false;
      if (selectedDeptId !== 'all' && d.id !== selectedDeptId) return false;
      if (dataScope === 'live_only' && d.totalStudents === 0) return false;
      if (
        q &&
        !d.departmentName.toLowerCase().includes(q) &&
        !d.schoolName.toLowerCase().includes(q) &&
        !d.code.toLowerCase().includes(q) &&
        !d.headName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allDepartments, schoolFilter, selectedDeptId, dataScope, searchQuery]);

  // For charts 1 & 3, show all departments in selected school (do not collapse chart to 1 row unless searched)
  const chartDepartments = useMemo(
    () =>
      allDepartments.filter((d) => {
        if (schoolFilter !== 'all' && d.schoolName !== schoolFilter) return false;
        if (dataScope === 'live_only' && d.totalStudents === 0) return false;
        return d.totalStudents > 0;
      }),
    [allDepartments, schoolFilter, dataScope],
  );

  // Executive KPIs across filtered scope
  const executiveSummary = useMemo(() => {
    const activeDepts = selectedDeptId === 'all' ? chartDepartments : schoolFilteredDepartments;
    const totalStudents = activeDepts.reduce((s, d) => s + d.totalStudents, 0);
    const stageTotals: Record<AcademicLifecycleStageId, number> = { ...EMPTY_STAGE_COUNTS };
    activeDepts.forEach((d) => {
      STAGE_ORDER.forEach((st) => {
        stageTotals[st] += d.stageCounts[st];
      });
    });

    const holdTotal = stageTotals.academic_review_hold;
    const defenseAndGrad =
      stageTotals.defense_committee_ready + stageTotals.graduation_cleared;
    const avgResearch =
      activeDepts.length > 0
        ? Math.round(activeDepts.reduce((s, d) => s + d.avgResearchProgress, 0) / activeDepts.length)
        : 0;
    const avgPass =
      activeDepts.length > 0
        ? Math.round(activeDepts.reduce((s, d) => s + d.examPassRate, 0) / activeDepts.length)
        : 0;
    const sealedSheetsCount = deptGradeSheets.filter((s) => s.examsOfficeApproved).length;
    const readyToSealSheetsCount = deptGradeSheets.filter(
      (s) => s.submittedByProfessor && s.approved && !s.examsOfficeApproved,
    ).length;
    const fastTrackPendingEnrollments = studentEnrollmentQueue.filter(
      (r) => r.deptStatus === 'pending' && getEnrollmentEligibility(r).fastTrackEligible,
    ).length;

    return {
      deptCount: activeDepts.length,
      totalStudents,
      stageTotals,
      holdTotal,
      holdRate: totalStudents > 0 ? ((holdTotal / totalStudents) * 100).toFixed(1) : '0.0',
      defenseAndGrad,
      defenseAndGradRate:
        totalStudents > 0 ? ((defenseAndGrad / totalStudents) * 100).toFixed(1) : '0.0',
      avgResearch,
      avgPass,
      sealedSheetsCount,
      readyToSealSheetsCount,
      totalSheetsCount: deptGradeSheets.length,
      fastTrackPendingEnrollments,
    };
  }, [
    chartDepartments,
    schoolFilteredDepartments,
    selectedDeptId,
    deptGradeSheets,
    studentEnrollmentQueue,
    getEnrollmentEligibility,
  ]);

  // Filtered live tracked student cards for the drill-down table
  const filteredLiveCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentLifecycleCards.filter((card) => {
      const deptId = mapLiveCardToDepartmentId(card);
      const deptObj = allDepartments.find((d) => d.id === deptId);
      if (schoolFilter !== 'all' && deptObj?.schoolName !== schoolFilter) return false;
      if (selectedDeptId !== 'all' && deptId !== selectedDeptId) return false;
      if (degreeFilter !== 'all' && card.programKey !== degreeFilter) return false;
      if (stageFilter !== 'all' && card.currentStage !== stageFilter) return false;
      if (
        q &&
        !card.studentName.toLowerCase().includes(q) &&
        !card.studentId.toLowerCase().includes(q) &&
        !card.programName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    studentLifecycleCards,
    allDepartments,
    schoolFilter,
    selectedDeptId,
    degreeFilter,
    stageFilter,
    searchQuery,
  ]);

  // ---------------------------------------------------------------------------
  // D3 CHART 1: Stacked Horizontal Bar Chart by Academic Department
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const svgEl = stackSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (chartDepartments.length === 0) return;

    const isCompact = stackWidth < 520;
    const margin = {
      top: 16,
      right: isCompact ? 115 : 185,
      bottom: 36,
      left: 24,
    };
    const rowHeight = 46;
    const innerHeight = Math.max(210, chartDepartments.length * rowHeight);
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(180, stackWidth - margin.left - margin.right);

    svg.attr('width', stackWidth).attr('height', totalHeight).attr('viewBox', `0 0 ${stackWidth} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const rows = chartDepartments.map((d) => {
      const base: Record<string, number | string> = {
        id: d.id,
        departmentName: d.departmentName,
        total: d.totalStudents,
      };
      STAGE_ORDER.forEach((st) => {
        base[st] =
          stackMode === 'percent' && d.totalStudents > 0
            ? (d.stageCounts[st] / d.totalStudents) * 100
            : d.stageCounts[st];
      });
      return base;
    });

    const stackGen = d3
      .stack<Record<string, number | string>>()
      .keys(STAGE_ORDER)
      .value((d, key) => Number(d[key] ?? 0));

    const series = stackGen(rows);

    const maxX =
      stackMode === 'percent'
        ? 100
        : Math.max(10, d3.max(chartDepartments, (d) => d.totalStudents) || 10);

    // For RTL natural reading: axis from left=0 to right=max OR right=max? Standard LTR numeric progress scale with RTL label on right works cleanly and matches bar direction.
    const xScale = d3.scaleLinear().domain([0, maxX]).nice().range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(chartDepartments.map((d) => d.id))
      .range([0, innerHeight])
      .padding(0.28);

    // Gridlines
    const xTicks = xScale.ticks(isCompact ? 4 : 6);
    g.append('g')
      .selectAll('line')
      .data(xTicks)
      .join('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'var(--color-light-outline-variant)')
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.65);

    // X axis labels at bottom
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(isCompact ? 4 : 6)
      .tickFormat((val) => (stackMode === 'percent' ? `${val}%` : String(val)));

    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);

    xAxisGroup.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisGroup.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisGroup
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');

    // Department labels on the right edge (RTL visual anchor)
    const deptById = new Map(chartDepartments.map((d) => [d.id, d]));

    g.append('g')
      .selectAll('text.dept-label')
      .data(chartDepartments)
      .join('text')
      .attr('class', 'dept-label')
      .attr('x', innerWidth + 12)
      .attr('y', (d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', (d) =>
        selectedDeptId === d.id
          ? 'var(--color-light-primary)'
          : 'var(--color-light-on-surface)',
      )
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '11px' : '12px')
      .style('font-weight', (d) => (selectedDeptId === d.id ? '700' : '500'))
      .style('cursor', 'pointer')
      .text((d) => {
        const clean = d.departmentName.replace(/^قسم\s+/, '');
        return isCompact && clean.length > 16 ? `${clean.slice(0, 15)}…` : clean;
      })
      .on('click', (_event, d) => {
        setSelectedDeptId((prev) => (prev === d.id ? 'all' : d.id));
      });

    // Stacked bars
    const layerGroups = g
      .append('g')
      .selectAll('g.stage-layer')
      .data(series)
      .join('g')
      .attr('class', 'stage-layer')
      .attr('fill', (s) => STAGE_STYLE_META[s.key as AcademicLifecycleStageId].fillVar);

    layerGroups
      .selectAll('rect')
      .data((s) =>
        s.map((seg) => ({
          seg,
          stageKey: s.key as AcademicLifecycleStageId,
        })),
      )
      .join('rect')
      .attr('x', (item) => xScale(item.seg[0]))
      .attr('y', (item) => yScale(String(item.seg.data.id)) ?? 0)
      .attr('width', (item) => Math.max(0, xScale(item.seg[1]) - xScale(item.seg[0])))
      .attr('height', yScale.bandwidth())
      .attr('rx', 2)
      .attr('stroke', 'var(--color-light-surface-container-lowest)')
      .attr('stroke-width', 1)
      .attr('opacity', (item) => {
        const deptId = String(item.seg.data.id);
        const matchesDept = selectedDeptId === 'all' || selectedDeptId === deptId;
        const matchesStage = stageFilter === 'all' || stageFilter === item.stageKey;
        return matchesDept && matchesStage ? 0.94 : 0.25;
      })
      .style('cursor', 'pointer')
      .on('mousemove', function (event, item) {
        const deptId = String(item.seg.data.id);
        const deptObj = deptById.get(deptId);
        if (!deptObj || !stackContainerRef.current) return;
        const rect = stackContainerRef.current.getBoundingClientRect();
        const count = deptObj.stageCounts[item.stageKey];
        const pct =
          deptObj.totalStudents > 0
            ? ((count / deptObj.totalStudents) * 100).toFixed(1)
            : '0.0';
        setStackTooltip({
          visible: true,
          x: Math.min(rect.width - 230, Math.max(12, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 16),
          title: deptObj.departmentName,
          subtitle: STAGE_STYLE_META[item.stageKey].shortLabel,
          lines: [
            { label: 'عدد الطلبة بالمرحلة', value: `${count} طالب` },
            { label: 'النسبة من القسم', value: `${pct}%` },
            { label: 'إجمالي القسم', value: `${deptObj.totalStudents} طالب` },
          ],
        });
      })
      .on('mouseleave', () => {
        setStackTooltip((prev) => ({ ...prev, visible: false }));
      })
      .on('click', (_event, item) => {
        const deptId = String(item.seg.data.id);
        setSelectedDeptId((prev) => (prev === deptId ? 'all' : deptId));
      });

    // Total pill count labels to the left of bar tip if space allows
    g.append('g')
      .selectAll('text.bar-total')
      .data(chartDepartments)
      .join('text')
      .attr('class', 'bar-total')
      .attr('x', (d) => xScale(stackMode === 'percent' ? 100 : d.totalStudents) - 6)
      .attr('y', (d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--color-light-on-primary)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px')
      .style('font-weight', '700')
      .style('pointer-events', 'none')
      .text((d) => (stackMode === 'percent' ? '' : String(d.totalStudents)));
  }, [chartDepartments, stackWidth, stackMode, selectedDeptId, stageFilter]);

  // ---------------------------------------------------------------------------
  // D3 CHART 2: Executive Lifecycle Progression & Bottleneck Funnel Chart
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const svgEl = funnelSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const stageData = STAGE_ORDER.map((id) => {
      const stageDef = LIFECYCLE_STAGES.find((s) => s.id === id);
      const count = executiveSummary.stageTotals[id] || 0;
      const pct =
        executiveSummary.totalStudents > 0
          ? Math.round((count / executiveSummary.totalStudents) * 1000) / 10
          : 0;
      return {
        id,
        label: STAGE_STYLE_META[id].shortLabel,
        regRef: stageDef?.regulationRef || '',
        count,
        pct,
        fillVar: STAGE_STYLE_META[id].fillVar,
      };
    });

    const isCompact = funnelWidth < 420;
    const margin = {
      top: 14,
      right: isCompact ? 120 : 155,
      bottom: 28,
      left: 56,
    };
    const rowHeight = 46;
    const innerHeight = stageData.length * rowHeight;
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(140, funnelWidth - margin.left - margin.right);

    svg.attr('width', funnelWidth).attr('height', totalHeight).attr('viewBox', `0 0 ${funnelWidth} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const maxCount = Math.max(1, d3.max(stageData, (d) => d.count) || 1);
    const xScale = d3.scaleLinear().domain([0, maxCount]).range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(STAGE_ORDER)
      .range([0, innerHeight])
      .padding(0.28);

    // Subtle funnel backdrop area connecting the bar tips
    const areaGen = d3
      .area<(typeof stageData)[number]>()
      .x0(0)
      .x1((d) => xScale(d.count))
      .y((d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .curve(d3.curveMonotoneY);

    g.append('path')
      .datum(stageData)
      .attr('d', areaGen)
      .attr('fill', 'var(--color-light-primary)')
      .attr('opacity', 0.06);

    // Track bars
    g.append('g')
      .selectAll('rect.track')
      .data(stageData)
      .join('rect')
      .attr('class', 'track')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.id) ?? 0)
      .attr('width', innerWidth)
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', 'var(--color-light-surface-container-high)')
      .attr('opacity', 0.65);

    // Value bars
    g.append('g')
      .selectAll('rect.bar')
      .data(stageData)
      .join('rect')
      .attr('class', 'bar')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.id) ?? 0)
      .attr('width', (d) => Math.max(d.count > 0 ? 6 : 0, xScale(d.count)))
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', (d) => d.fillVar)
      .attr('opacity', (d) => (stageFilter === 'all' || stageFilter === d.id ? 0.94 : 0.28))
      .style('cursor', 'pointer')
      .on('mousemove', (event, d) => {
        if (!funnelContainerRef.current) return;
        const rect = funnelContainerRef.current.getBoundingClientRect();
        setFunnelTooltip({
          visible: true,
          x: Math.min(rect.width - 220, Math.max(10, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 14),
          title: d.label,
          subtitle: d.regRef,
          lines: [
            { label: 'إجمالي الطلبة', value: `${d.count} طالب` },
            { label: 'الحصة من النطاق', value: `${d.pct}%` },
          ],
        });
      })
      .on('mouseleave', () => {
        setFunnelTooltip((prev) => ({ ...prev, visible: false }));
      })
      .on('click', (_event, d) => {
        setStageFilter((prev) => (prev === d.id ? 'all' : d.id));
      });

    // Stage labels on right
    g.append('g')
      .selectAll('text.stage-name')
      .data(stageData)
      .join('text')
      .attr('class', 'stage-name')
      .attr('x', innerWidth + 10)
      .attr('y', (d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', (d) =>
        stageFilter === d.id ? 'var(--color-light-primary)' : 'var(--color-light-on-surface)',
      )
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '11px' : '12px')
      .style('font-weight', (d) => (stageFilter === d.id ? '700' : '500'))
      .style('cursor', 'pointer')
      .text((d) => d.label)
      .on('click', (_event, d) => {
        setStageFilter((prev) => (prev === d.id ? 'all' : d.id));
      });

    // Value + percent labels on left
    g.append('g')
      .selectAll('text.stage-val')
      .data(stageData)
      .join('text')
      .attr('class', 'stage-val')
      .attr('x', -8)
      .attr('y', (d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--color-light-on-surface)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px')
      .style('font-weight', '600')
      .text((d) => `${d.count} (${d.pct}%)`);
  }, [executiveSummary, funnelWidth, stageFilter]);

  // ---------------------------------------------------------------------------
  // D3 CHART 3: Department Exam Pass Rate vs. Research Progress Bubble Matrix
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const svgEl = scatterSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (chartDepartments.length === 0) return;

    const margin = { top: 24, right: 28, bottom: 44, left: 52 };
    const totalHeight = 310;
    const innerWidth = Math.max(220, scatterWidth - margin.left - margin.right);
    const innerHeight = totalHeight - margin.top - margin.bottom;

    svg
      .attr('width', scatterWidth)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${scatterWidth} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const minPass = Math.min(70, Math.floor((d3.min(chartDepartments, (d) => d.examPassRate) ?? 75) - 5));
    const minRes = Math.min(40, Math.floor((d3.min(chartDepartments, (d) => d.avgResearchProgress) ?? 50) - 8));

    const xScale = d3.scaleLinear().domain([minPass, 100]).range([0, innerWidth]);
    const yScale = d3.scaleLinear().domain([minRes, 100]).range([innerHeight, 0]);
    const rScale = d3
      .scaleSqrt()
      .domain([1, Math.max(10, d3.max(chartDepartments, (d) => d.totalStudents) || 50)])
      .range([10, 28]);

    // Grid
    g.append('g')
      .selectAll('line.hgrid')
      .data(yScale.ticks(5))
      .join('line')
      .attr('class', 'hgrid')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'var(--color-light-outline-variant)')
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.6);

    g.append('g')
      .selectAll('line.vgrid')
      .data(xScale.ticks(5))
      .join('line')
      .attr('class', 'vgrid')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'var(--color-light-outline-variant)')
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.6);

    // Academy Target Benchmark Lines (Pass 85%, Research 70%)
    if (85 >= minPass) {
      g.append('line')
        .attr('x1', xScale(85))
        .attr('x2', xScale(85))
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke', 'var(--color-success)')
        .attr('stroke-width', 1.25)
        .attr('stroke-dasharray', '5,4')
        .attr('opacity', 0.8);

      g.append('text')
        .attr('x', xScale(85) + 4)
        .attr('y', 12)
        .attr('fill', 'var(--color-success)')
        .style('font-family', 'var(--font-body)')
        .style('font-size', '10px')
        .text('هدف النجاح 85%');
    }

    if (70 >= minRes) {
      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', yScale(70))
        .attr('y2', yScale(70))
        .attr('stroke', 'var(--color-warning)')
        .attr('stroke-width', 1.25)
        .attr('stroke-dasharray', '5,4')
        .attr('opacity', 0.8);

      g.append('text')
        .attr('x', innerWidth - 6)
        .attr('y', yScale(70) - 5)
        .attr('text-anchor', 'end')
        .attr('fill', 'var(--color-warning)')
        .style('font-family', 'var(--font-body)')
        .style('font-size', '10px')
        .text('عتبة التقدم البحثي 70%');
    }

    // Axes
    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).ticks(5).tickFormat((d) => `${d}%`));
    xAxisG.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');

    const yAxisG = g.append('g').call(d3.axisLeft(yScale).ticks(5).tickFormat((d) => `${d}%`));
    yAxisG.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    yAxisG.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    yAxisG
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');

    // Axis titles
    g.append('text')
      .attr('x', innerWidth / 2)
      .attr('y', innerHeight + 36)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-body)')
      .style('font-size', '12px')
      .text('نسبة اجتياز المقررات والامتحانات المعتمدة (%)');

    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -innerHeight / 2)
      .attr('y', -38)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-body)')
      .style('font-size', '12px')
      .text('متوسط التقدم البحثي (%)');

    const colorForHold = (holdRate: number) => {
      if (holdRate > 12) return 'var(--color-light-error)';
      if (holdRate > 7) return 'var(--color-warning)';
      return 'var(--color-success)';
    };

    const bubbleGroups = g
      .append('g')
      .selectAll('g.dept-bubble')
      .data(chartDepartments)
      .join('g')
      .attr('class', 'dept-bubble')
      .attr('transform', (d) => `translate(${xScale(d.examPassRate)},${yScale(d.avgResearchProgress)})`)
      .style('cursor', 'pointer')
      .on('mousemove', (event, d) => {
        if (!scatterContainerRef.current) return;
        const rect = scatterContainerRef.current.getBoundingClientRect();
        setScatterTooltip({
          visible: true,
          x: Math.min(rect.width - 230, Math.max(12, event.clientX - rect.left + 14)),
          y: Math.max(8, event.clientY - rect.top - 16),
          title: d.departmentName,
          subtitle: d.schoolName,
          lines: [
            { label: 'الطلبة المقيدون', value: `${d.totalStudents} طالب` },
            { label: 'اجتياز الامتحانات', value: `${d.examPassRate}%` },
            { label: 'التقدم البحثي', value: `${d.avgResearchProgress}%` },
            { label: 'نسبة التعثر / IC', value: `${d.holdRate}%` },
          ],
        });
      })
      .on('mouseleave', () => {
        setScatterTooltip((prev) => ({ ...prev, visible: false }));
      })
      .on('click', (_event, d) => {
        setSelectedDeptId((prev) => (prev === d.id ? 'all' : d.id));
      });

    bubbleGroups
      .append('circle')
      .attr('r', (d) => rScale(d.totalStudents))
      .attr('fill', (d) => colorForHold(d.holdRate))
      .attr('fill-opacity', (d) =>
        selectedDeptId === 'all' || selectedDeptId === d.id ? 0.78 : 0.22,
      )
      .attr('stroke', (d) =>
        selectedDeptId === d.id
          ? 'var(--color-light-primary)'
          : 'var(--color-light-surface-container-lowest)',
      )
      .attr('stroke-width', (d) => (selectedDeptId === d.id ? 2.5 : 1.5));

    bubbleGroups
      .append('text')
      .attr('dy', (d) => rScale(d.totalStudents) + 12)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--color-light-on-surface)')
      .style('font-family', 'var(--font-body)')
      .style('font-size', '10px')
      .style('font-weight', '600')
      .text((d) => d.departmentName.replace(/^قسم\s+/, '').split(' ').slice(0, 2).join(' '));
  }, [chartDepartments, scatterWidth, selectedDeptId]);

  const handleExportCsv = () => {
    const headers = [
      'رمز القسم',
      'القسم العلمي',
      'المدرسة العلمية',
      'إجمالي الطلبة',
      'مقررات جارية',
      'تعثر / IC',
      'اجتياز معتمد',
      'المرحلة البحثية',
      'جاهز للمناقشة',
      'مؤهل للتخرج',
      'نسبة النجاح %',
      'متوسط التقدم البحثي %',
    ];
    const rows = schoolFilteredDepartments.map((d) => [
      d.code,
      d.departmentName,
      d.schoolName,
      d.totalStudents,
      d.stageCounts.coursework_in_progress,
      d.stageCounts.academic_review_hold,
      d.stageCounts.exams_passed_promoted,
      d.stageCounts.research_thesis_stage,
      d.stageCounts.defense_committee_ready,
      d.stageCounts.graduation_cleared,
      d.examPassRate,
      d.avgResearchProgress,
    ]);
    const csvContent = buildSafeCsvContent(headers, rows);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vp-academic-lifecycle-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    recordAuditAction(
      'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
      'تعديل',
      `تصدير تقرير تقدم دورة حياة الطلبة عبر الأقسام (${schoolFilteredDepartments.length} أقسام)`,
    );
    showToast('تم تصدير تقرير تقدم الطلبة عبر الأقسام بصيغة CSV آمنة.');
  };

  return (
    <PortalLayout
      role={activeRole}
      title="تحليلات تقدم الطلبة عبر الأقسام العلمية (D3)"
      subtitle="لوحة قيادية لوكيل الشؤون العلمية لقياس تدفق الطلبة عبر مراحل اللائحة 501، ورصد الاختناقات، وكفاءة الإنجاز البحثي والامتحاني"
    >
      <RoleDirectorCue
        role={activeRole}
        activeEpisodeLabel="المراقبة التنفيذية الحية لتدفق الطلبة عبر الأقسام العلمية السبع"
        actions={[
          {
            id: 'vp_d3_scan',
            label: 'إعادة تقييم المحفزات التلقائية',
            statusText: `آخر تشغيل: ${lifecycleLastRunAt}`,
            onClick: () => runLifecycleTriggerScan('فحص تنفيذي من تقرير وكيل الشؤون العلمية'),
          },
          {
            id: 'vp_d3_governance',
            label: 'محرك الحوكمة وضبط العتبات',
            statusText: `${studentLifecycleCards.length} بطاقات حية · ${lifecycleTransitionHistory.length} انتقالات`,
            onClick: () => navigate(ScreenId.SystemLifecycleGovernance),
          },
          {
            id: 'vp_d3_back_vp',
            label: 'بوابة وكيل الشؤون العلمية',
            statusText: 'الاعتمادات والخطط والترقيات',
            onClick: () => navigate(ScreenId.VicePresidentAcademic),
          },
        ]}
      />

      {/* Executive Filter Toolbar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <SearchableSelect
              aria-label="المدرسة العلمية"
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value);
                setSelectedDeptId('all');
              }}
              searchPlaceholder="ابحث بالمدرسة العلمية..."
              className="min-w-[215px]"
            >
              <option value="all">جميع المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
              {ACADEMY_SCHOOLS.map((school) => (
                <option key={school} value={school}>
                  {school}
                </option>
              ))}
            </SearchableSelect>

            <SearchableSelect
              aria-label="الدرجة العلمية"
              value={degreeFilter}
              onChange={(e) => setDegreeFilter(e.target.value as DegreeFilter)}
              searchPlaceholder="اختر الدرجة..."
              className="min-w-[165px]"
            >
              <option value="all">جميع الدرجات</option>
              <option value="msc">الماجستير</option>
              <option value="phd">الدكتوراه</option>
              <option value="diploma">الدبلوم العالي</option>
            </SearchableSelect>

            <SearchableSelect
              aria-label="نطاق البيانات"
              value={dataScope}
              onChange={(e) => setDataScope(e.target.value as DataScope)}
              searchPlaceholder="اختر النطاق..."
              className="min-w-[215px]"
            >
              <option value="institutional">الشامل: إحصاء الأقسام + البطاقات الحية</option>
              <option value="live_only">الملفات الحية المتتبعة لحظياً فقط</option>
            </SearchableSelect>

            {(selectedDeptId !== 'all' || stageFilter !== 'all' || schoolFilter !== 'all' || degreeFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSchoolFilter('all');
                  setDegreeFilter('all');
                  setStageFilter('all');
                  setSelectedDeptId('all');
                  setSearchQuery('');
                }}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-md text-light-primary hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
              >
                إعادة ضبط المرشحات
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-label text-label-md text-light-on-surface whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
              <span>تصدير CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrintStudentId('LA-2025-1042');
                setPrintDocKey('progress');
                navigate(ScreenId.PrintingPdfViewer);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                print
              </span>
              <span>طباعة التقرير PDF</span>
            </button>
          </div>
        </div>

        {/* Interactive Stage Quick Filter Legend */}
        <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
          <span className="font-label text-label-md text-light-on-surface-variant ml-1">
            تصفية حسب المرحلة:
          </span>
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`px-gutter-sm py-1 rounded font-label text-label-md border transition-colors duration-state-change whitespace-nowrap shrink-0 ${
              stageFilter === 'all'
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
            }`}
          >
            الكل ({executiveSummary.totalStudents})
          </button>
          {STAGE_ORDER.map((st) => {
            const meta = STAGE_STYLE_META[st];
            const active = stageFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter((prev) => (prev === st ? 'all' : st))}
                className={`inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded font-label text-label-md border transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-light-surface-container text-light-primary border-light-primary font-semibold'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${meta.swatchClass}`} aria-hidden="true" />
                <span>{meta.shortLabel}</span>
                <span className="font-mono tabular-nums text-label-sm">
                  ({executiveSummary.stageTotals[st]})
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Executive KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي الطلبة ضمن النطاق
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {executiveSummary.totalStudents}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            عبر <span className="font-mono tabular-nums">{executiveSummary.deptCount}</span> أقسام علمية ·{' '}
            <span className="font-mono tabular-nums">{filteredLiveCards.length}</span> ملف متتبع لحظياً
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              أهليّة المناقشة والتخرج
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              workspace_premium
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-sm">
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {executiveSummary.defenseAndGradRate}%
            </span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              ({executiveSummary.defenseAndGrad} طالب)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            متوسط التقدم البحثي: <span className="font-mono tabular-nums">{executiveSummary.avgResearch}%</span>
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              مؤشر التعثر / غير مكمل (IC)
            </h2>
            <span className="material-symbols-outlined text-light-error text-[20px]" aria-hidden="true">
              warning
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-sm">
            <span className="font-mono text-headline-lg text-light-error tabular-nums">
              {executiveSummary.holdRate}%
            </span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              ({executiveSummary.holdTotal} حالة)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            معدل اجتياز المقررات المقفلة: <span className="font-mono tabular-nums">{executiveSummary.avgPass}%</span>
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              انسيابية الإجراءات والاعتماد
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              speed
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {executiveSummary.sealedSheetsCount}/{executiveSummary.totalSheetsCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            <span className="font-mono tabular-nums">{executiveSummary.readyToSealSheetsCount}</span> جاهز للقفل الفوري ·{' '}
            <span className="font-mono tabular-nums">{executiveSummary.fastTrackPendingEnrollments}</span> قيد مستوفٍ (5/5)
          </p>
        </article>
      </section>

      {/* Primary D3 Visualizations Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-stretch">
        {/* D3 Chart 1: Stacked Bar Chart Across Departments */}
        <article className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                توزيع مراحل دورة حياة الطلبة عبر الأقسام العلمية
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                مخطط D3 تكديسي — انقر على أي قسم لتصفية اللوحة والجدول التفصيلي أدناه
              </p>
            </div>
            <div
              role="group"
              aria-label="نمط عرض المخطط"
              className="inline-flex rounded border border-light-outline-variant overflow-hidden shrink-0"
            >
              <button
                type="button"
                onClick={() => setStackMode('count')}
                className={`px-gutter-sm py-1 font-label text-label-md whitespace-nowrap ${
                  stackMode === 'count'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                بالعدد
              </button>
              <button
                type="button"
                onClick={() => setStackMode('percent')}
                className={`px-gutter-sm py-1 font-label text-label-md whitespace-nowrap ${
                  stackMode === 'percent'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                نسبة 100%
              </button>
            </div>
          </header>

          <div ref={stackContainerRef} className="relative w-full min-h-[260px]">
            {chartDepartments.length === 0 ? (
              <div className="h-[240px] flex items-center justify-center font-body text-body-md text-light-on-surface-variant">
                لا توجد بيانات مطابقة للمرشحات المختارة.
              </div>
            ) : (
              <svg
                ref={stackSvgRef}
                role="img"
                aria-label="مخطط D3 لتوزيع مراحل دورة حياة الطالب عبر الأقسام"
                className="w-full block overflow-visible"
              />
            )}

            {stackTooltip.visible && (
              <div
                className="pointer-events-none absolute z-20 min-w-[205px] rounded-md border border-light-outline bg-light-surface-container-lowest p-gutter-sm shadow-sm"
                style={{ left: `${stackTooltip.x}px`, top: `${stackTooltip.y}px` }}
              >
                <p className="font-label text-label-md text-light-on-surface font-semibold">
                  {stackTooltip.title}
                </p>
                {stackTooltip.subtitle && (
                  <p className="font-body text-body-sm text-light-primary mb-1">
                    {stackTooltip.subtitle}
                  </p>
                )}
                <div className="flex flex-col gap-0.5 pt-1 border-t border-light-outline-variant">
                  {stackTooltip.lines.map((line) => (
                    <div key={line.label} className="flex items-center justify-between gap-2 text-body-sm">
                      <span className="text-light-on-surface-variant">{line.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-light-on-surface">
                        {line.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>

        {/* D3 Chart 2: Lifecycle Funnel & Conversion Flow */}
        <article className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-col gap-1">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              مسار التدفق المرحلي ورصد الاختناقات (Funnel)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تدرج الطلبة عبر مراحل اللائحة 501 الست — انقر على أي مرحلة للتركيز
            </p>
          </header>

          <div ref={funnelContainerRef} className="relative w-full min-h-[260px]">
            <svg
              ref={funnelSvgRef}
              role="img"
              aria-label="مخطط تدفق مراحل دورة حياة الطلبة"
              className="w-full block overflow-visible"
            />

            {funnelTooltip.visible && (
              <div
                className="pointer-events-none absolute z-20 min-w-[195px] rounded-md border border-light-outline bg-light-surface-container-lowest p-gutter-sm shadow-sm"
                style={{ left: `${funnelTooltip.x}px`, top: `${funnelTooltip.y}px` }}
              >
                <p className="font-label text-label-md text-light-on-surface font-semibold">
                  {funnelTooltip.title}
                </p>
                {funnelTooltip.subtitle && (
                  <p className="font-body text-body-sm text-light-on-surface-variant mb-1">
                    {funnelTooltip.subtitle}
                  </p>
                )}
                <div className="flex flex-col gap-0.5 pt-1 border-t border-light-outline-variant">
                  {funnelTooltip.lines.map((line) => (
                    <div key={line.label} className="flex items-center justify-between gap-2 text-body-sm">
                      <span className="text-light-on-surface-variant">{line.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-light-on-surface">
                        {line.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>
      </section>

      {/* D3 Chart 3: Quality vs. Research Progress Bubble Matrix */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              مصفوفة كفاءة الأقسام: اجتياز الامتحانات مقابل التقدم البحثي (D3)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              يعبّر حجم الدائرة عن عدد المقيدين بالقسم، ويدل اللون على نسبة التعثر/IC مقارنة بأهداف الأكاديمية (85% نجاح · 70% بحث)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md font-label text-label-md text-light-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-success" aria-hidden="true" />
              تعثر منخفض (&le; 7%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-warning" aria-hidden="true" />
              مراقبة (7%–12%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-light-error" aria-hidden="true" />
              اختناق مرتفع (&gt; 12%)
            </span>
          </div>
        </header>

        <div ref={scatterContainerRef} className="relative w-full min-h-[310px]">
          {chartDepartments.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center font-body text-body-md text-light-on-surface-variant">
              لا توجد أقسام متاحة للعرض في المصفوفة ضمن المرشح الحالي.
            </div>
          ) : (
            <svg
              ref={scatterSvgRef}
              role="img"
              aria-label="مخطط فقاعي لمقارنة نسبة النجاح والتقدم البحثي عبر الأقسام"
              className="w-full block overflow-visible"
            />
          )}

          {scatterTooltip.visible && (
            <div
              className="pointer-events-none absolute z-20 min-w-[215px] rounded-md border border-light-outline bg-light-surface-container-lowest p-gutter-sm shadow-sm"
              style={{ left: `${scatterTooltip.x}px`, top: `${scatterTooltip.y}px` }}
            >
              <p className="font-label text-label-md text-light-on-surface font-semibold">
                {scatterTooltip.title}
              </p>
              {scatterTooltip.subtitle && (
                <p className="font-body text-body-sm text-light-on-surface-variant mb-1">
                  {scatterTooltip.subtitle}
                </p>
              )}
              <div className="flex flex-col gap-0.5 pt-1 border-t border-light-outline-variant">
                {scatterTooltip.lines.map((line) => (
                  <div key={line.label} className="flex items-center justify-between gap-2 text-body-sm">
                    <span className="text-light-on-surface-variant">{line.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-light-on-surface">
                      {line.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Drill-Down Tables: Departments Summary vs. Live Tracked Student Lifecycle Cards */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-sm">
          <div role="tablist" aria-label="عرض التفاصيل" className="flex items-center gap-gutter-md overflow-x-auto">
            <button
              role="tab"
              type="button"
              aria-selected={activeDrillTab === 'departments'}
              onClick={() => setActiveDrillTab('departments')}
              className={`pb-gutter-xs border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeDrillTab === 'departments'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              تفاصيل الأقسام العلمية ({schoolFilteredDepartments.length})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeDrillTab === 'students'}
              onClick={() => setActiveDrillTab('students')}
              className={`pb-gutter-xs border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeDrillTab === 'students'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              بطاقات الطلبة المتتبعة لحظياً ({filteredLiveCards.length})
            </button>
          </div>

          <div className="w-full sm:w-72">
            <input
              type="search"
              aria-label="بحث في الأقسام أو الطلبة"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم القسم، الطالب، أو الرقم..."
              className="w-full rounded border-light-outline bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>
        </div>

        {activeDrillTab === 'departments' ? (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    القسم العلمي والمدرسة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإجمالي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    مقررات
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تعثر/IC
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    البحث والمناقشة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تخرج
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    نسبة النجاح / البحث
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    أبرز نقطة اختناق
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {schoolFilteredDepartments.map((dept) => {
                  const bottleneckMeta = STAGE_STYLE_META[dept.bottleneckStage];
                  return (
                    <tr
                      key={dept.id}
                      onClick={() =>
                        setSelectedDeptId((prev) => (prev === dept.id ? 'all' : dept.id))
                      }
                      className={`cursor-pointer transition-colors duration-state-change ${
                        selectedDeptId === dept.id
                          ? 'bg-light-surface-container'
                          : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-semibold text-light-on-surface">
                            {dept.departmentName}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {dept.schoolName} · {dept.headName}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono font-semibold tabular-nums text-light-primary">
                        {dept.totalStudents}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums">
                        {dept.stageCounts.coursework_in_progress}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums text-light-error font-semibold">
                        {dept.stageCounts.academic_review_hold}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums">
                        {dept.stageCounts.research_thesis_stage +
                          dept.stageCounts.defense_committee_ready}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums text-success font-semibold">
                        {dept.stageCounts.graduation_cleared}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums text-body-sm">
                        {dept.examPassRate}% · {dept.avgResearchProgress}%
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={bottleneckMeta.badgeVariant}>
                          {bottleneckMeta.shortLabel}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                {schoolFilteredDepartments.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant"
                    >
                      لا توجد أقسام مطابقة لمعايير البحث الحالية.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الطالب والقيد
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    البرنامج والقسم
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المرحلة الحالية (501)
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الساعات والمعدل
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإنجاز البحثي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    سبب الحالة التلقائي
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredLiveCards.map((card) => {
                  const stageMeta = STAGE_STYLE_META[card.currentStage];
                  const deptId = mapLiveCardToDepartmentId(card);
                  const deptName =
                    allDepartments.find((d) => d.id === deptId)?.departmentName || '';
                  return (
                    <tr key={card.studentId} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-semibold text-light-on-surface">
                            {card.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {card.studentId}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-sm text-light-on-surface">
                            {card.programName}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {deptName}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={stageMeta.badgeVariant}>{stageMeta.shortLabel}</Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums text-body-sm">
                        {card.completedCredits}/{card.requiredCredits} س · GPA {card.gpa}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono tabular-nums font-semibold">
                        {card.researchProgress}%
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant max-w-md">
                        {card.lastTriggerReason}
                      </td>
                    </tr>
                  );
                })}
                {filteredLiveCards.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant"
                    >
                      لا توجد بطاقات طلاب حية مطابقة للمرشحات المختارة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
