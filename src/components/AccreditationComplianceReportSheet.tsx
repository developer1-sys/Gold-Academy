import { GpaIntegrityNotice } from './GpaIntegrityNotice';
import { AcademyLogo } from './PortalLayout';
import { AccreditationComplianceReportData } from '../utils/accreditationCompliance';

interface AccreditationComplianceReportSheetProps {
  report: AccreditationComplianceReportData;
  docLang: 'ar' | 'en';
  includeQr: boolean;
  includeSeal: boolean;
  includeSignatures: boolean;
  zoomPercent?: number;
  maxWidthOverrideClass?: string;
}

export function AccreditationComplianceReportSheet({
  report,
  docLang,
  includeQr,
  includeSeal,
  includeSignatures,
  zoomPercent = 100,
  maxWidthOverrideClass,
}: AccreditationComplianceReportSheetProps) {
  const isEn = docLang === 'en';
  const widthClass =
    maxWidthOverrideClass ||
    (zoomPercent <= 90 ? 'max-w-2xl' : zoomPercent >= 110 ? 'max-w-5xl' : 'max-w-4xl');

  const scopeLabel =
    report.schoolScope === 'all'
      ? isEn
        ? `All ${report.summaryMetrics.schoolsCount} Academic Schools (Institution-Wide)`
        : `كافة المدارس العلمية (${report.summaryMetrics.schoolsCount} مدارس · ${report.summaryMetrics.departmentsCount} قسماً)`
      : report.schoolScope;

  return (
    <article
      dir={isEn ? 'ltr' : 'rtl'}
      className={`print-a4-sheet w-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-xl flex flex-col gap-gutter-lg transition-all ${widthClass}`}
    >
      {/* Official Institutional A4 Letterhead */}
      <header className="print-avoid-break flex items-start justify-between gap-gutter-md pb-gutter-md border-b-2 border-light-primary">
        <div className="flex items-center gap-gutter-sm">
          <AcademyLogo sizeClass="w-16 h-16" />
          <div className="flex flex-col gap-0.5">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {isEn
                ? 'State of Libya · Ministry of Higher Education & Scientific Research'
                : 'دولة ليبيا · وزارة التعليم العالي والبحث العلمي'}
            </span>
            <h3 className="font-headline text-title-lg text-light-primary leading-tight">
              {isEn
                ? 'Libyan Academy for Graduate Studies — Janzour'
                : 'الأكاديمية الليبية للدراسات العليا — جنزور'}
            </h3>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {isEn
                ? 'Office of the Vice President for Academic Affairs · Quality Assurance & Regulation 501'
                : 'مكتب وكيل الشؤون العلمية · منظومة الاعتماد الأكاديمي واللائحة 501'}
            </span>
          </div>
        </div>

        <div className={`flex flex-col gap-1 ${isEn ? 'items-end text-right' : 'items-end text-left'}`}>
          <span className="font-label text-label-sm text-success">
            {isEn ? 'EXECUTIVE COMPLIANCE REPORT' : 'تقرير قيادي معتمد للتصدير'}
          </span>
          <span className="font-mono text-body-sm text-light-on-surface tabular-nums">
            {report.refCode}
          </span>
          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
            {report.termLabel} · {report.generatedDateIso}
          </span>
        </div>
      </header>

      {/* Document Title & Overall Accreditation Readiness Banner */}
      <section className="print-avoid-break flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
          <h4 className="font-headline text-headline-md text-light-on-surface">
            {isEn
              ? 'Academic Accreditation & Institutional Compliance Report'
              : 'تقرير الاعتماد الأكاديمي والامتثال المؤسسي الشامل'}
          </h4>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isEn ? 'A4 Official Executive PDF' : 'نموذج التصدير القياسي A4'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-sm bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
          <div className="sm:col-span-2">
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              {isEn ? 'Institutional Scope' : 'النطاق المؤسسي للتدقيق'}
            </span>
            <span className="font-body text-title-md text-light-on-surface block">
              {scopeLabel}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {isEn ? report.readinessLabelEn : report.readinessLabelAr}
            </span>
          </div>

          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              {isEn ? 'Institutional / Programmatic' : 'الاعتماد المؤسسي / البرامجي'}
            </span>
            <span
              className={`font-mono text-headline-lg tabular-nums block ${
                report.readinessStatus === 'accredited_ready'
                  ? 'text-success'
                  : report.readinessStatus === 'conditional'
                    ? 'text-warning'
                    : 'text-light-error'
              }`}
            >
              {report.institutionalAccreditationPct}% / {report.programmaticAccreditationPct}%
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {isEn ? 'Overall Index' : 'المؤشر الموحد'}: {report.overallScore}%
            </span>
          </div>

          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              {isEn ? 'SoD Governance' : 'سلامة الفصل بين المهام'}
            </span>
            <span
              className={`font-mono text-title-md tabular-nums block ${
                report.summaryMetrics.sodViolationsCount === 0 ? 'text-success' : 'text-light-error'
              }`}
            >
              {report.summaryMetrics.sodViolationsCount === 0
                ? isEn
                  ? '0 Conflicts'
                  : '0 تعارضات'
                : isEn
                  ? `${report.summaryMetrics.sodViolationsCount} Conflicts`
                  : `${report.summaryMetrics.sodViolationsCount} تعارض`}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {report.summaryMetrics.auditTrailTotalCount} {isEn ? 'audit entries' : 'قيد تدقيق'}
            </span>
          </div>
        </div>
      </section>

      {/* Executive KPI Strip */}
      <section className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
        <div className="border border-light-outline-variant rounded p-gutter-sm">
          <span className="font-label text-label-sm text-light-on-surface-variant block">
            {isEn ? 'Enrolled Students & Avg GPA' : 'المقيدون ومتوسط المعدل'}
          </span>
          <span className="font-mono text-title-md text-light-primary tabular-nums block">
            {report.summaryMetrics.totalStudents.toLocaleString('en-US')}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            GPA {report.summaryMetrics.weightedAvgGpa.toFixed(2)} · {report.summaryMetrics.avgPassRate}%{' '}
            {isEn ? 'pass' : 'نجاح'}
          </span>
        </div>

        <div className="border border-light-outline-variant rounded p-gutter-sm">
          <span className="font-label text-label-sm text-light-on-surface-variant block">
            {isEn ? 'Faculty & Permanent Ratio' : 'هيئة التدريس ونسبة القارّين'}
          </span>
          <span className="font-mono text-title-md text-light-on-surface tabular-nums block">
            {report.summaryMetrics.totalFaculty} ({report.summaryMetrics.permanentFacultyPct}%)
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {report.summaryMetrics.phdOrFullProfCount} {isEn ? 'Prof / Assoc. Prof' : 'أستاذ / مشارك'}
          </span>
        </div>

        <div className="border border-light-outline-variant rounded p-gutter-sm">
          <span className="font-label text-label-sm text-light-on-surface-variant block">
            {isEn ? 'Sealed Grade Sheets' : 'كشوف الدرجات المختومة'}
          </span>
          <span className="font-mono text-title-md text-success tabular-nums block">
            {report.summaryMetrics.sealedGradeSheetsCount} / {report.summaryMetrics.totalGradeSheetsCount}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {isEn ? 'Attendance' : 'التزام الحضور'}: {report.summaryMetrics.attendanceCompliancePct}%
          </span>
        </div>

        <div className="border border-light-outline-variant rounded p-gutter-sm">
          <span className="font-label text-label-sm text-light-on-surface-variant block">
            {isEn ? 'Research & Similarity' : 'البحوث ونسبة الاستلال'}
          </span>
          <span className="font-mono text-title-md text-light-on-surface tabular-nums block">
            {report.summaryMetrics.avgResearchProgress}%
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {isEn ? 'Avg Similarity' : 'متوسط الاستلال'}: {report.summaryMetrics.avgPlagiarismRate}%
          </span>
        </div>
      </section>

      {/* Section 1: 5 Institutional Accreditation & Compliance Pillars */}
      <section className="print-avoid-break flex flex-col gap-gutter-xs">
        <h5 className="font-label text-label-md text-light-primary">
          {isEn
            ? '1. Accreditation Standards Compliance Matrix (Regulation 501)'
            : '1. مصفوفة الامتثال لمعايير الاعتماد الأكاديمي (اللائحة 501)'}
        </h5>
        <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Code' : 'المعيار'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Accreditation Standard & Benchmark' : 'محور الاعتماد والمرجعية التنظيمية'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Live Evidence Summary' : 'الشواهد والأرقام الحية'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Score' : 'الامتثال'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Verdict' : 'التقييم'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {report.pillars.map((pillar) => (
                <tr key={pillar.id}>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-primary tabular-nums whitespace-nowrap">
                    {pillar.code}
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-body text-body-sm">
                    <span className="font-semibold text-light-on-surface block">
                      {isEn ? pillar.enTitle : pillar.arTitle}
                    </span>
                    <span className="text-light-on-surface-variant">
                      {isEn ? pillar.regulationRefEn : pillar.regulationRefAr}
                    </span>
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                    {isEn ? pillar.liveSummaryEn : pillar.liveSummaryAr}
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm font-bold tabular-nums whitespace-nowrap">
                    {pillar.score}%
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-label text-label-sm whitespace-nowrap">
                    <span
                      className={
                        pillar.status === 'compliant'
                          ? 'text-success'
                          : pillar.status === 'attention'
                            ? 'text-warning'
                            : 'text-light-error'
                      }
                    >
                      {pillar.status === 'compliant'
                        ? isEn
                          ? 'Compliant'
                          : 'مستوفٍ'
                        : pillar.status === 'attention'
                          ? isEn
                            ? 'In Progress'
                            : 'قيد الاستكمال'
                          : isEn
                            ? 'Action Needed'
                            : 'يتطلب معالجة'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: School-by-School Institutional Comparison */}
      <section className="print-avoid-break flex flex-col gap-gutter-xs">
        <h5 className="font-label text-label-md text-light-primary">
          {isEn
            ? `2. Comparative Compliance Across ${report.schoolRows.length} Scientific Schools`
            : `2. المقارنة المؤسسية لمؤشرات الجودة عبر المدارس العلمية (${report.schoolRows.length} مدارس)`}
        </h5>
        <div className="w-full overflow-x-auto border border-light-outline-variant rounded">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'School' : 'المدرسة العلمية'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Students' : 'الطلبة'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Pass Rate' : 'نسبة النجاح'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Avg GPA' : 'متوسط GPA'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Faculty (Perm.)' : 'التدريس (قارّ)'}
                </th>
                <th scope="col" className="px-gutter-sm py-gutter-xs font-label text-label-sm">
                  {isEn ? 'Collection' : 'التحصيل'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {report.schoolRows.map((row) => (
                <tr key={row.schoolName}>
                  <td className="px-gutter-sm py-gutter-xs font-body text-body-sm font-semibold text-light-on-surface">
                    {row.schoolName}
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                    {row.totalStudents.toLocaleString('en-US')}
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm text-success tabular-nums">
                    {row.passRate}%
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                    {row.avgGpa.toFixed(2)}
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                    {row.facultyCount} ({row.permanentFacultyCount})
                  </td>
                  <td className="px-gutter-sm py-gutter-xs font-mono text-body-sm tabular-nums">
                    {row.collectionRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Curriculum Chain & Regulation 501 Policy Controls */}
      <section className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <div className="border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
          <h5 className="font-label text-label-md text-light-primary">
            {isEn
              ? '3A. Curriculum Approval Pipeline (Fall 2026)'
              : '3أ. سلسلة اعتماد الخطط والمناهج الدراسية'}
          </h5>
          <div className="flex flex-col gap-1.5">
            {report.curriculumPipeline.map((step) => (
              <div
                key={step.labelAr}
                className="flex items-center justify-between gap-2 text-body-sm border-b border-light-outline-variant/60 pb-1 last:border-b-0 last:pb-0"
              >
                <span className="font-body text-light-on-surface">
                  {isEn ? step.labelEn : step.labelAr}
                </span>
                <span className={`font-label text-label-sm ${step.met ? 'text-success' : 'text-warning'}`}>
                  {step.met ? (isEn ? 'Verified' : 'معتمد') : isEn ? 'Pending' : 'قيد الانتظار'}
                </span>
              </div>
            ))}
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant pt-1 tabular-nums">
            {isEn
              ? `Offered courses: ${report.summaryMetrics.offeredCoursesCount} · Syllabi ratified: ${report.summaryMetrics.approvedSyllabiCount}/${report.summaryMetrics.totalSyllabiCount} · Equivalencies: ${report.summaryMetrics.approvedEquivalenciesCount}/${report.summaryMetrics.totalEquivalenciesCount}`
              : `المقررات المطروحة: ${report.summaryMetrics.offeredCoursesCount} · المفردات المعتمدة: ${report.summaryMetrics.approvedSyllabiCount}/${report.summaryMetrics.totalSyllabiCount} · المعادلات: ${report.summaryMetrics.approvedEquivalenciesCount}/${report.summaryMetrics.totalEquivalenciesCount}`}
          </p>
        </div>

        <div className="border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
          <h5 className="font-label text-label-md text-light-primary">
            {isEn
              ? '3B. Regulation 501 Enforcement Thresholds'
              : '3ب. الضوابط الآلية الفاعلة للائحة 501'}
          </h5>
          <div className="grid grid-cols-2 gap-gutter-xs font-body text-body-sm">
            <div>
              <span className="text-light-on-surface-variant block">
                {isEn ? 'Minimum Pass Grade' : 'الحد الأدنى للنجاح'}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {report.researchPolicyThresholds.minPassScore}%
              </span>
            </div>
            <div>
              <span className="text-light-on-surface-variant block">
                {isEn ? 'Minimum Attendance' : 'نسبة الحضور الملزمة'}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {report.researchPolicyThresholds.minAttendancePct}% (
                {isEn ? 'Warn' : 'إنذار'} &lt; {report.researchPolicyThresholds.warningAttendancePct}%)
              </span>
            </div>
            <div>
              <span className="text-light-on-surface-variant block">
                {isEn ? 'Academic Warning GPA' : 'عتبة الإنذار الأكاديمي'}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                &lt; {report.researchPolicyThresholds.warningGpaThreshold.toFixed(2)} (Max{' '}
                {report.researchPolicyThresholds.maxAllowedWarnings})
              </span>
            </div>
            <div>
              <span className="text-light-on-surface-variant block">
                {isEn ? 'Defense Readiness' : 'جاهزية المناقشة والرسالة'}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                ≥ {report.researchPolicyThresholds.minThesisProgressForDefense}% ·{' '}
                {report.summaryMetrics.libraryDepositedCount} {isEn ? 'deposited' : 'مودعة'}
              </span>
            </div>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant pt-1 tabular-nums">
            {isEn
              ? `Attendance tracked records: ${report.summaryMetrics.attendanceTrackedStudents} · Warnings: ${report.summaryMetrics.attendanceWarningCount} · Barred from Final: ${report.summaryMetrics.attendanceBarredCount}`
              : `حالات الحضور المرصودة: ${report.summaryMetrics.attendanceTrackedStudents} · إنذارات غياب: ${report.summaryMetrics.attendanceWarningCount} · محروم من النهائي: ${report.summaryMetrics.attendanceBarredCount}`}
          </p>
        </div>
      </section>

      {/* Section 4: Governance Findings & Corrective Actions */}
      <section className="print-avoid-break flex flex-col gap-gutter-xs">
        <h5 className="font-label text-label-md text-light-primary">
          {isEn
            ? '4. Institutional Audit Findings & Executive Action Items'
            : '4. الملاحظات الرقابية وتوصيات الاستيفاء التنفيذية'}
        </h5>
        <div className="border border-light-outline-variant rounded divide-y divide-light-outline-variant">
          {report.findings.map((item) => (
            <div key={item.id} className="p-gutter-sm flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-label text-label-sm ${
                      item.severity === 'high'
                        ? 'text-light-error'
                        : item.severity === 'medium'
                          ? 'text-warning'
                          : 'text-success'
                    }`}
                  >
                    [{isEn ? item.pillarEn : item.pillarAr}]
                  </span>
                  <span className="font-body text-body-sm font-semibold text-light-on-surface">
                    {isEn ? item.titleEn : item.titleAr}
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {isEn ? item.detailEn : item.detailAr}
                </span>
              </div>
              <span className="font-label text-label-sm text-light-primary shrink-0">
                {isEn ? item.actionEn : item.actionAr}
              </span>
            </div>
          ))}
        </div>
      </section>

      <GpaIntegrityNotice variant="compact" lang={docLang} className="print-avoid-break" />

      {/* Multi-Role Signatories Block */}
      {includeSignatures && (
        <section
          aria-label={isEn ? 'Official Executive Signatories' : 'حقول التوقيع والاعتماد الرسمي'}
          className="print-avoid-break grid grid-cols-3 gap-gutter-md pt-gutter-md border-t border-light-outline-variant text-center"
        >
          <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {isEn ? 'Quality & Accreditation Office' : 'مكتب ضمان الجودة والاعتماد'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
              {isEn ? 'Verified Compliance Audit' : 'مراجعة وتدقيق الامتثال'}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {isEn ? 'Office of General Registrar' : 'مكتب المسجل العام'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
              أ. مروان عبد السلام القماطي
            </span>
          </div>

          <div className="flex flex-col gap-gutter-lg p-gutter-sm rounded border border-dashed border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {isEn ? 'Vice President for Academic Affairs' : 'وكيل الشؤون العلمية'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface border-t border-light-outline-variant pt-1">
              أ.د. نوري عمر العماري
            </span>
          </div>
        </section>
      )}

      {/* Document Footer with QR & Official Stamp */}
      <footer className="print-avoid-break pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-md">
        {includeQr ? (
          <div className="flex items-center gap-gutter-sm">
            <div className="p-2 rounded border border-light-outline-variant bg-light-surface-container-low">
              <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
                qr_code_2
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface">
                {isEn ? 'Digital QR Verification' : 'التحقق الإلكتروني الفوري (QR)'}
              </span>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {report.refCode}
              </span>
            </div>
          </div>
        ) : (
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isEn
              ? 'Official Executive Compliance Report — Regulation 501'
              : 'نسخة رسمية للاعتماد الأكاديمي — اللائحة 501'}
          </span>
        )}

        {includeSeal && (
          <div className="px-gutter-md py-gutter-xs rounded-sm border-2 border-light-primary/70 text-light-primary text-center">
            <span className="font-label text-label-md block">
              {isEn
                ? 'Vice President for Academic Affairs Seal'
                : 'ختم الاعتماد — وكالة الشؤون العلمية'}
            </span>
            <span className="font-mono text-label-sm tabular-nums">
              {isEn ? 'Janzour · 2026' : 'جنزور · 2026'}
            </span>
          </div>
        )}
      </footer>
    </article>
  );
}
