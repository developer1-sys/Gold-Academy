import { useMemo, useState } from 'react';
import {
  AccreditationPillarsBenchmarkChart,
  AccreditationRadialRing,
  SchoolAndProgramAccreditationChart,
} from '../components/AccreditationCharts';
import { AccreditationComplianceReportSheet } from '../components/AccreditationComplianceReportSheet';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import {
  ACADEMY_SCHOOL_CATALOG,
  AcademyDegreeLevel,
  DEGREE_LEVEL_LABELS_AR,
  normalizeAcademySchoolName,
} from '../data/academyCatalog';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { PortalRole, ScreenId } from '../types/portal';
import { computeAccreditationComplianceReport } from '../utils/accreditationCompliance';

export function VicePresidentAcademic() {
  const {
    promoteFacultyMember,
    vpDecisions,
    approveVpDecision,
    navigate,
    setPrintDocKey,
    recordAuditAction,
    showToast,
    userProfile,
    academicTerms,
    academicEngineConfig,
    programCourses,
    coordinatorSyllabi,
    coordinatorEquivalencies,
    facultyMembers,
    departmentStudentFiles,
    studentLifecycleCards,
    deptGradeSheets,
    gradeRows,
    approvedSemesterSchedule,
    attendanceSessions,
    getCourseGroupStudents,
    studentEnrollmentQueue,
    supervisedStudents,
    committeeProposals,
    alumniCandidates,
    financeAccounts,
    smartCards,
    rbacMatrix,
    auditEntries,
    academicActivityLogs,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<
    'programs' | 'catalog' | 'faculty' | 'results' | 'accreditation'
  >('programs');
  const [accreditationSchoolScope, setAccreditationSchoolScope] = useState<string>('all');
  const [accreditationTermId, setAccreditationTermId] = useState<string>(
    academicTerms[0]?.id || 'fall26',
  );
  const [reportLang, setReportLang] = useState<'ar' | 'en'>('ar');
  const [chartCompareMode, setChartCompareMode] = useState<'schools' | 'programs'>('schools');
  const [catalogDegreeFilter, setCatalogDegreeFilter] = useState<'all' | AcademyDegreeLevel>('all');
  const [catalogSearch, setCatalogSearch] = useState<string>('');

  const coordProposalSubmitted = Boolean(vpDecisions['coord_curriculum_proposal']);
  const deptCurApproved = Boolean(vpDecisions['dept_curriculum_approval']);
  const schoolCurRatified = Boolean(vpDecisions['school_curriculum_ratification']);
  const vpCurFinal = Boolean(vpDecisions['vp_curriculum_final']);
  const cyberApproved = Boolean(vpDecisions['cyber_plan']);
  const engResultsApproved = Boolean(vpDecisions['eng_results']);
  const awamiPromoted = Boolean(vpDecisions['promo_FAC_1129']);
  const pendingDecisionsCount = [!cyberApproved, !engResultsApproved, !awamiPromoted, !vpCurFinal].filter(
    Boolean,
  ).length;

  const unifiedStudentFiles = useMemo(() => {
    const seen = new Set(departmentStudentFiles.map((f) => f.studentId));
    return [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !seen.has(g.studentId)),
    ];
  }, [departmentStudentFiles]);

  const selectedTerm =
    academicTerms.find((t) => t.id === accreditationTermId) ?? academicTerms[0];
  const selectedTermLabel = selectedTerm
    ? `${selectedTerm.label} (${selectedTerm.year})`
    : 'فصل الخريف 2026 (2026-2027)';

  const accreditationReport = useMemo(
    () =>
      computeAccreditationComplianceReport({
        schoolScope: accreditationSchoolScope,
        academicTermLabel: selectedTermLabel,
        academicEngineConfig,
        vpDecisions,
        programCourses,
        coordinatorSyllabi,
        coordinatorEquivalencies,
        facultyMembers,
        departmentStudentFiles: unifiedStudentFiles,
        studentLifecycleCards,
        deptGradeSheets,
        gradeRows,
        approvedSemesterSchedule,
        attendanceSessions,
        getCourseGroupStudents,
        studentEnrollmentQueue,
        supervisedStudents,
        committeeProposals,
        alumniCandidates,
        financeAccounts,
        smartCards,
        rbacMatrix,
        auditEntries,
        academicActivityLogs,
      }),
    [
      accreditationSchoolScope,
      selectedTermLabel,
      academicEngineConfig,
      vpDecisions,
      programCourses,
      coordinatorSyllabi,
      coordinatorEquivalencies,
      facultyMembers,
      unifiedStudentFiles,
      studentLifecycleCards,
      deptGradeSheets,
      gradeRows,
      approvedSemesterSchedule,
      attendanceSessions,
      getCourseGroupStudents,
      studentEnrollmentQueue,
      supervisedStudents,
      committeeProposals,
      alumniCandidates,
      financeAccounts,
      smartCards,
      rbacMatrix,
      auditEntries,
      academicActivityLogs,
    ],
  );

  const handleDirectExportPdf = () => {
    const previousTitle = document.title;
    const pdfBaseName = `Academic_Accreditation_Compliance_${accreditationReport.refCode}`;
    document.title = pdfBaseName;

    const actorLabel =
      userProfile?.displayName || 'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)';
    recordAuditAction(
      actorLabel,
      'اعتماد',
      `تصدير تقرير الاعتماد الأكاديمي والامتثال المؤسسي بصيغة PDF (${accreditationReport.refCode} · الامتثال ${accreditationReport.overallScore}%)`,
    );
    showToast(
      `جهزت نسخة A4 الرسمية (${pdfBaseName}.pdf) — اختر "حفظ كـ PDF" من نافذة الطباعة.`,
    );

    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.setTimeout(() => {
      document.title = previousTitle;
    }, 3000);

    window.print();
  };

  const handleOpenInPdfViewer = () => {
    setPrintDocKey('accreditation_compliance');
    navigate(ScreenId.PrintingPdfViewer);
  };

  return (
    <PortalLayout
      role={PortalRole.Leadership}
      title="بوابة وكيل الشؤون العلمية"
      subtitle="اعتماد البرامج والخطط الدراسية، قرارات الترقيات والتفرغ والندب، والمصادقة على النتائج ومحاضر مجلس الشؤون العلمية"
    >
      {/* Print-Only A4 Accreditation & Compliance Sheet */}
      <div className="hidden print:block">
        <AccreditationComplianceReportSheet
          report={accreditationReport}
          docLang={reportLang}
          includeQr
          includeSeal
          includeSignatures
          maxWidthOverrideClass="max-w-none"
        />
      </div>

      {/* Interactive Dashboard Content (Hidden when printing A4 PDF) */}
      <div className="print:hidden flex flex-col gap-gutter-md lg:gap-gutter-lg">
        <RoleDirectorCue
          role={PortalRole.Leadership}
          activeEpisodeLabel="الحلقات 1 و 4 و 6: المصادقة العلمية العليا على الخطط والنتائج والترقيات والاعتماد"
          actions={[
            {
              id: 'vp_acad_programs',
              label: 'اعتماد البرامج والخطط',
              statusText: !cyberApproved || !vpCurFinal ? 'توجد خطط بانتظار المصادقة' : 'جميع الخطط معتمدة',
              urgent: !cyberApproved || !vpCurFinal,
              done: cyberApproved && vpCurFinal,
              onClick: () => setActiveTab('programs'),
            },
            {
              id: 'vp_acad_faculty',
              label: 'الترقيات والتفرغ العلمي',
              statusText: awamiPromoted ? 'تم اعتماد ملف الترقية' : 'ملف ترقية مرفوع للبت',
              urgent: !awamiPromoted,
              done: awamiPromoted,
              onClick: () => setActiveTab('faculty'),
            },
            {
              id: 'vp_acad_results',
              label: 'اعتماد النتائج النهائية',
              statusText: engResultsApproved ? 'تمت مصادقة مجلس الشؤون العلمية' : 'محضر نتائج بانتظار الختم',
              urgent: !engResultsApproved,
              done: engResultsApproved,
              onClick: () => setActiveTab('results'),
            },
            {
              id: 'vp_acad_accreditation_pdf',
              label: 'تقرير الاعتماد والامتثال (PDF)',
              statusText: `مؤشر الامتثال الحي: ${accreditationReport.overallScore}%`,
              done: accreditationReport.readinessStatus === 'accredited_ready',
              onClick: () => setActiveTab('accreditation'),
            },
            {
              id: 'vp_acad_lifecycle',
              label: 'شؤون هيئة التدريس بالأكاديمية',
              statusText: 'السجل المركزي والقرارات السيادية (كل المدارس)',
              onClick: () => navigate(ScreenId.AcademyFacultyAffairs),
            },
            {
              id: 'vp_acad_d3_report',
              label: 'تحليلات تقدم الطلبة عبر الأقسام (D3)',
              statusText: 'مخططات تفاعلية لمراحل 501 ورصد الاختناقات',
              onClick: () => navigate(ScreenId.VpLifecycleAnalytics),
            },
          ]}
        />

        {/* Executive Accreditation PDF Export Bar */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <h2 className="font-headline text-title-md text-light-on-surface">
                ملف الاعتماد الأكاديمي والامتثال المؤسسي (اللائحة 501)
              </h2>
              <Badge
                variant={
                  accreditationReport.readinessStatus === 'accredited_ready'
                    ? 'success'
                    : accreditationReport.readinessStatus === 'conditional'
                      ? 'warning'
                      : 'error'
                }
              >
                مؤشر الامتثال {accreditationReport.overallScore}%
              </Badge>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تقرير موحّد لوكيل الشؤون العلمية يغطي الخطط الدراسية، كفاية هيئة التدريس، ختم المحاضر، التزام الحضور، الأمانة البحثية، وسلامة الصلاحيات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('accreditation')}
              className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                verified_user
              </span>
              <span>مراجعة مؤشرات الاعتماد</span>
            </button>
            <button
              type="button"
              onClick={handleOpenInPdfViewer}
              className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                preview
              </span>
              <span>عارض A4 المتقدم</span>
            </button>
            <button
              type="button"
              onClick={handleDirectExportPdf}
              className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                picture_as_pdf
              </span>
              <span>تصدير تقرير الاعتماد PDF</span>
            </button>
          </div>
        </section>

        {/* KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between">
              <h2 className="font-label text-label-md text-light-on-surface-variant">
                نسبة الاعتماد المؤسسي
              </h2>
              <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
                account_balance
              </span>
            </header>
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {accreditationReport.institutionalAccreditationPct}%
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              الكادر القارّ {accreditationReport.summaryMetrics.permanentFacultyPct}% · ختم الكشوف{' '}
              {accreditationReport.summaryMetrics.sealedGradeSheetsCount}/
              {accreditationReport.summaryMetrics.totalGradeSheetsCount}
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between">
              <h2 className="font-label text-label-md text-light-on-surface-variant">
                نسبة الاعتماد البرامجي
              </h2>
              <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
                workspace_premium
              </span>
            </header>
            <span className="font-mono text-headline-lg text-light-secondary tabular-nums">
              {accreditationReport.programmaticAccreditationPct}%
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              تغطية المفردات {accreditationReport.syllabusCoveragePct}% · جاهزية الخطط{' '}
              {accreditationReport.curriculumReadinessPct}%
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between">
              <h2 className="font-label text-label-md text-light-on-surface-variant">
                المدارس والأقسام والبرامج
              </h2>
              <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
                domain
              </span>
            </header>
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {accreditationReport.summaryMetrics.schoolsCount} /{' '}
              {accreditationReport.summaryMetrics.departmentsCount}
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {accreditationReport.summaryMetrics.studyProgramsCount} برنامج دراسات عليا ·{' '}
              {facultyMembers.length} عضو تدريس
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between">
              <h2 className="font-label text-label-md text-light-on-surface-variant">
                قرارات ومؤشر الامتثال العام
              </h2>
              <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
                grading
              </span>
            </header>
            <span className="font-mono text-headline-lg text-warning tabular-nums">
              {accreditationReport.overallScore}%
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {pendingDecisionsCount === 0
                ? 'تمت المصادقة على كافة القرارات'
                : `${pendingDecisionsCount} قرارات قيادية بانتظار المصادقة`}
            </p>
          </article>
        </section>

        {/* Interactive D3 Institutional & Programmatic Accreditation Analytics */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                لوحة مؤشرات الاعتماد المؤسسي والبرامجي (D3)
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                متابعة حية لنسب استيفاء معايير الاعتماد عبر جميع المدارس العلمية التسع وبرامج الدراسات العليا (هدف الجودة 85%).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-xs">
              <div className="min-w-[220px]">
                <SearchableSelect
                  aria-label="تصفية مؤشرات الاعتماد حسب المدرسة"
                  value={accreditationSchoolScope}
                  onChange={(e) => setAccreditationSchoolScope(e.target.value)}
                  searchPlaceholder="تصفية بالمدرسة العلمية..."
                  className="w-full"
                >
                  <option value="all">كافة المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
                  {ACADEMY_SCHOOLS.map((school) => (
                    <option key={school} value={school}>
                      {school}
                    </option>
                  ))}
                </SearchableSelect>
              </div>

              <div
                role="group"
                aria-label="وضع مقارنة الرسوم البيانية"
                className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-low p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setChartCompareMode('schools')}
                  className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                    chartCompareMode === 'schools'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  مقارنة المدارس ({accreditationReport.schoolAccreditationMetrics.length})
                </button>
                <button
                  type="button"
                  onClick={() => setChartCompareMode('programs')}
                  className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                    chartCompareMode === 'programs'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  البرامج الدراسية ({accreditationReport.programMetrics.length})
                </button>
              </div>
            </div>
          </div>

          {/* Radial Rings Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md bg-light-surface-container-low/60 border border-light-outline-variant rounded-md p-gutter-md">
            <AccreditationRadialRing
              percentage={accreditationReport.institutionalAccreditationPct}
              label="الاعتماد المؤسسي الشامل"
              sublabel={`كادر قارّ ${accreditationReport.summaryMetrics.permanentFacultyPct}% · حوكمة SoD (${accreditationReport.summaryMetrics.sodViolationsCount} تعارض)`}
              tone={accreditationReport.institutionalAccreditationPct >= 85 ? 'success' : 'primary'}
            />
            <AccreditationRadialRing
              percentage={accreditationReport.programmaticAccreditationPct}
              label="الاعتماد البرامجي الأكاديمي"
              sublabel={`خطط معتمدة ${accreditationReport.curriculumReadinessPct}% · متوسط النجاح ${accreditationReport.summaryMetrics.avgPassRate}%`}
              tone={accreditationReport.programmaticAccreditationPct >= 85 ? 'success' : 'secondary'}
            />
            <AccreditationRadialRing
              percentage={accreditationReport.syllabusCoveragePct}
              label="تغطية المفردات والمناهج"
              sublabel={`${accreditationReport.summaryMetrics.approvedSyllabiCount} من ${accreditationReport.summaryMetrics.totalSyllabiCount} ملفات مفردات معتمدة`}
              tone={accreditationReport.syllabusCoveragePct >= 85 ? 'success' : 'warning'}
            />
          </div>

          {/* Two Interactive D3 Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
            <article className="border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    مستوى الامتثال عبر محاور الجودة الخمسة (STD-01 – STD-05)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    الخط المتقطع يمثل عتبة الجاهزية المستهدفة للاعتماد (85%).
                  </p>
                </div>
                <div className="flex items-center gap-3 text-label-sm font-label">
                  <span className="inline-flex items-center gap-1 text-success">
                    <span className="w-2.5 h-2.5 rounded-full bg-success inline-block" />
                    مستوفٍ ≥85%
                  </span>
                  <span className="inline-flex items-center gap-1 text-warning">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning inline-block" />
                    قيد الاستكمال
                  </span>
                </div>
              </div>
              <AccreditationPillarsBenchmarkChart
                pillars={accreditationReport.pillars}
                benchmarkTarget={85}
              />
            </article>

            <article className="border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    {chartCompareMode === 'schools'
                      ? 'جاهزية الاعتماد المؤسسي والبرامجي حسب المدرسة'
                      : 'جاهزية الاعتماد البرامجي حسب المسارات الدراسية'}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {chartCompareMode === 'schools'
                      ? 'انقر على أي مدرسة للتصفية الفورية عبر اللوحة والتقرير الرسمي.'
                      : 'مقارنة نسبة الاعتماد الكلية مع استيفاء الخطة الدراسية لكل برنامج.'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-label-sm font-label">
                  <span className="inline-flex items-center gap-1 text-light-primary">
                    <span className="w-2.5 h-2.5 rounded-sm bg-light-primary inline-block" />
                    {chartCompareMode === 'schools' ? 'مؤسسي %' : 'إجمالي %'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-light-secondary">
                    <span className="w-2.5 h-2.5 rounded-sm bg-light-secondary inline-block" />
                    {chartCompareMode === 'schools' ? 'برامجي %' : 'اعتماد الخطة %'}
                  </span>
                </div>
              </div>
              <SchoolAndProgramAccreditationChart
                mode={chartCompareMode}
                schoolMetrics={accreditationReport.schoolAccreditationMetrics}
                programMetrics={accreditationReport.programMetrics}
                selectedSchool={accreditationSchoolScope}
                onSelectSchool={(school) => setAccreditationSchoolScope(school)}
              />
            </article>
          </div>
        </section>

        {/* Tabs */}
        <section className="flex flex-col gap-gutter-md">
          <div
            role="tablist"
            aria-label="أقسام الشؤون العلمية"
            className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'programs'}
              onClick={() => setActiveTab('programs')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'programs'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              اعتماد البرامج والخطط
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'catalog'}
              onClick={() => setActiveTab('catalog')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'catalog'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              المدارس والأقسام والبرامج ({ACADEMY_SCHOOL_CATALOG.length})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'faculty'}
              onClick={() => setActiveTab('faculty')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'faculty'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الترقيات والتفرغ والندب
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'results'}
              onClick={() => setActiveTab('results')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'results'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              اعتماد النتائج ومجلس الشؤون العلمية
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'accreditation'}
              onClick={() => setActiveTab('accreditation')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'accreditation'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الاعتماد الأكاديمي والامتثال المؤسسي (PDF)
            </button>
          </div>

          {/* Panel 1 */}
          {activeTab === 'programs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md lg:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-title-lg">
                      سلسلة اعتماد خطة ماجستير هندسة البرمجيات (خطة الخريف 2026)
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      مسار تصاعدي حي: منسق البرنامج ← رئيس القسم العلمي ← مجلس المدرسة ← وكيل الشؤون العلمية
                    </p>
                  </div>
                  <Badge
                    variant={
                      vpCurFinal ? 'success' : schoolCurRatified ? 'warning' : 'secondary'
                    }
                  >
                    {vpCurFinal
                      ? 'معتمد نهائياً من الشؤون العلمية'
                      : schoolCurRatified
                        ? 'مصدّق من مجلس المدرسة — جاهز للختم'
                        : deptCurApproved
                          ? 'معتمد قسمياً — بانتظار مجلس المدرسة'
                          : coordProposalSubmitted
                            ? 'مرفوع من المنسق — بانتظار القسم'
                            : 'قيد الإعداد في المسار'}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-xs">
                  {[
                    { label: '1. رفع منسق البرنامج', met: coordProposalSubmitted },
                    { label: '2. اعتماد القسم العلمي', met: deptCurApproved },
                    { label: '3. تصديق مجلس المدرسة', met: schoolCurRatified },
                    { label: '4. مصادقة الشؤون العلمية', met: vpCurFinal },
                  ].map((step) => (
                    <div
                      key={step.label}
                      className={`p-gutter-sm rounded border flex items-center gap-gutter-xs ${
                        step.met
                          ? 'bg-success-container/35 border-success/35 text-light-on-surface'
                          : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[18px] ${
                          step.met ? 'text-success' : 'text-light-on-surface-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {step.met ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                      <span className="font-label text-label-md">{step.label}</span>
                    </div>
                  ))}
                </div>
                {!vpCurFinal && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {schoolCurRatified
                        ? 'اكتمل تصديق مجلس المدرسة؛ يمكنكم الآن إصدار الاعتماد النهائي لمجلس الشؤون العلمية.'
                        : 'بانتظار استكمال تصديق مجلس المدرسة العلمية كشرط مسبق للمصادقة النهائية.'}
                    </span>
                    <button
                      type="button"
                      disabled={!schoolCurRatified}
                      onClick={() =>
                        approveVpDecision(
                          'vp_curriculum_final',
                          'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                          'المصادقة النهائية لمجلس الشؤون العلمية على خطة ماجستير هندسة البرمجيات 2026',
                        )
                      }
                      className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {schoolCurRatified
                        ? 'المصادقة النهائية على الخطة المرفوعة'
                        : 'بانتظار تصديق مجلس المدرسة'}
                    </button>
                  </div>
                )}
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div>
                  <div className="flex items-center justify-between gap-gutter-sm mb-2">
                    <h3 className="font-headline text-title-lg">تحديث خطة ماجستير الأمن السيبراني</h3>
                    <Badge variant={cyberApproved ? 'success' : 'warning'}>
                      {cyberApproved ? 'معتمد' : 'بانتظار الاعتماد'}
                    </Badge>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    مدرسة العلوم التطبيقية والهندسية • إضافة مسار الذكاء الاصطناعي الأمني (36 ساعة).
                  </p>
                </div>
                {!cyberApproved && (
                  <button
                    type="button"
                    onClick={() =>
                      approveVpDecision(
                        'cyber_plan',
                        'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                        'اعتماد الخطة الدراسية المحدثة لبرنامج ماجستير الأمن السيبراني',
                      )
                    }
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                  >
                    اعتماد الخطة الدراسية
                  </button>
                )}
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-title-lg">برنامج دكتوراه المالية الإسلامية</h3>
                  <Badge variant="success">معتمد ساري المفعول</Badge>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  مدرسة العلوم الإدارية والمالية • معتمد من مجلس الشؤون العلمية بقرار رقم 2026/31.
                </p>
              </article>
            </div>
          )}

          {/* Panel 1B: Full Academy Schools, Departments & Graduate Study Programs (academy.edu.ly) */}
          {activeTab === 'catalog' && (
            <div className="flex flex-col gap-gutter-md">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-end justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-end gap-gutter-sm">
                  <div className="flex flex-col gap-1 min-w-[230px]">
                    <label
                      htmlFor="vp-catalog-school"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      المدرسة العلمية (academy.edu.ly)
                    </label>
                    <SearchableSelect
                      id="vp-catalog-school"
                      value={accreditationSchoolScope}
                      onChange={(e) => setAccreditationSchoolScope(e.target.value)}
                      searchPlaceholder="اختر المدرسة..."
                      className="w-full"
                    >
                      <option value="all">كافة المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
                      {ACADEMY_SCHOOLS.map((school) => (
                        <option key={school} value={school}>
                          {school}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>

                  <div className="flex flex-col gap-1 min-w-[190px]">
                    <label
                      htmlFor="vp-catalog-degree"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      الدرجة العلمية
                    </label>
                    <SearchableSelect
                      id="vp-catalog-degree"
                      value={catalogDegreeFilter}
                      onChange={(e) =>
                        setCatalogDegreeFilter(e.target.value as 'all' | AcademyDegreeLevel)
                      }
                      searchPlaceholder="اختر الدرجة..."
                      className="w-full"
                    >
                      <option value="all">جميع الدرجات (دبلوم / ماجستير / دكتوراه)</option>
                      <option value="diploma">{DEGREE_LEVEL_LABELS_AR.diploma}</option>
                      <option value="msc">{DEGREE_LEVEL_LABELS_AR.msc}</option>
                      <option value="phd">{DEGREE_LEVEL_LABELS_AR.phd}</option>
                    </SearchableSelect>
                  </div>

                  <div className="flex flex-col gap-1 min-w-[220px]">
                    <label
                      htmlFor="vp-catalog-search"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      بحث في الأقسام والبرامج
                    </label>
                    <input
                      id="vp-catalog-search"
                      type="search"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="ابحث باسم القسم أو البرنامج..."
                      className="px-gutter-sm py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                    />
                  </div>
                </div>

                <div className="text-body-sm font-mono text-light-on-surface-variant tabular-nums">
                  الهيكل المرجعي المعتمد: {accreditationReport.summaryMetrics.schoolsCount} مدارس ·{' '}
                  {accreditationReport.summaryMetrics.departmentsCount} قسماً ·{' '}
                  {accreditationReport.summaryMetrics.studyProgramsCount} برنامجاً
                </div>
              </div>

              <div className="flex flex-col gap-gutter-md">
                {ACADEMY_SCHOOL_CATALOG.filter(
                  (sch) =>
                    accreditationSchoolScope === 'all' ||
                    sch.nameAr === normalizeAcademySchoolName(accreditationSchoolScope),
                ).map((sch) => {
                  const schoolMetric = accreditationReport.schoolAccreditationMetrics.find(
                    (m) => m.schoolName === sch.nameAr,
                  );
                  const searchTerm = catalogSearch.trim().toLowerCase();
                  const filteredDepts = sch.departments
                    .map((dept) => {
                      const matchingProgs = dept.programs.filter((prog) => {
                        const degOk =
                          catalogDegreeFilter === 'all' ||
                          prog.degrees.includes(catalogDegreeFilter);
                        if (!degOk) return false;
                        if (!searchTerm) return true;
                        return (
                          dept.nameAr.toLowerCase().includes(searchTerm) ||
                          prog.titleAr.toLowerCase().includes(searchTerm) ||
                          prog.titleEn.toLowerCase().includes(searchTerm) ||
                          prog.code.toLowerCase().includes(searchTerm)
                        );
                      });
                      return { ...dept, programs: matchingProgs };
                    })
                    .filter((dept) => dept.programs.length > 0);

                  if (filteredDepts.length === 0) return null;

                  return (
                    <article
                      key={sch.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
                    >
                      <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-label-sm text-light-primary">
                              {sch.code}
                            </span>
                            <h3 className="font-headline text-title-lg text-light-on-surface">
                              مدرسة {sch.nameAr}
                            </h3>
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {sch.nameEn} · {filteredDepts.length} أقسام علمية
                          </span>
                        </div>
                        {schoolMetric && (
                          <div className="flex flex-wrap items-center gap-gutter-md font-mono text-body-sm tabular-nums">
                            <span className="text-light-primary">
                              الاعتماد المؤسسي: {schoolMetric.institutionalPct}%
                            </span>
                            <span className="text-light-secondary">
                              الاعتماد البرامجي: {schoolMetric.programmaticPct}%
                            </span>
                            <span className="text-light-on-surface-variant">
                              الكادر القارّ: {schoolMetric.permanentFacultyPct}%
                            </span>
                          </div>
                        )}
                      </header>

                      <div className="w-full overflow-x-auto">
                        <table className="w-full text-right border-collapse">
                          <thead className="border-b border-light-outline-variant bg-light-surface-container-low/40">
                            <tr>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                القسم العلمي
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                البرنامج الدراسي
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                الدرجات المعتمدة
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                الساعات
                              </th>
                              <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                جاهزية الاعتماد البرامجي
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-light-outline-variant">
                            {filteredDepts.flatMap((dept) =>
                              dept.programs.map((prog) => {
                                const overallProg = Math.round(
                                  prog.baseCurriculumPct * 0.4 +
                                    prog.baseSyllabusPct * 0.3 +
                                    prog.baseAssessmentPct * 0.3,
                                );
                                return (
                                  <tr key={prog.id} className="hover:bg-light-surface-container-low/40">
                                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                                      {dept.nameAr}
                                    </td>
                                    <td className="px-gutter-md py-gutter-sm">
                                      <span className="font-body text-body-sm font-semibold text-light-on-surface block">
                                        {prog.titleAr}
                                      </span>
                                      <span className="font-mono text-label-sm text-light-on-surface-variant">
                                        {prog.code} · {prog.titleEn}
                                      </span>
                                    </td>
                                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                                      {prog.degrees
                                        .map((d) =>
                                          d === 'diploma'
                                            ? 'دبلوم عالي'
                                            : d === 'msc'
                                              ? 'ماجستير'
                                              : 'دكتوراه',
                                        )
                                        .join(' · ')}
                                    </td>
                                    <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                                      {prog.credits} س
                                    </td>
                                    <td className="px-gutter-md py-gutter-sm">
                                      <div className="flex items-center gap-2 min-w-[140px]">
                                        <span
                                          className={`font-mono text-body-sm font-bold tabular-nums ${
                                            overallProg >= 85 ? 'text-success' : 'text-warning'
                                          }`}
                                        >
                                          {overallProg}%
                                        </span>
                                        <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${
                                              overallProg >= 85 ? 'bg-success' : 'bg-warning'
                                            }`}
                                            style={{ width: `${overallProg}%` }}
                                          />
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              }),
                            )}
                          </tbody>
                        </table>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Panel 2 */}
          {activeTab === 'faculty' && (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  لإدارة السجل المركزي لهيئة التدريس بجميع مدارس الأكاديمية (التعيين، النقل بين المدارس، الإجازات العلمية الطويلة، والتقاعد) انتقل للبوابة المركزية.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.AcademyFacultyAffairs)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
                >
                  فتح شؤون هيئة التدريس للأكاديمية (كل المدارس)
                </button>
              </div>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        عضو هيئة التدريس
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        القرار المرفوع
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        توصية اللجنة العلمية
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الاعتماد
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    <tr>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">
                        د. طارق فرج العوامي
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        ترقية علمية إلى درجة «أستاذ»
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-success">
                        موافقة بالإجماع (5 بحوث محكمة)
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {awamiPromoted ? (
                          <Badge variant="success">تم اعتماد الترقية</Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              approveVpDecision(
                                'promo_FAC_1129',
                                'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                                'اعتماد الترقية العلمية للدكتور طارق العوامي إلى درجة أستاذ',
                              );
                              promoteFacultyMember('FAC-1129', 'أستاذ');
                            }}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                          >
                            اعتماد الترقية
                          </button>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Panel 3 */}
          {activeTab === 'results' && (
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المحضر والفصل
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نسبة النجاح الإجمالية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المصادقة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      مدرسة العلوم التطبيقية والهندسية
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                      نتائج الدور الأول — ربيع 2026
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">89.4%</td>
                    <td className="px-gutter-md py-gutter-md">
                      {engResultsApproved ? (
                        <Badge variant="success">تم الاعتماد والمصادقة</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            approveVpDecision(
                              'eng_results',
                              'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                              'المصادقة النهائية على نتائج الدور الأول لمدرسة العلوم التطبيقية والهندسية',
                            )
                          }
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                        >
                          اعتماد النتائج النهائية
                        </button>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Panel 4: Institutional Accreditation & Compliance PDF Report */}
          {activeTab === 'accreditation' && (
            <div className="flex flex-col gap-gutter-md">
              {/* Filter & PDF Export Controls */}
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-end justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-end gap-gutter-sm">
                  <div className="flex flex-col gap-1 min-w-[220px]">
                    <label
                      htmlFor="vp-accreditation-school"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      نطاق المدرسة العلمية
                    </label>
                    <SearchableSelect
                      id="vp-accreditation-school"
                      value={accreditationSchoolScope}
                      onChange={(e) => setAccreditationSchoolScope(e.target.value)}
                      searchPlaceholder="اختر المدرسة..."
                      className="w-full"
                    >
                      <option value="all">كافة المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
                      {ACADEMY_SCHOOLS.map((school) => (
                        <option key={school} value={school}>
                          {school}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>

                  <div className="flex flex-col gap-1 min-w-[210px]">
                    <label
                      htmlFor="vp-accreditation-term"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      الفصل الدراسي للتقرير
                    </label>
                    <SearchableSelect
                      id="vp-accreditation-term"
                      value={accreditationTermId}
                      onChange={(e) => setAccreditationTermId(e.target.value)}
                      searchPlaceholder="اختر الفصل..."
                      className="w-full"
                    >
                      {academicTerms.map((term) => (
                        <option key={term.id} value={term.id}>
                          {term.label} · {term.year}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>

                  <div className="flex flex-col gap-1 min-w-[180px]">
                    <label
                      htmlFor="vp-accreditation-lang"
                      className="font-label text-label-sm text-light-on-surface-variant"
                    >
                      لغة التصدير الرسمية
                    </label>
                    <SearchableSelect
                      id="vp-accreditation-lang"
                      value={reportLang}
                      onChange={(e) => setReportLang(e.target.value as 'ar' | 'en')}
                      searchPlaceholder="اللغة..."
                      className="w-full"
                    >
                      <option value="ar">العربية (المعتمدة)</option>
                      <option value="en">الإنجليزية (للمعادلة الدولية)</option>
                    </SearchableSelect>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <button
                    type="button"
                    onClick={handleOpenInPdfViewer}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      tune
                    </span>
                    <span>تخصيص الختم وQR في العارض</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDirectExportPdf}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      picture_as_pdf
                    </span>
                    <span>حفظ / تصدير التقرير PDF</span>
                  </button>
                </div>
              </div>

              {/* 5 Compliance Pillars Summary Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-gutter-sm">
                {accreditationReport.pillars.map((pillar) => (
                  <article
                    key={pillar.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-label-sm text-light-primary">{pillar.code}</span>
                      <Badge
                        variant={
                          pillar.status === 'compliant'
                            ? 'success'
                            : pillar.status === 'attention'
                              ? 'warning'
                              : 'error'
                        }
                      >
                        {pillar.score}%
                      </Badge>
                    </div>
                    <h3 className="font-label text-label-md text-light-on-surface">
                      {pillar.arTitle}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {pillar.liveSummaryAr}
                    </p>
                    <div className="w-full h-1.5 rounded-full bg-light-surface-container-high overflow-hidden mt-1">
                      <div
                        className={`h-full rounded-full ${
                          pillar.status === 'compliant'
                            ? 'bg-success'
                            : pillar.status === 'attention'
                              ? 'bg-warning'
                              : 'bg-light-error'
                        }`}
                        style={{ width: `${pillar.score}%` }}
                      />
                    </div>
                  </article>
                ))}
              </div>

              {/* Embedded Live A4 Document Preview */}
              <div className="bg-light-surface-container-high border border-light-outline-variant rounded-md p-gutter-lg flex justify-center">
                <AccreditationComplianceReportSheet
                  report={accreditationReport}
                  docLang={reportLang}
                  includeQr
                  includeSeal
                  includeSignatures
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}
