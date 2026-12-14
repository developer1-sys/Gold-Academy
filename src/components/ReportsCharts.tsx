import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { ComputedSchoolRow, GradeBandStat } from '../utils/biAnalytics';

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  lines: Array<{ label: string; value: string }>;
}

function useChartContainerWidth(ref: React.RefObject<HTMLDivElement | null>, fallback = 540) {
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
      className="pointer-events-none absolute z-20 min-w-[205px] max-w-[260px] rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-sm shadow-lg"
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

export function SchoolEnrollmentChart({
  rows,
  selectedSchool,
  onSelectSchool,
}: {
  rows: ComputedSchoolRow[];
  selectedSchool: string;
  onSelectSchool: (schoolName: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useChartContainerWidth(containerRef, 560);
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

    if (rows.length === 0) return;

    const isCompact = width < 460;
    const margin = {
      top: 14,
      right: isCompact ? 115 : 165,
      bottom: 32,
      left: 20,
    };
    const rowHeight = 46;
    const innerHeight = Math.max(176, rows.length * rowHeight);
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(150, width - margin.left - margin.right);

    svg
      .attr('width', width)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${width} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const keys = ['mscCount', 'phdCount', 'diplomaCount'] as const;
    const keyMeta: Record<(typeof keys)[number], { label: string; color: string }> = {
      mscCount: { label: 'الماجستير', color: 'var(--color-light-primary)' },
      phdCount: { label: 'الدكتوراه', color: 'var(--color-light-secondary)' },
      diplomaCount: { label: 'الدبلوم العالي', color: 'var(--color-light-tertiary)' },
    };

    const stackData = d3
      .stack<ComputedSchoolRow, (typeof keys)[number]>()
      .keys(keys)
      .value((d, key) => d[key])(rows);

    const maxTotal = Math.max(10, d3.max(rows, (d) => d.totalStudents) || 10);
    const xScale = d3.scaleLinear().domain([0, maxTotal]).nice().range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(rows.map((r) => r.schoolName))
      .range([0, innerHeight])
      .padding(0.3);

    g.append('g')
      .selectAll('line')
      .data(xScale.ticks(isCompact ? 3 : 5))
      .join('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'var(--color-light-outline-variant)')
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.6);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).ticks(isCompact ? 3 : 5));
    xAxisG.select('.domain').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG.selectAll('line').attr('stroke', 'var(--color-light-outline-variant)');
    xAxisG
      .selectAll('text')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');

    g.append('g')
      .selectAll('text.school-label')
      .data(rows)
      .join('text')
      .attr('class', 'school-label')
      .attr('x', innerWidth + 10)
      .attr('y', (d) => (yScale(d.schoolName) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', (d) =>
        selectedSchool === d.schoolName
          ? 'var(--color-light-primary)'
          : 'var(--color-light-on-surface)',
      )
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '11px' : '12px')
      .style('font-weight', (d) => (selectedSchool === d.schoolName ? '700' : '500'))
      .style('cursor', 'pointer')
      .text((d) => d.shortName)
      .on('click', (_e, d) => {
        onSelectSchool(selectedSchool === d.schoolName ? 'all' : d.schoolName);
      });

    const layers = g
      .append('g')
      .selectAll('g.degree-layer')
      .data(stackData)
      .join('g')
      .attr('class', 'degree-layer')
      .attr('fill', (s) => keyMeta[s.key].color);

    layers
      .selectAll('rect')
      .data((s) => s.map((seg) => ({ seg, key: s.key })))
      .join('rect')
      .attr('x', (item) => xScale(item.seg[0]))
      .attr('y', (item) => yScale(item.seg.data.schoolName) ?? 0)
      .attr('width', (item) => Math.max(0, xScale(item.seg[1]) - xScale(item.seg[0])))
      .attr('height', yScale.bandwidth())
      .attr('rx', 2)
      .attr('stroke', 'var(--color-light-surface-container-lowest)')
      .attr('stroke-width', 1)
      .attr('opacity', (item) =>
        selectedSchool === 'all' || selectedSchool === item.seg.data.schoolName ? 0.94 : 0.35,
      )
      .style('cursor', 'pointer')
      .on('mousemove', (event, item) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const d = item.seg.data;
        setTooltip({
          visible: true,
          x: Math.min(rect.width - 235, Math.max(8, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 12),
          title: d.schoolName,
          subtitle: `${keyMeta[item.key].label} · انقر للتصفية`,
          lines: [
            { label: 'إجمالي المقيدين', value: d.totalStudents.toLocaleString('en-US') },
            { label: 'الماجستير', value: d.mscCount.toLocaleString('en-US') },
            { label: 'الدكتوراه', value: d.phdCount.toLocaleString('en-US') },
            { label: 'الدبلوم العالي', value: d.diplomaCount.toLocaleString('en-US') },
            { label: 'نسبة النجاح', value: `${d.passRate}%` },
          ],
        });
      })
      .on('mouseleave', () => setTooltip((prev) => ({ ...prev, visible: false })))
      .on('click', (_e, item) => {
        const sName = item.seg.data.schoolName;
        onSelectSchool(selectedSchool === sName ? 'all' : sName);
      });
  }, [rows, width, selectedSchool, onSelectSchool]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden">
      <svg ref={svgRef} className="block w-full" aria-label="توزيع الطلبة عبر المدارس العلمية" />
      <ChartTooltip tooltip={tooltip} />
    </div>
  );
}

export function GradeDistributionChart({
  bands,
  passThreshold,
}: {
  bands: GradeBandStat[];
  passThreshold: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useChartContainerWidth(containerRef, 520);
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

    if (bands.length === 0) return;

    const isCompact = width < 440;
    const margin = {
      top: 16,
      right: isCompact ? 120 : 155,
      bottom: 28,
      left: 56,
    };
    const rowHeight = 42;
    const innerHeight = bands.length * rowHeight;
    const totalHeight = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(140, width - margin.left - margin.right);

    svg
      .attr('width', width)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${width} ${totalHeight}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const toneColor = (tone: GradeBandStat['tone']) => {
      switch (tone) {
        case 'success':
          return 'var(--color-success)';
        case 'primary':
          return 'var(--color-light-primary)';
        case 'secondary':
          return 'var(--color-light-secondary)';
        case 'warning':
          return 'var(--color-warning)';
        case 'error':
        default:
          return 'var(--color-light-error)';
      }
    };

    const maxCount = Math.max(4, d3.max(bands, (b) => b.count) || 4);
    const xScale = d3.scaleLinear().domain([0, maxCount]).nice().range([0, innerWidth]);
    const yScale = d3
      .scaleBand<string>()
      .domain(bands.map((b) => b.key))
      .range([0, innerHeight])
      .padding(0.28);

    // Background tracks
    g.append('g')
      .selectAll('rect.track')
      .data(bands)
      .join('rect')
      .attr('x', 0)
      .attr('y', (b) => yScale(b.key) ?? 0)
      .attr('width', innerWidth)
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', 'var(--color-light-surface-container-high)')
      .attr('opacity', 0.65);

    // Value bars
    g.append('g')
      .selectAll('rect.bar')
      .data(bands)
      .join('rect')
      .attr('x', 0)
      .attr('y', (b) => yScale(b.key) ?? 0)
      .attr('width', (b) => (b.count > 0 ? Math.max(8, xScale(b.count)) : 0))
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', (b) => toneColor(b.tone))
      .attr('opacity', 0.92)
      .style('cursor', 'pointer')
      .on('mousemove', (event, b) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        setTooltip({
          visible: true,
          x: Math.min(rect.width - 220, Math.max(8, event.clientX - rect.left + 12)),
          y: Math.max(8, event.clientY - rect.top - 12),
          title: b.label,
          subtitle: `النطاق: ${b.rangeLabel} · حد النجاح: ${passThreshold}%`,
          lines: [
            { label: 'عدد المقررات المرصودة', value: `${b.count}` },
            { label: 'النسبة المئوية', value: `${b.percentage}%` },
          ],
        });
      })
      .on('mouseleave', () => setTooltip((prev) => ({ ...prev, visible: false })));

    // Labels on right
    g.append('g')
      .selectAll('text.band-name')
      .data(bands)
      .join('text')
      .attr('x', innerWidth + 10)
      .attr('y', (b) => (yScale(b.key) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', 'var(--color-light-on-surface)')
      .style('font-family', 'var(--font-body)')
      .style('font-size', isCompact ? '11px' : '12px')
      .style('font-weight', '600')
      .text((b) => b.label);

    // Counts on left
    g.append('g')
      .selectAll('text.band-val')
      .data(bands)
      .join('text')
      .attr('x', -8)
      .attr('y', (b) => (yScale(b.key) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--color-light-on-surface-variant)')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px')
      .style('font-weight', '600')
      .text((b) => `${b.count} (${b.percentage}%)`);
  }, [bands, width, passThreshold]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden">
      <svg ref={svgRef} className="block w-full" aria-label="توزيع الدرجات المعتمدة" />
      <ChartTooltip tooltip={tooltip} />
    </div>
  );
}
