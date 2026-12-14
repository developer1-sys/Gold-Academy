import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { GradeDistributionChart, SchoolEnrollmentChart } from '../components/ReportsCharts';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { PortalRole, ScreenId } from '../types/portal';
import {
  BiDegreeScope,
  computeBiAnalytics,
  DetailedReportDefinition,
  STAGE_LABELS_AR,
} from '../utils/biAnalytics';
import { buildSafeCsvContent } from '../utils/csv';

type AnalyticsTabId =
  | 'overview'
  | 'academic'
  | 'research'
  | 'finance'
  | 'faculty'
  | 'catalog';

const ANALYTICS_TABS: Array<{ id: AnalyticsTabId; label: string }> = [
  { id: 'overview', label: 'الملخص التنفيذي' },
  { id: 'academic', label: 'الدراسة والامتحانات (501)' },
  { id: 'research', label: 'البحوث والرسائل والخريجون' },
  { id: 'finance', label: 'المالية والتحصيل والقيد' },
  { id: 'faculty', label: 'هيئة التدريس والأعباء' },
  { id: 'catalog', label: 'فهرس التقارير التفصيلية' },
];

export function ReportsAnalyticsBI() {
  const {
    navigate,
    showToast,
    sessionRole,
    isPortalAdmin,
    userProfile,
    setPrintDocKey,
    setPrintStudentId,
    recordAuditAction,
    academicTerms,
    academicEngineConfig,
    studentLifecycleCards,
    departmentStudentFiles,
    deptGradeSheets,
    gradeRows,
    programCourses,
    supervisedStudents,
    supervisionReports,
    alumniCandidates,
    admissions,
    studentEnrollmentQueue,
    financeAccounts,
    invoices,
    facultyMembers,
    smartCards,
    academicActivityLogs,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('overview');
  const [academicTermId, setAcademicTermId] = useState<string>(academicTerms[0]?.id || 'fall26');
  const [schoolScope, setSchoolScope] = useState<string>('all');
  const [degreeScope, setDegreeScope] = useState<BiDegreeScope>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reportCategoryFilter, setReportCategoryFilter] = useState<string>('all');
  const [previewReport, setPreviewReport] = useState<DetailedReportDefinition | null>(null);

  const activeRole = isPortalAdmin ? PortalRole.Admin : sessionRole || PortalRole.Leadership;
  const selectedTerm =
    academicTerms.find((t) => t.id === academicTermId) ?? academicTerms[0];
  const selectedTermLabel = selectedTerm
    ? `${selectedTerm.label} (${selectedTerm.year})`
    : 'فصل الخريف 2026 (2026-2027)';

  const unifiedStudentFiles = useMemo(() => {
    const seen = new Set(departmentStudentFiles.map((f) => f.studentId));
    return [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !seen.has(g.studentId)),
    ];
  }, [departmentStudentFiles]);

  const analytics = useMemo(
    () =>
      computeBiAnalytics({
        schoolScope,
        degreeScope,
        academicTermLabel: selectedTermLabel,
        academicEngineConfig,
        studentLifecycleCards,
        departmentStudentFiles: unifiedStudentFiles,
        deptGradeSheets,
        gradeRows,
        programCourses,
        supervisedStudents,
        supervisionReports,
        alumniCandidates,
        admissions,
        studentEnrollmentQueue,
        financeAccounts,
        invoices,
        facultyMembers,
        smartCards,
        academicActivityLogs,
      }),
    [
      schoolScope,
      degreeScope,
      selectedTermLabel,
      academicEngineConfig,
      studentLifecycleCards,
      unifiedStudentFiles,
      deptGradeSheets,
      gradeRows,
      programCourses,
      supervisedStudents,
      supervisionReports,
      alumniCandidates,
      admissions,
      studentEnrollmentQueue,
      financeAccounts,
      invoices,
      facultyMembers,
      smartCards,
      academicActivityLogs,
    ],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredGradeSheetsView = useMemo(() => {
    if (!normalizedSearch) return analytics.filteredGradeSheets;
    return analytics.filteredGradeSheets.filter(
      (s) =>
        s.code.toLowerCase().includes(normalizedSearch) ||
        s.title.toLowerCase().includes(normalizedSearch) ||
        s.instructor.toLowerCase().includes(normalizedSearch),
    );
  }, [analytics.filteredGradeSheets, normalizedSearch]);

  const filteredResearchFilesView = useMemo(() => {
    if (!normalizedSearch) return analytics.filteredStudentFiles;
    return analytics.filteredStudentFiles.filter(
      (f) =>
        f.studentId.toLowerCase().includes(normalizedSearch) ||
        f.studentName.toLowerCase().includes(normalizedSearch) ||
        f.programName.toLowerCase().includes(normalizedSearch) ||
        f.thesisTitle.toLowerCase().includes(normalizedSearch) ||
        f.supervisorName.toLowerCase().includes(normalizedSearch),
    );
  }, [analytics.filteredStudentFiles, normalizedSearch]);

  const filteredFinanceView = useMemo(() => {
    if (!normalizedSearch) return analytics.filteredFinanceAccounts;
    return analytics.filteredFinanceAccounts.filter(
      (a) =>
        a.studentId.toLowerCase().includes(normalizedSearch) ||
        a.studentName.toLowerCase().includes(normalizedSearch) ||
        a.invoiceId.toLowerCase().includes(normalizedSearch) ||
        a.programName.toLowerCase().includes(normalizedSearch),
    );
  }, [analytics.filteredFinanceAccounts, normalizedSearch]);

  const filteredFacultyView = useMemo(() => {
    if (!normalizedSearch) return analytics.filteredFaculty;
    return analytics.filteredFaculty.filter(
      (f) =>
        f.academicId.toLowerCase().includes(normalizedSearch) ||
        f.name.toLowerCase().includes(normalizedSearch) ||
        f.department.toLowerCase().includes(normalizedSearch) ||
        f.school.toLowerCase().includes(normalizedSearch) ||
        f.rank.toLowerCase().includes(normalizedSearch),
    );
  }, [analytics.filteredFaculty, normalizedSearch]);

  const reportCategories = useMemo(
    () => Array.from(new Set(analytics.reportsCatalog.map((r) => r.category))),
    [analytics.reportsCatalog],
  );

  const filteredCatalogView = useMemo(() => {
    return analytics.reportsCatalog.filter((rpt) => {
      if (reportCategoryFilter !== 'all' && rpt.category !== reportCategoryFilter) return false;
      if (!normalizedSearch) return true;
      return (
        rpt.code.toLowerCase().includes(normalizedSearch) ||
        rpt.title.toLowerCase().includes(normalizedSearch) ||
        rpt.category.toLowerCase().includes(normalizedSearch) ||
        rpt.description.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [analytics.reportsCatalog, reportCategoryFilter, normalizedSearch]);

  const hasActiveFilters =
    schoolScope !== 'all' ||
    degreeScope !== 'all' ||
    normalizedSearch.length > 0 ||
    reportCategoryFilter !== 'all';

  const handleResetFilters = () => {
    setSchoolScope('all');
    setDegreeScope('all');
    setSearchQuery('');
    setReportCategoryFilter('all');
  };

  const downloadReportCsv = (report: DetailedReportDefinition) => {
    const csv = buildSafeCsvContent(report.headers, report.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.code.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    const actor = userProfile?.displayName || 'مكتب التقارير والتحليلات';
    recordAuditAction(
      actor,
      'تعديل',
      `تصدير التقرير التفصيلي ${report.code} (${report.rows.length} سجل) — ${selectedTermLabel}`,
    );
    showToast(`تم تصدير ${report.code} (${report.rows.length} سجل) بصيغة CSV آمنة.`);
  };

  const handleExportActiveDomainCsv = () => {
    const codeByTab: Record<AnalyticsTabId, string> = {
      overview: 'RPT-SCH-01',
      academic: 'RPT-EXM-02',
      research: 'RPT-RES-03',
      finance: 'RPT-FIN-04',
      faculty: 'RPT-FAC-05',
      catalog: 'RPT-SCH-01',
    };
    const target =
      analytics.reportsCatalog.find((r) => r.code === codeByTab[activeTab]) ??
      analytics.reportsCatalog[0];
    downloadReportCsv(target);
  };

  const handleOpenInPdfViewer = (report: DetailedReportDefinition) => {
    if (!report.printDocKey) return;
    setPrintStudentId(unifiedStudentFiles[0]?.studentId || 'LA-2025-1042');
    setPrintDocKey(report.printDocKey);
    showToast(`تم تجهيز النموذج الرسمي للتقرير ${report.code} في عارض PDF.`);
    navigate(ScreenId.PrintingPdfViewer);
  };

  const degreeLabel =
    degreeScope === 'msc'
      ? 'الماجستير'
      : degreeScope === 'phd'
        ? 'الدكتوراه'
        : degreeScope === 'diploma'
          ? 'الدبلوم العالي'
          : 'جميع الدرجات';

  return (
    <PortalLayout
      role={activeRole}
      title="مركز الإحصائيات والتقارير التفصيلية (BI)"
      subtitle="لوحة إحصائية تحليلية موحدة لبيانات القيد والامتحانات والبحث العلمي والمالية وهيئة التدريس وفق اللائحة 501"
    >
      {/* Multi-Dimensional Filter & Export Toolbar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <SearchableSelect
              aria-label="الفصل والعام الجامعي"
              value={academicTermId}
              onChange={(e) => setAcademicTermId(e.target.value)}
              searchPlaceholder="ابحث بالفصل أو العام..."
              className="min-w-[215px]"
            >
              {academicTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.label} · {term.year}
                </option>
              ))}
            </SearchableSelect>

            <SearchableSelect
              aria-label="المدرسة العلمية"
              value={schoolScope}
              onChange={(e) => setSchoolScope(e.target.value)}
              searchPlaceholder="ابحث باسم المدرسة..."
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
              value={degreeScope}
              onChange={(e) => setDegreeScope(e.target.value as BiDegreeScope)}
              searchPlaceholder="ابحث بالدرجة..."
              className="min-w-[175px]"
            >
              <option value="all">جميع الدرجات العلمية</option>
              <option value="msc">الماجستير</option>
              <option value="phd">الدكتوراه</option>
              <option value="diploma">الدبلوم العالي</option>
            </SearchableSelect>

            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم، الرمز، المقرر..."
                aria-label="بحث في الإحصائيات والتقارير"
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest pr-3 pl-8 font-body text-body-sm text-light-on-surface"
              />
              <span
                className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-light-on-surface-variant"
                aria-hidden="true"
              >
                search
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  filter_alt_off
                </span>
                <span>إعادة ضبط</span>
              </button>
            )}

            {(activeRole === PortalRole.Leadership ||
              activeRole === PortalRole.Admin ||
              activeRole === PortalRole.Department) && (
              <button
                type="button"
                onClick={() => navigate(ScreenId.VpLifecycleAnalytics)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  hub
                </span>
                <span>تحليلات دورة الحياة (D3)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportActiveDomainCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
              <span>تصدير CSV تفصيلي</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Scope Metadata + Segmented Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-light-outline-variant/60 pt-gutter-sm">
          <div className="flex flex-wrap items-center gap-2 text-body-sm text-light-on-surface-variant">
            <span>النطاق النشط: {schoolScope === 'all' ? 'كافة المدارس العلمية' : schoolScope}</span>
            <span aria-hidden="true">·</span>
            <span>{degreeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {analytics.reportsCatalog.length} تقارير تفصيلية متاحة
            </span>
          </div>

          <div
            role="tablist"
            aria-label="أقسام الإحصائيات والتقارير"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-light-surface-container-low p-1"
          >
            {ANALYTICS_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Primary Executive KPI Strip (Always visible across top for instant context) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي المقيدين في النطاق
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              groups
            </span>
          </div>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {analytics.kpis.totalEnrolled.toLocaleString('en-US')}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            متوسط المعدل التراكمي {analytics.kpis.weightedAvgGpa.toFixed(2)} · {analytics.filteredFaculty.length} عضو هيئة تدريس
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              مؤشر اجتياز المقررات (501)
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              trending_up
            </span>
          </div>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {analytics.kpis.avgPassRate}%
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {analytics.sealedSheetsCount} كشف مختوم من {analytics.filteredGradeSheets.length} · حد النجاح {academicEngineConfig.minPassScore}%
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              خريجو العام والإيداع البحثي
            </h2>
            <span
              className="material-symbols-outlined text-light-secondary text-[20px]"
              aria-hidden="true"
            >
              workspace_premium
            </span>
          </div>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {analytics.kpis.totalGraduates.toLocaleString('en-US')}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {analytics.clearedAlumniCount}/{analytics.filteredAlumni.length} مستوفي براءة الذمة · {analytics.libraryDepositedCount} رسالة مودعة
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              كفاءة التحصيل المالي
            </h2>
            <span
              className="material-symbols-outlined text-light-tertiary text-[20px]"
              aria-hidden="true"
            >
              payments
            </span>
          </div>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {analytics.kpis.collectionEfficiency}%
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {(analytics.kpis.totalCollectedLyd / 1000).toFixed(0)} ألف د.ل محصّل · {analytics.activeFinancialHoldsCount} إيقافات نشطة
          </p>
        </article>
      </section>

      {/* TAB 1: Executive Overview */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    توزيع المقيدين حسب المدرسة والدرجة العلمية
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    انقر على أي مدرسة للتصفية الفورية عبر كامل لوحة الإحصائيات
                  </p>
                </div>
                <div className="flex items-center gap-3 text-body-sm text-light-on-surface-variant">
                  <span>الماجستير</span>
                  <span aria-hidden="true">·</span>
                  <span>الدكتوراه</span>
                  <span aria-hidden="true">·</span>
                  <span>الدبلوم العالي</span>
                </div>
              </div>
              <SchoolEnrollmentChart
                rows={analytics.allSchoolRows}
                selectedSchool={schoolScope}
                onSelectSchool={(name) => setSchoolScope(name)}
              />
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    توزيع الحالات الأكاديمية الحية (اللائحة 501)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    رصد آلي لملفات الطلبة المرتبطة بمحرك دورة الحياة ({analytics.filteredCards.length} بطاقة نشطة)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('academic')}
                  className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                >
                  تفاصيل الامتحانات
                </button>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                {analytics.lifecycleStageDistribution.map((item) => (
                  <div key={item.stageId} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 font-body text-body-sm">
                      <span className="text-light-on-surface">{item.label}</span>
                      <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-light-surface-container-high">
                      <div
                        className={`h-full rounded-full ${
                          item.stageId === 'academic_review_hold'
                            ? 'bg-light-error'
                            : item.stageId === 'graduation_cleared' ||
                                item.stageId === 'defense_committee_ready'
                              ? 'bg-success'
                              : 'bg-light-primary'
                        }`}
                        style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* 4-School Executive Comparative Table */}
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                المصفوفة الإحصائية المقارنة عبر المدارس العلمية
              </h2>
              <button
                type="button"
                onClick={() => downloadReportCsv(analytics.reportsCatalog[0])}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تصدير جدول المدارس (CSV)
              </button>
            </div>
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الماجستير
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدكتوراه
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدبلوم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجمالي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نسبة النجاح
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      متوسط GPA
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      أعضاء التدريس
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التحصيل المالي
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {analytics.filteredSchoolRows.map((row) => (
                    <tr
                      key={row.schoolName}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md font-semibold text-light-on-surface">
                        {row.schoolName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.mscCount.toLocaleString('en-US')}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.phdCount.toLocaleString('en-US')}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.diplomaCount.toLocaleString('en-US')}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-md font-bold text-light-primary tabular-nums">
                        {row.totalStudents.toLocaleString('en-US')}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-success tabular-nums">
                        {row.passRate}%
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.avgGpa.toFixed(2)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.facultyCount} ({row.permanentFacultyCount} قارّ)
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                        {row.collectionRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Academic, Exams & Warnings (Regulation 501) */}
      {activeTab === 'academic' && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  توزيع الدرجات المرصودة وفق اللائحة 501
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  إجمالي السجلات المحللة: {analytics.totalScoreCount} درجة · حد النجاح المعتمد {academicEngineConfig.minPassScore}%
                </p>
              </div>
              <GradeDistributionChart
                bands={analytics.gradeBands}
                passThreshold={academicEngineConfig.minPassScore}
              />
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  حالة كشوف الدرجات والإنذارات الأكاديمية
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  الحد الأقصى للإنذارات: {academicEngineConfig.maxAllowedWarnings} · عتبة معدل الإنذار: {academicEngineConfig.warningGpaThreshold.toFixed(2)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    كشوف مختومة نهائياً
                  </p>
                  <p className="mt-1 font-mono text-headline-md text-success tabular-nums">
                    {analytics.sealedSheetsCount} / {analytics.filteredGradeSheets.length}
                  </p>
                </div>
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    بانتظار ختم الامتحانات
                  </p>
                  <p className="mt-1 font-mono text-headline-md text-warning tabular-nums">
                    {analytics.deptApprovedOnlyCount}
                  </p>
                </div>
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    الطلبة ذوو الإنذارات
                  </p>
                  <p className="mt-1 font-mono text-headline-md text-light-error tabular-nums">
                    {analytics.studentsWithWarnings} ({analytics.activeWarningsTotal} إنذار)
                  </p>
                </div>
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    المقررات المطروحة بالنطاق
                  </p>
                  <p className="mt-1 font-mono text-headline-md text-light-on-surface tabular-nums">
                    {analytics.allProgramCoursesList.length}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-light-outline-variant/60 pt-gutter-sm text-body-sm text-light-on-surface-variant">
                <span>تجاوز الحد الأقصى للإنذارات: {analytics.maxWarningsExceededCount} حالة</span>
                <span>كشوف قيد مراجعة القسم: {analytics.pendingDeptSheetsCount}</span>
              </div>
            </article>
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                تفصيل كشوف درجات المقررات الدراسية ({filteredGradeSheetsView.length})
              </h2>
              <button
                type="button"
                onClick={() => downloadReportCsv(analytics.reportsCatalog[1])}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تصدير كشوف الدرجات (CSV)
              </button>
            </div>

            {filteredGradeSheetsView.length === 0 ? (
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد كشوف درجات مطابقة لمعايير البحث أو المدرسة المحددة.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  عرض جميع الكشوف
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرمز
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقرر الدراسي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        أستاذ المقرر
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقيدون
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نسبة النجاح
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        اعتماد القسم
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الدراسة والامتحانات
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredGradeSheetsView.map((sheet) => (
                      <tr key={sheet.code} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums">
                          {sheet.code}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                          {sheet.title}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                          {sheet.instructor}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          {sheet.studentCount}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm font-semibold text-success tabular-nums">
                          {sheet.passRate}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {sheet.approved ? (
                            <span className="text-success font-medium">معتمد من القسم</span>
                          ) : (
                            <span className="text-warning font-medium">بانتظار القسم</span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {sheet.examsOfficeApproved ? (
                            <span className="text-success font-medium">مختوم ومقفل</span>
                          ) : (
                            <span className="text-light-on-surface-variant">قيد المطابقة</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Research, Theses & Alumni */}
      {activeTab === 'research' && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                متوسط التقدم البحثي
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-primary tabular-nums">
                {analytics.avgResearchProgressLive}%
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                عبر {analytics.filteredStudentFiles.length} باحث مسجل
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                متوسط نسبة الاستلال العلمي
              </p>
              <p className="mt-1 font-mono text-headline-md text-success tabular-nums">
                {analytics.avgPlagiarismRateLive}%
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                ضمن السقف المعتمد باللائحة 501
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                التقارير الإشرافية الموثقة
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-on-surface tabular-nums">
                {analytics.supervisionReportsCount}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {analytics.filteredSupervised.length} باحث تحت الإشراف المباشر
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                إيداع المكتبة والشهادات
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-on-surface tabular-nums">
                {analytics.libraryDepositedCount} / {analytics.issuedCertificatesCount}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                رسائل مودعة · إفادات تخرج مصدرة
              </p>
            </article>
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                سجل تقدم الرسائل العلمية وبراءة الذمة ({filteredResearchFilesView.length})
              </h2>
              <button
                type="button"
                onClick={() => downloadReportCsv(analytics.reportsCatalog[2])}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تصدير سجل البحوث (CSV)
              </button>
            </div>

            {filteredResearchFilesView.length === 0 ? (
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد ملفات بحثية مطابقة للفلاتر الحالية.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  إعادة ضبط الفلاتر
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرقم الجامعي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الباحث والبرنامج
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        عنوان الرسالة / الأطروحة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المشرف العلمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الإنجاز
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الاستلال
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الإيداع
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredResearchFilesView.map((file) => (
                      <tr key={file.studentId} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums whitespace-nowrap">
                          {file.studentId}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-body text-body-md font-semibold text-light-on-surface">
                            {file.studentName}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            {file.programName} · GPA <span className="font-mono tabular-nums">{file.gpa}</span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface max-w-[300px]">
                          {file.thesisTitle}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                          {file.supervisorName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm font-bold text-light-primary tabular-nums">
                          {file.researchProgress}%
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          <span className={file.plagiarismRate <= 15 ? 'text-success' : 'text-warning'}>
                            {file.plagiarismRate}%
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {file.libraryDeposited ? (
                            <span className="text-success font-medium">مودعة وموثقة</span>
                          ) : (
                            <span className="text-light-on-surface-variant">{file.researchStage}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: Finance, Tuition & Enrollment */}
      {activeTab === 'finance' && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                المبالغ المحصّلة (السجل الحي)
              </p>
              <p className="mt-1 font-mono text-headline-md text-success tabular-nums">
                {analytics.liveFinancePaidLyd.toLocaleString('en-US')} د.ل
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {analytics.paidAccountsCount} حساب مسدد بالكامل
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                الرصيد المستحق قيد التحصيل
              </p>
              <p className="mt-1 font-mono text-headline-md text-warning tabular-nums">
                {analytics.liveFinanceDueLyd.toLocaleString('en-US')} د.ل
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {analytics.pendingTransfersCount} حوالة · {analytics.installmentPlansCount} خطة تقسيط
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                قيود الإيقاف المالي
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-error tabular-nums">
                {analytics.activeFinancialHoldsCount}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                يُرفع القيد تلقائياً عند السداد
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                طلبات التسجيل الفصلي والقبول
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-primary tabular-nums">
                {analytics.filteredEnrollments.length} / {analytics.filteredAdmissions.length}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                طلبات تسجيل مواد · متقدمو قبول
              </p>
            </article>
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                كشف الحسابات المالية والرسوم الدراسية ({filteredFinanceView.length})
              </h2>
              <button
                type="button"
                onClick={() => downloadReportCsv(analytics.reportsCatalog[3])}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تصدير الكشف المالي (CSV)
              </button>
            </div>

            {filteredFinanceView.length === 0 ? (
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد حسابات مالية مطابقة للنطاق المحدد.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  عرض كافة الحسابات
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        رقم الفاتورة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب والبرنامج
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الساعات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المسدد (د.ل)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المتبقي (د.ل)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة السداد
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة القيد المالي
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredFinanceView.map((acc) => (
                      <tr key={acc.studentId} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums">
                          {acc.invoiceId}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-body text-body-md font-semibold text-light-on-surface">
                            {acc.studentName}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            <span className="font-mono tabular-nums">{acc.studentId}</span> · {acc.programName}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          {acc.credits}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm font-semibold text-success tabular-nums">
                          {acc.amountPaid.toLocaleString('en-US')}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm font-semibold text-light-on-surface tabular-nums">
                          {acc.amountDue.toLocaleString('en-US')}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {acc.paymentStatus === 'paid'
                            ? 'مسدد بالكامل'
                            : acc.paymentStatus === 'pending_transfer'
                              ? 'حوالة قيد المطابقة'
                              : acc.paymentStatus === 'installment_plan'
                                ? 'خطة تقسيط'
                                : 'غير مسدد'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {acc.holdActive ? (
                            <span className="text-light-error font-medium">إيقاف مالي نشط</span>
                          ) : (
                            <span className="text-success font-medium">مُفرَج عنه</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: Faculty Affairs & Workload */}
      {activeTab === 'faculty' && (
        <div className="flex flex-col gap-gutter-lg">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                إجمالي أعضاء هيئة التدريس
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-primary tabular-nums">
                {analytics.filteredFaculty.length}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {analytics.permanentFaculty} قارّ · {analytics.collaboratorFaculty} متعاون
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                درجة أستاذ (أ.د.)
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-on-surface tabular-nums">
                {analytics.professorRankCount}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                كادر علمي متقدم
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                أستاذ مشارك / مساعد
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-on-surface tabular-nums">
                {analytics.assocProfRankCount} / {analytics.assistProfRankCount}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                أستاذ مشارك · أستاذ مساعد
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                المكلفون بمناصب إدارية
              </p>
              <p className="mt-1 font-mono text-headline-md text-light-secondary tabular-nums">
                {analytics.adminAssignedFaculty}
              </p>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                عمداء · رؤساء أقسام · منسقون
              </p>
            </article>
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                بيان هيئة التدريس والأعباء العلمية ({filteredFacultyView.length})
              </h2>
              <button
                type="button"
                onClick={() => downloadReportCsv(analytics.reportsCatalog[4])}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تصدير بيانات هيئة التدريس (CSV)
              </button>
            </div>

            {filteredFacultyView.length === 0 ? (
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا يوجد أعضاء هيئة تدريس مطابقون لخيارات التصفية الحالية.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  عرض جميع الأعضاء
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرمز الأكاديمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الاسم والصفة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المدرسة والقسم
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الدرجة العلمية
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        العبء التدريسي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        العبء الإشرافي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الحالة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredFacultyView.map((member) => (
                      <tr key={member.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums whitespace-nowrap">
                          {member.academicId}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-body text-body-md font-semibold text-light-on-surface">
                            {member.name}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            {member.type}
                            {member.adminPositionTitle ? ` · ${member.adminPositionTitle}` : ''}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                          {member.school} · {member.department}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                          {member.rank}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          {member.teachingLoad}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          {member.supervisionLoad}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-success">
                          {member.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: Detailed Reports Catalog */}
      {activeTab === 'catalog' && (
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                فهرس التقارير المؤسسية التفصيلية ({filteredCatalogView.length})
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تقارير حية تتفاعل مباشرة مع فلاتر المدرسة والدرجة العلمية والفصل الدراسي مع معاينة فورية وتصدير CSV وPDF
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-light-surface-container-low p-1">
              <button
                type="button"
                onClick={() => setReportCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-md font-label text-label-sm whitespace-nowrap shrink-0 ${
                  reportCategoryFilter === 'all'
                    ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                الكل
              </button>
              {reportCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setReportCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-md font-label text-label-sm whitespace-nowrap shrink-0 ${
                    reportCategoryFilter === cat
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredCatalogView.length === 0 ? (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant">
                لا توجد تقارير مطابقة لبحثك.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
              >
                عرض كل التقارير
              </button>
            </div>
          ) : (
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرمز
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التقرير التفصيلي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التصنيف والسجلات
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراءات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredCatalogView.map((rpt) => (
                    <tr key={rpt.code} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums whitespace-nowrap">
                        {rpt.code}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="font-body text-body-md font-semibold text-light-on-surface">
                          {rpt.title}
                        </div>
                        <p className="mt-0.5 font-body text-body-sm text-light-on-surface-variant">
                          {rpt.description}
                        </p>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                        <span>{rpt.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{rpt.rows.length} سجل</span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => setPreviewReport(rpt)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              table_view
                            </span>
                            <span>معاينة التقرير</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadReportCsv(rpt)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              download
                            </span>
                            <span>CSV</span>
                          </button>

                          {rpt.printDocKey && (
                            <button
                              type="button"
                              onClick={() => handleOpenInPdfViewer(rpt)}
                              className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              PDF رسمي
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Detailed Report Live Preview Modal */}
      <Modal
        open={previewReport !== null}
        onClose={() => setPreviewReport(null)}
        title={previewReport ? `${previewReport.code} — ${previewReport.title}` : ''}
        subtitle={
          previewReport
            ? `${previewReport.category} · ${selectedTermLabel} · ${
                schoolScope === 'all' ? 'كافة المدارس' : schoolScope
              }`
            : undefined
        }
        maxWidthClass="max-w-5xl"
      >
        {previewReport && (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {previewReport.description}
            </p>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              {previewReport.summaryMetrics.map((metric) => (
                <div
                  key={metric.label}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm"
                >
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    {metric.label}
                  </p>
                  <p className="mt-0.5 font-mono text-title-md text-light-on-surface tabular-nums">
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Report Data Table */}
            {previewReport.rows.length === 0 ? (
              <div className="rounded border border-light-outline-variant p-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                لا توجد سجلات مطابقة لنطاق التصفية الحالي لهذا التقرير.
              </div>
            ) : (
              <div className="max-h-[45dvh] overflow-auto border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="sticky top-0 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      {previewReport.headers.map((header) => (
                        <th
                          key={header}
                          scope="col"
                          className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant whitespace-nowrap"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {previewReport.rows.map((row, rIdx) => (
                      <tr key={`${previewReport.code}-${rIdx}`} className="hover:bg-light-surface-container-low">
                        {row.map((cell, cIdx) => (
                          <td
                            key={`${previewReport.code}-${rIdx}-${cIdx}`}
                            className="px-gutter-sm py-2 font-body text-body-sm text-light-on-surface tabular-nums"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-light-outline-variant pt-gutter-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                إجمالي السجلات المعروضة: {previewReport.rows.length} · مرجع المراحل: {Object.keys(STAGE_LABELS_AR).length} مراحل باللائحة 501
              </span>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    print
                  </span>
                  <span>طباعة الصفحة</span>
                </button>
                {previewReport.printDocKey && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewReport;
                      setPreviewReport(null);
                      handleOpenInPdfViewer(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant font-label text-label-md text-light-primary hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      picture_as_pdf
                    </span>
                    <span>عارض PDF الرسمي</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadReportCsv(previewReport)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    download
                  </span>
                  <span>تصدير التقرير (CSV)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </PortalLayout>
  );
}
