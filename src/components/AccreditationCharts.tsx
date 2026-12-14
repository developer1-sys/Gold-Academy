import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { normalizeAcademySchoolName } from '../data/academyCatalog';
import {
  AccreditationPillarMetric,
  ProgramAccreditationMetric,
  SchoolAccreditationMetric,
} from '../utils/accreditationCompliance';

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  lines: Array<{ label: string; value: string }>;
}

function useContainerWidth(ref: React.RefObject<HTMLDivElement | null>, fallback = 520) {
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);

  return width;
}

function ChartTooltip({ tooltip }: { tooltip: TooltipState }) {
  if (!tooltip.visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
      className="pointer-events-none absolute z-20 min-w-[215px] max-w-[280px] rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-sm shadow-lg"
    >
      <p className="font-headline text-label-md text-light-on-surface">{tooltip.title}</p>
      {tooltip.subtitle && (
        <p className="font-body text-label-sm text-light-on-surface-variant">{tooltip.subtitle}</p>
      )}
      <div className="mt-1.5 flex flex-col gap-1 border-t border-light-outline-variant/60 pt-1.5">
        {tooltip.lines.map((line) => (
          <div key={line.label} className="flex items-center justify-between gap-2 text-body-sm">
            <span className="text-light-on-surface-variant">{line.label}</span>
            <span className="font-mono font-bold text-light-on-surface tabular-nums">
              {line.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AccreditationRadialRing({
  percentage,
  label,
  sublabel,
  tone,
}: {
  percentage: number;
  label: string;
  sublabel: string;
  tone: 'primary' | 'secondary' | 'success' | 'warning';
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const size = 104;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    tone === 'success'
      ? 'var(--color-success)'
      : tone === 'warning'
        ? 'var(--color-warning)'
        : tone === 'secondary'
          ? 'var(--color-light-secondary)'
          : 'var(--color-light-primary)';

  return (
    <div className="flex items-center gap-gutter-md">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-label={`${label}: ${clamped}%`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-light-surface-container-high)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-title-lg font-bold text-light-on-surface tabular-nums">
            {clamped}%
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="font-label text-label-md text-light-on-surface">{label}</span>
        <span className="font-body text-body-sm text-light-on-surface-variant">{sublabel}</span>
      </div>
    </div>
  );
}

export function AccreditationPillarsBenchmarkChart({
  pillars,
  benchmarkTarget = 85,
}: {
  pillars: AccreditationPillarMetric[];
  benchmarkTarget?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useContainerWidth(containerRef, 560);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    lines: [],
  });

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (pillars.length === 0) return;

    const isCompact = width < 460;
    const margin = {
      top: 22,
      right: isCompact ? 135 : 210,
      bottom: 28,
      left: 52,
    };
    const rowHeight = 46;
    const innerHeight = pillars.length * rowHeight;
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(130, width - margin.left - margin.right);

    svg
      .attr('width', width)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${width} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(pillars.map((p) => p.code))
      .range([0, innerHeight])
      .padding(0.32);

    const statusColor = (status: AccreditationPillarMetric['status']) => {
      if (status === 'compliant') return 'var(--color-success)';
      if (status === 'attention') return 'var(--color-warning)';
      return 'var(--color-light-error)';
    };

    // Gridlines
    g.append('g')
      .selectAll('line')
      .data([25, 50, 75, 100])
      .join('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'var(--color-light-outline-variant)')
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.55);

    // Track bars
    g.append('g')
      .selectAll('rect.track')
      .data(pillars)
      .join('rect')
      .attr('x', 0)
      .attr('y', (p) => yScale(p.code) ?? 0)
      .attr('width', innerWidth)
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', 'var(--color-light-surface-container-high)')
      .attr('opacity', 0.7);

    // Score bars
    g.append('g')
      .selectAll('rect.bar')
      .data(pillars)
      .join('rect')
      .attr('x', 0)
      .attr('y', (p) => yScale(p.code) ?? 0)
      .attr('width', (p) => Math.max(6, xScale(p.score)))
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', (p) => statusColor(p.status))
      .attr('opacity', 0.92)
      .style('cursor', 'pointer')
      .on('mousemove', (event, p) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const delta = p.score - benchmarkTarget;
        setTooltip({
          visible: true,
          x: Math.min(rect.width - 255, Math.max(8, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 12),
          title: `${p.code} — ${p.arTitle}`,
          subtitle: p.regulationRefAr,
          lines: [
            { label: 'نسبة التحقق الحالية', value: `${p.score}%` },
            { label: 'عتبة الاعتماد المستهدفة', value: `${benchmarkTarget}%` },
            {
              label: 'الفارق عن المستهدف',
              value: delta >= 0 ? `+${delta}%` : `${delta}%`,
            },
            { label: 'المعيار المرجعي', value: p.benchmarkAr },
          ],
        });
      })
      .on('mouseleave', () => setTooltip((prev) => ({ ...prev, visible: false })));

    // Benchmark threshold line (85%)
    const targetX = xScale(benchmarkTarget);
    g.append('line')
      .attr('x1', targetX)
      .attr('x2', targetX)
      .attr('y1', -6)
      .attr('y2', innerHeight + 4)
      .attr('stroke', 'var(--color-light-primary)')
      .attr('stroke-width', 1.75)
      .attr('stroke-dasharray', '4,3');

    g.append('text')
      .attr('x', targetX)
      .attr('y', -10)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--color-light-primary)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px')
      .style('font-weight', '700')
      .text(`هدف ${benchmarkTarget}%`);

    // Pillar labels on right
    g.append('g')
      .selectAll('text.pillar-label')
      .data(pillars)
      .join('text')
      .attr('x', innerWidth + 10)
      .attr('y', (p) => (yScale(p.code) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', 'var(--color-light-on-surface)')
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '10.5px' : '12px')
      .style('font-weight', '600')
      .text((p) => {
        const maxLen = isCompact ? 19 : 30;
        const label = `${p.code}: ${p.arTitle}`;
        return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
      });

    // Score readouts on left
    g.append('g')
      .selectAll('text.pillar-val')
      .data(pillars)
      .join('text')
      .attr('x', -8)
      .attr('y', (p) => (yScale(p.code) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--color-light-on-surface)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '12px')
      .style('font-weight', '700')
      .text((p) => `${p.score}%`);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).tickValues([0, 25, 50, 75, 100]).tickFormat((d) => `${d}%`));
    xAxisG.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');
  }, [pillars, width, benchmarkTarget]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden">
      <svg
        ref={svgRef}
        className="block w-full"
        aria-label="مؤشرات الامتثال لمحاور الاعتماد الأكاديمي الخمسة مقارنة بالهدف"
      />
      <ChartTooltip tooltip={tooltip} />
    </div>
  );
}

export function SchoolAndProgramAccreditationChart({
  mode,
  schoolMetrics,
  programMetrics,
  selectedSchool,
  onSelectSchool,
}: {
  mode: 'schools' | 'programs';
  schoolMetrics: SchoolAccreditationMetric[];
  programMetrics: ProgramAccreditationMetric[];
  selectedSchool: string;
  onSelectSchool: (schoolName: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useContainerWidth(containerRef, 560);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    lines: [],
  });

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const isCompact = width < 460;
    const margin = {
      top: 16,
      right: isCompact ? 132 : 200,
      bottom: 28,
      left: 56,
    };

    const normalizedSelected =
      selectedSchool === 'all' ? 'all' : normalizeAcademySchoolName(selectedSchool);

    interface ChartRowItem {
      key: string;
      label: string;
      primaryVal: number;
      secondaryVal: number;
      isSelected: boolean;
      dimmed: boolean;
      rawSchool?: SchoolAccreditationMetric;
      rawProgram?: ProgramAccreditationMetric;
    }

    const items: ChartRowItem[] =
      mode === 'schools'
        ? schoolMetrics.map((s) => ({
            key: s.schoolName,
            label: s.shortName,
            primaryVal: s.institutionalPct,
            secondaryVal: s.programmaticPct,
            isSelected: normalizedSelected === s.schoolName,
            dimmed: normalizedSelected !== 'all' && normalizedSelected !== s.schoolName,
            rawSchool: s,
            rawProgram: undefined,
          }))
        : programMetrics.map((p) => ({
            key: p.id,
            label: p.titleAr,
            primaryVal: p.overallPct,
            secondaryVal: p.curriculumPct,
            isSelected: false,
            dimmed: false,
            rawSchool: undefined,
            rawProgram: p,
          }));

    if (items.length === 0) return;

    const rowHeight = items.length > 6 ? 42 : 50;
    const innerHeight = items.length * rowHeight;
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(130, width - margin.left - margin.right);

    svg
      .attr('width', width)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${width} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(items.map((i) => i.key))
      .range([0, innerHeight])
      .padding(0.24);
    const subScale = d3
      .scaleBand<'primary' | 'secondary'>()
      .domain(['primary', 'secondary'])
      .range([0, yScale.bandwidth()])
      .padding(0.18);

    // Gridlines
    g.append('g')
      .selectAll('line')
      .data([25, 50, 75, 85, 100])
      .join('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', (d) =>
        d === 85 ? 'var(--color-light-primary)' : 'var(--color-light-outline-variant)',
      )
      .attr('stroke-dasharray', (d) => (d === 85 ? '4,3' : '3,3'))
      .attr('opacity', (d) => (d === 85 ? 0.85 : 0.55));

    const groups = g
      .selectAll('g.series-row')
      .data(items)
      .join('g')
      .attr('transform', (d) => `translate(0,${yScale(d.key) ?? 0})`)
      .attr('opacity', (d) => (d.dimmed ? 0.35 : 1));

    // Bar 1 (Institutional / Program Overall)
    groups
      .append('rect')
      .attr('x', 0)
      .attr('y', subScale('primary') ?? 0)
      .attr('width', (d) => Math.max(6, xScale(d.primaryVal)))
      .attr('height', subScale.bandwidth())
      .attr('rx', 3)
      .attr('fill', 'var(--color-light-primary)')
      .style('cursor', 'pointer')
      .on('mousemove', (event, d) => showItemTooltip(event, d))
      .on('mouseleave', () => setTooltip((prev) => ({ ...prev, visible: false })))
      .on('click', (_e, d) => {
        if (mode === 'schools') {
          onSelectSchool(selectedSchool === d.key ? 'all' : d.key);
        }
      });

    // Bar 2 (Programmatic / Curriculum Chain)
    groups
      .append('rect')
      .attr('x', 0)
      .attr('y', subScale('secondary') ?? 0)
      .attr('width', (d) => Math.max(6, xScale(d.secondaryVal)))
      .attr('height', subScale.bandwidth())
      .attr('rx', 3)
      .attr('fill', 'var(--color-light-secondary)')
      .style('cursor', 'pointer')
      .on('mousemove', (event, d) => showItemTooltip(event, d))
      .on('mouseleave', () => setTooltip((prev) => ({ ...prev, visible: false })))
      .on('click', (_e, d) => {
        if (mode === 'schools') {
          onSelectSchool(selectedSchool === d.key ? 'all' : d.key);
        }
      });

    function showItemTooltip(event: MouseEvent, d: (typeof items)[number]) {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (d.rawSchool) {
        const s = d.rawSchool;
        setTooltip({
          visible: true,
          x: Math.min(rect.width - 245, Math.max(8, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 12),
          title: s.schoolName,
          subtitle: 'انقر للتصفية الفورية عبر اللوحة والتقرير',
          lines: [
            { label: 'جاهزية الاعتماد المؤسسي', value: `${s.institutionalPct}%` },
            { label: 'جاهزية الاعتماد البرامجي', value: `${s.programmaticPct}%` },
            { label: 'الأقسام / البرامج العلمية', value: `${s.departmentsCount} أقسام · ${s.programsCount} برامج` },
            { label: 'نسبة الكادر القارّ', value: `${s.permanentFacultyPct}%` },
            { label: 'ختم كشوف الدرجات', value: `${s.sealedSheetsPct}%` },
            { label: 'متوسط المعدل (GPA)', value: s.avgGpa.toFixed(2) },
          ],
        });
      } else if (d.rawProgram) {
        const p = d.rawProgram;
        setTooltip({
          visible: true,
          x: Math.min(rect.width - 245, Math.max(8, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 12),
          title: p.titleAr,
          subtitle: p.schoolName,
          lines: [
            { label: 'نسبة الاعتماد البرامجي الكلية', value: `${p.overallPct}%` },
            { label: 'اعتماد الخطة الدراسية', value: `${p.curriculumPct}%` },
            { label: 'تغطية المفردات المعتمدة', value: `${p.syllabusPct}%` },
            { label: 'جاهزية التقييم والامتحانات', value: `${p.assessmentPct}%` },
          ],
        });
      }
    }

    // Labels on right
    g.append('g')
      .selectAll('text.row-label')
      .data(items)
      .join('text')
      .attr('x', innerWidth + 10)
      .attr('y', (d) => (yScale(d.key) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', (d) =>
        d.isSelected ? 'var(--color-light-primary)' : 'var(--color-light-on-surface)',
      )
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '10.5px' : '12px')
      .style('font-weight', (d) => (d.isSelected ? '700' : '600'))
      .style('cursor', mode === 'schools' ? 'pointer' : 'default')
      .text((d) => {
        const maxLen = isCompact ? 18 : 26;
        return d.label.length > maxLen ? `${d.label.slice(0, maxLen - 1)}…` : d.label;
      })
      .on('click', (_e, d) => {
        if (mode === 'schools') {
          onSelectSchool(selectedSchool === d.key ? 'all' : d.key);
        }
      });

    // Dual readouts on left
    g.append('g')
      .selectAll('text.row-val')
      .data(items)
      .join('text')
      .attr('x', -8)
      .attr('y', (d) => (yScale(d.key) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px')
      .style('font-weight', '600')
      .text((d) => `${d.primaryVal}% / ${d.secondaryVal}%`);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).tickValues([0, 25, 50, 75, 100]).tickFormat((d) => `${d}%`));
    xAxisG.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');
  }, [mode, schoolMetrics, programMetrics, width, selectedSchool, onSelectSchool]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden">
      <svg
        ref={svgRef}
        className="block w-full"
        aria-label={
          mode === 'schools'
            ? 'مقارنة الاعتماد المؤسسي والبرامجي حسب المدرسة العلمية'
            : 'تقدم الاعتماد البرامجي حسب المسارات الأكاديمية'
        }
      />
      <ChartTooltip tooltip={tooltip} />
    </div>
  );
}
