import React, { useMemo, useState } from 'react';
import {
  AccreditationPillarsBenchmarkChart,
  AccreditationRadialRing,
  SchoolAndProgramAccreditationChart,
} from '../components/AccreditationCharts';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACADEMY_SCHOOLS, usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { QUALITY_STANDARDS_MATRIX } from '../data/qualityAssuranceData';
import { PortalRole, QualityAuditFinding, QualityEvaluationRecord, ScreenId } from '../types/portal';
import { computeAccreditationComplianceReport } from '../utils/accreditationCompliance';

type QaTab = 'overview' | 'faculty_eval' | 'audits_capa' | 'standards';

function computeRatingLabel(score: number): QualityEvaluationRecord['ratingLabel'] {
  if (score >= 90) return 'ممتاز';
  if (score >= 82) return 'جيد جداً';
  if (score >= 70) return 'جيد';
  return 'يتطلب تحسين';
}

export function QualityAssuranceOffice() {
  const {
    sessionRole,
    userProfile,
    navigate,
    setPrintDocKey,
    academicTerms,
    academicEngineConfig,
    vpDecisions,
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
    qualityEvaluations,
    qualityFindings,
    addQualityEvaluation,
    addQualityFinding,
    updateQualityFindingStatus,
    showToast,
  } = usePortal();

  const activeRole: PortalRole = sessionRole || PortalRole.QualityAssurance;
  const [activeTab, setActiveTab] = useState<QaTab>('overview');
  const [selectedSchool, setSelectedSchool] = useState<string>('all');
  const [chartCompareMode, setChartCompareMode] = useState<'schools' | 'programs'>('schools');
  const [evalSearch, setEvalSearch] = useState('');
  const [findingStatusFilter, setFindingStatusFilter] = useState<'all' | QualityAuditFinding['status']>('all');

  const allProgramCourses = useMemo(
    () => [...programCourses.msc, ...programCourses.phd, ...programCourses.diploma],
    [programCourses],
  );

  // New Faculty Evaluation Modal state
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [evalFacultyId, setEvalFacultyId] = useState(facultyMembers[0]?.id || 'FAC-1084');
  const [evalCourseCode, setEvalCourseCode] = useState(allProgramCourses[0]?.code || 'SE-612');
  const [evalSyllabusPct, setEvalSyllabusPct] = useState(94);
  const [evalAttendancePct, setEvalAttendancePct] = useState(92);
  const [evalGradingPct, setEvalGradingPct] = useState(93);
  const [evalFeedbackScore, setEvalFeedbackScore] = useState(4.6);
  const [evalNotes, setEvalNotes] = useState('');

  // New Audit Finding / CAPA Modal state
  const [capaModalOpen, setCapaModalOpen] = useState(false);
  const [capaSchool, setCapaSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [capaProgramName, setCapaProgramName] = useState('ماجستير هندسة البرمجيات');
  const [capaStandardCode, setCapaStandardCode] = useState('STD-02');
  const [capaSeverity, setCapaSeverity] = useState<QualityAuditFinding['severity']>('متوسطة');
  const [capaFindingText, setCapaFindingText] = useState('');
  const [capaActionText, setCapaActionText] = useState('');
  const [capaOwnerLabel, setCapaOwnerLabel] = useState('رئيس القسم ومنسق البرنامج');
  const [capaDueDate, setCapaDueDate] = useState('2026-12-30');

  const unifiedStudentFiles = useMemo(() => {
    const baseIds = new Set(departmentStudentFiles.map((f) => f.studentId));
    return [
      ...departmentStudentFiles,
      ...INITIAL_GRADUATE_STUDENT_FILES.filter((g) => !baseIds.has(g.studentId)),
    ];
  }, [departmentStudentFiles]);

  const currentTermLabel = academicTerms[0]
    ? `${academicTerms[0].label} (${academicTerms[0].year})`
    : 'فصل الخريف 2026';

  const accreditationReport = useMemo(
    () =>
      computeAccreditationComplianceReport({
        schoolScope: selectedSchool,
        academicTermLabel: currentTermLabel,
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
      selectedSchool,
      currentTermLabel,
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

  const filteredEvaluations = useMemo(() => {
    return qualityEvaluations.filter((item) => {
      const matchesSchool = selectedSchool === 'all' || item.school === selectedSchool;
      const q = evalSearch.trim().toLowerCase();
      const matchesSearch =
        q === '' ||
        item.facultyName.toLowerCase().includes(q) ||
        item.courseCode.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q);
      return matchesSchool && matchesSearch;
    });
  }, [qualityEvaluations, selectedSchool, evalSearch]);

  const filteredFindings = useMemo(() => {
    return qualityFindings.filter((item) => {
      const matchesSchool = selectedSchool === 'all' || item.school === selectedSchool;
      const matchesStatus = findingStatusFilter === 'all' || item.status === findingStatusFilter;
      return matchesSchool && matchesStatus;
    });
  }, [qualityFindings, selectedSchool, findingStatusFilter]);

  const avgTeachingScore = useMemo(() => {
    if (filteredEvaluations.length === 0) return 0;
    const sum = filteredEvaluations.reduce((acc, r) => acc + r.overallScorePct, 0);
    return Math.round(sum / filteredEvaluations.length);
  }, [filteredEvaluations]);

  const openFindingsCount = useMemo(
    () => filteredFindings.filter((f) => f.status !== 'closed').length,
    [filteredFindings],
  );

  const handleCreateEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    const fac = facultyMembers.find((f) => f.id === evalFacultyId) || facultyMembers[0];
    const course = allProgramCourses.find((c) => c.code === evalCourseCode);
    const feedbackPct = Math.round((Math.min(5, Math.max(1, evalFeedbackScore)) / 5) * 100);
    const overallScorePct = Math.round(
      evalSyllabusPct * 0.3 +
        evalAttendancePct * 0.25 +
        evalGradingPct * 0.25 +
        feedbackPct * 0.2,
    );
    const ratingLabel = computeRatingLabel(overallScorePct);
    const created = addQualityEvaluation({
      facultyId: fac?.id || evalFacultyId,
      facultyName: fac?.name || 'عضو هيئة تدريس',
      school: fac?.school || ACADEMY_SCHOOLS[0],
      department: fac?.department || 'القسم العلمي',
      courseCode: course?.code || evalCourseCode,
      courseTitle: course?.name || evalCourseCode,
      term: 'خريف 2026',
      syllabusCompliancePct: evalSyllabusPct,
      attendanceCompliancePct: evalAttendancePct,
      gradingPunctualityPct: evalGradingPct,
      studentFeedbackScore: Number(evalFeedbackScore.toFixed(1)),
      overallScorePct,
      ratingLabel,
      evaluatorName: userProfile?.displayName || 'د. عائشة بشير الورفلي (QA-EVAL-01)',
      notes: evalNotes.trim() || undefined,
    });
    if (created) {
      setEvalModalOpen(false);
      setEvalNotes('');
    }
  };

  const handleCreateFinding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaFindingText.trim() || !capaActionText.trim()) {
      showToast('يرجى إدخال نص الملاحظة التدقيقية والإجراء التصحيحي المطلوب.');
      return;
    }
    const std = QUALITY_STANDARDS_MATRIX.find((s) => s.code === capaStandardCode);
    const created = addQualityFinding({
      school: capaSchool,
      programName: capaProgramName.trim() || 'البرامج الأكاديمية بالمدرسة',
      standardCode: capaStandardCode,
      standardTitle: std?.title || 'معايير الجودة والاعتماد',
      severity: capaSeverity,
      findingText: capaFindingText.trim(),
      correctiveAction: capaActionText.trim(),
      ownerRoleLabel: capaOwnerLabel.trim() || 'رئيس القسم العلمي',
      dueDate: capaDueDate,
    });
    if (created) {
      setCapaModalOpen(false);
      setCapaFindingText('');
      setCapaActionText('');
    }
  };

  const handleOpenAccreditationPdf = () => {
    setPrintDocKey('accreditation_compliance');
    navigate(ScreenId.PrintingPdfViewer, activeRole);
  };

  const tabClass = (key: QaTab) =>
    `pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
      activeTab === key
        ? 'border-light-primary text-light-primary'
        : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
    }`;

  return (
    <PortalLayout
      role={activeRole}
      title="مكتب الجودة وتقييم الأداء والاعتماد الأكاديمي"
      subtitle="متابعة مؤشرات الاعتماد المؤسسي والبرامجي للمدارس التسع، تقييم الأداء التدريسي، والتدقيق الداخلي وفق معايير NQAA واللائحة 501"
    >
      {/* Top Action & Scope Strip */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label htmlFor="qa-school-filter" className="font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
            نطاق المدرسة العلمية:
          </label>
          <SearchableSelect
            id="qa-school-filter"
            value={selectedSchool}
            onChange={(e) => setSelectedSchool(e.target.value)}
            searchPlaceholder="ابحث عن المدرسة العلمية..."
            className="min-w-[260px]"
          >
            <option value="all">جميع المدارس العلمية ({ACADEMY_SCHOOLS.length} مدارس)</option>
            {ACADEMY_SCHOOLS.map((school) => (
              <option key={school} value={school}>
                {school}
              </option>
            ))}
          </SearchableSelect>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {accreditationReport.summaryMetrics.studyProgramsCount} برنامج دراسات عليا ·{' '}
            {accreditationReport.summaryMetrics.departmentsCount} قسم علمي
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setEvalModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-gutter-md py-2 min-h-[40px] rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              rate_review
            </span>
            <span>تقييم أداء تدريسي</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAccreditationPdf}
            className="inline-flex items-center gap-1.5 px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>تصدير تقرير الجودة والاعتماد PDF</span>
          </button>
        </div>
      </section>

      {/* 4 Single-Elevation KPI Strip */}
      <section
        aria-label="المؤشرات التنفيذية لمكتب الجودة وتقييم الأداء"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              نسبة الاعتماد المؤسسي
            </h2>
            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
              {accreditationReport.readinessLabelAr}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {accreditationReport.institutionalAccreditationPct}%
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              الهدف ≥ 85%
            </span>
          </div>
          <p className="font-body text-body-xs text-light-on-surface-variant">
            حوكمة اللائحة 501 · كفاية الكادر · بوابات الضبط
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              نسبة الاعتماد البرامجي
            </h2>
            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
              {accreditationReport.programMetrics.filter((p) => p.overallPct >= 85).length} /{' '}
              {accreditationReport.programMetrics.length} مسارات
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {accreditationReport.programmaticAccreditationPct}%
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {accreditationReport.schoolAccreditationMetrics.length} مدارس
            </span>
          </div>
          <p className="font-body text-body-xs text-light-on-surface-variant">
            توصيف المقررات · المحاضر · تقدم الأطروحات
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              متوسط تقييم الأداء التدريسي
            </h2>
            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
              {filteredEvaluations.length} تقييمات
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {avgTeachingScore}%
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {computeRatingLabel(avgTeachingScore)}
            </span>
          </div>
          <p className="font-body text-body-xs text-light-on-surface-variant">
            التزام التوصيف · رصد الحضور · دقة التقييم
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات الإجراء التصحيحي (CAPA)
            </h2>
            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
              إجمالي {filteredFindings.length}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`font-mono text-headline-lg tabular-nums ${
                openFindingsCount > 0 ? 'text-warning' : 'text-success'
              }`}
            >
              {openFindingsCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              قيد المتابعة والإغلاق
            </span>
          </div>
          <p className="font-body text-body-xs text-light-on-surface-variant">
            ملاحظات التدقيق الداخلي وتصويب البرامج
          </p>
        </article>
      </section>

      {/* Main Tabbed Workspace */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام مكتب الجودة وتقييم الأداء"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'overview'}
            onClick={() => setActiveTab('overview')}
            className={tabClass('overview')}
          >
            مؤشرات الجودة والاعتماد بالمدارس
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'faculty_eval'}
            onClick={() => setActiveTab('faculty_eval')}
            className={tabClass('faculty_eval')}
          >
            تقييم أداء هيئة التدريس والمقررات ({filteredEvaluations.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'audits_capa'}
            onClick={() => setActiveTab('audits_capa')}
            className={tabClass('audits_capa')}
          >
            التدقيق الداخلي والإجراءات التصحيحية ({openFindingsCount})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'standards'}
            onClick={() => setActiveTab('standards')}
            className={tabClass('standards')}
          >
            مصفوفة معايير الجودة واللائحة 501
          </button>
        </div>

        {/* TAB 1: Overview & D3 Charts */}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
              <article className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col items-center justify-between gap-gutter-sm text-center">
                <header className="w-full flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant">
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    مؤشر الاعتماد الكلي الموحد
                  </h3>
                  <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                    {accreditationReport.refCode}
                  </span>
                </header>
                <div className="flex flex-col gap-gutter-md py-2 w-full">
                  <AccreditationRadialRing
                    percentage={accreditationReport.institutionalAccreditationPct}
                    label="الاعتماد المؤسسي"
                    sublabel={`كادر قارّ ${accreditationReport.summaryMetrics.permanentFacultyPct}% · ${accreditationReport.summaryMetrics.sodViolationsCount} تعارض SoD`}
                    tone={accreditationReport.institutionalAccreditationPct >= 85 ? 'success' : 'primary'}
                  />
                  <AccreditationRadialRing
                    percentage={accreditationReport.programmaticAccreditationPct}
                    label="الاعتماد البرامجي"
                    sublabel={`خطط معتمدة ${accreditationReport.curriculumReadinessPct}% · نجاح ${accreditationReport.summaryMetrics.avgPassRate}%`}
                    tone={accreditationReport.programmaticAccreditationPct >= 85 ? 'success' : 'secondary'}
                  />
                </div>
                <p className="font-body text-body-xs text-light-on-surface-variant text-balance">
                  متوسط التوافق العام ({accreditationReport.overallScore}%) عبر {accreditationReport.pillars.length} محاور رئيسية للاعتماد الأكاديمي.
                </p>
              </article>

              <article className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <header className="flex items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant">
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    مقارنة محاور الاعتماد الخمسة مقابل عتبة الجودة المستهدفة
                  </h3>
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    بيانات حية من المنظومة
                  </span>
                </header>
                <AccreditationPillarsBenchmarkChart pillars={accreditationReport.pillars} />
              </article>
            </div>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <header className="flex flex-wrap items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant">
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    توزيع جاهزية الاعتماد المؤسسي والبرامجي على مستوى المدارس التسع
                  </h3>
                  <p className="font-body text-body-xs text-light-on-surface-variant">
                    يغطي جميع المدارس العلمية بالأكاديمية الليبية للدراسات العليا (academy.edu.ly)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <div
                    role="group"
                    aria-label="وضع عرض الاعتماد"
                    className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-low p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setChartCompareMode('schools')}
                      className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm whitespace-nowrap ${
                        chartCompareMode === 'schools'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      المدارس ({accreditationReport.schoolAccreditationMetrics.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartCompareMode('programs')}
                      className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm whitespace-nowrap ${
                        chartCompareMode === 'programs'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      المسارات ({accreditationReport.programMetrics.length})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(ScreenId.VicePresidentAcademic, activeRole)}
                    className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                  >
                    لوحة وكيل الشؤون العلمية
                  </button>
                </div>
              </header>
              <SchoolAndProgramAccreditationChart
                mode={chartCompareMode}
                schoolMetrics={accreditationReport.schoolAccreditationMetrics}
                programMetrics={accreditationReport.programMetrics}
                selectedSchool={selectedSchool}
                onSelectSchool={setSelectedSchool}
              />
            </article>

            {/* 9-School Detailed Readiness Table */}
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الأقسام · البرامج
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاعتماد المؤسسي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاعتماد البرامجي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      كفاية الكادر القارّ
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      تقدير الجاهزية
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {accreditationReport.schoolAccreditationMetrics.map((sch) => {
                    const readinessText =
                      sch.overallReadinessPct >= 85
                        ? 'مستوفي للاعتماد'
                        : sch.overallReadinessPct >= 75
                          ? 'جاهز بشروط'
                          : 'يتطلب خطة تصحيح';
                    return (
                      <tr key={sch.schoolName} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                          {sch.schoolName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {sch.departmentsCount} أقسام · {sch.programsCount} برامج
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-md text-light-primary tabular-nums">
                          {sch.institutionalPct}%
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-md text-success tabular-nums">
                          {sch.programmaticPct}%
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm tabular-nums">
                          {sch.permanentFacultyPct}% (نجاح {sch.passRate}%)
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-label text-label-sm">
                          <span
                            className={
                              sch.overallReadinessPct >= 85
                                ? 'text-success'
                                : sch.overallReadinessPct >= 75
                                  ? 'text-warning'
                                  : 'text-light-error'
                            }
                          >
                            {readinessText} ({sch.overallReadinessPct}%)
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: Faculty & Course Performance Evaluations */}
        {activeTab === 'faculty_eval' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={evalSearch}
                  onChange={(e) => setEvalSearch(e.target.value)}
                  placeholder="ابحث باسم الأستاذ، رمز المقرر، أو القسم..."
                  aria-label="بحث في تقييمات الأداء التدريسي"
                  className="w-72 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  متوسط الأداء التدريسي: <strong className="font-mono text-light-primary">{avgTeachingScore}%</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEvalModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span>إضافة تقييم أداء فصلي</span>
              </button>
            </div>

            {filteredEvaluations.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد تقييمات أداء تدريسي مطابقة لمرشح البحث والمدرسة المحددة.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSchool('all');
                    setEvalSearch('');
                  }}
                  className="px-gutter-md py-2 rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
                >
                  عرض جميع المدارس والتقييمات
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        عضو هيئة التدريس والمدرسة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقرر الدراسي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الالتزام بالتوصيف
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        انتظام الحضور 501
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        انضباط الرصد
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        استبيان الطلبة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        التقييم الإجمالي
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredEvaluations.map((ev) => (
                      <tr key={ev.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {ev.facultyName}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant">
                            {ev.school} · {ev.department}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {ev.courseCode}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface block">
                            {ev.courseTitle}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {ev.syllabusCompliancePct}%
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {ev.attendanceCompliancePct}%
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {ev.gradingPunctualityPct}%
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {ev.studentFeedbackScore.toFixed(1)} / 5.0
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-mono text-title-md text-light-primary tabular-nums">
                              {ev.overallScorePct}%
                            </span>
                            <span
                              className={`font-label text-label-sm ${
                                ev.overallScorePct >= 90
                                  ? 'text-success'
                                  : ev.overallScorePct >= 80
                                    ? 'text-light-primary'
                                    : 'text-warning'
                              }`}
                            >
                              {ev.ratingLabel} · {ev.evaluatedAt}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Internal Quality Audits & CAPA */}
        {activeTab === 'audits_capa' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div
                role="group"
                aria-label="تصفية الإجراءات التصحيحية"
                className="inline-flex items-center gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant"
              >
                {[
                  { id: 'all' as const, label: 'الكل' },
                  { id: 'open' as const, label: 'مفتوحة' },
                  { id: 'in_progress' as const, label: 'قيد المعالجة' },
                  { id: 'closed' as const, label: 'مغلقة ومعتمدة' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={findingStatusFilter === opt.id}
                    onClick={() => setFindingStatusFilter(opt.id)}
                    className={`px-gutter-sm py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors ${
                      findingStatusFilter === opt.id
                        ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setCapaModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_task
                </span>
                <span>تسجيل ملاحظة تدقيق وإجراء تصحيحي</span>
              </button>
            </div>

            {filteredFindings.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد ملاحظات تدقيق ضمن التصفية المحددة.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                {filteredFindings.map((finding) => (
                  <article
                    key={finding.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-2 text-body-xs text-light-on-surface-variant">
                        <span className="font-mono tabular-nums text-light-primary">
                          {finding.code} · {finding.standardCode}
                        </span>
                        <span
                          className={`font-label text-label-sm ${
                            finding.status === 'closed'
                              ? 'text-success'
                              : finding.status === 'in_progress'
                                ? 'text-light-primary'
                                : 'text-light-error'
                          }`}
                        >
                          {finding.status === 'closed'
                            ? 'مغلقة ومعتمدة'
                            : finding.status === 'in_progress'
                              ? 'قيد التنفيذ والمتابعة'
                              : 'مفتوحة — تتطلب معالجة'}
                        </span>
                      </div>

                      <h3 className="font-headline text-title-md text-light-on-surface">
                        {finding.school} — {finding.programName}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
                        {finding.findingText}
                      </p>
                      <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-body-xs text-light-on-surface-variant">
                        <strong className="text-light-on-surface">الإجراء التصحيحي: </strong>
                        {finding.correctiveAction}
                      </div>
                      <span className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                        الجهة المسؤولة: {finding.ownerRoleLabel} · الأهمية: {finding.severity} · الاستحقاق: {finding.dueDate}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                      {finding.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => updateQualityFindingStatus(finding.id, 'in_progress')}
                          className="px-gutter-md py-1.5 rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                        >
                          إحالة للتنفيذ والمتابعة
                        </button>
                      )}
                      {finding.status !== 'closed' && (
                        <button
                          type="button"
                          onClick={() => updateQualityFindingStatus(finding.id, 'closed')}
                          className="px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap"
                        >
                          اعتماد الإغلاق والتحقق
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Standards & Regulation 501 Matrix */}
        {activeTab === 'standards' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-1 gap-gutter-sm">
              {QUALITY_STANDARDS_MATRIX.map((std) => {
                const pillarMap: Record<string, string> = {
                  governance: 'governance_sod',
                  curriculum: 'programs',
                  faculty: 'faculty',
                  assessment: 'exams_attendance',
                  research: 'research',
                };
                const livePillar = accreditationReport.pillars.find(
                  (p) => p.id === (pillarMap[std.pillarId] || std.pillarId),
                );
                const livePct = livePillar?.score ?? accreditationReport.overallScore;
                const meetsTarget = livePct >= std.targetPct;
                return (
                  <article
                    key={std.code}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-1 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-body-xs text-light-on-surface-variant">
                        <span className="font-mono text-light-primary">{std.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{std.referenceCode}</span>
                      </div>
                      <h3 className="font-headline text-title-md text-light-on-surface">
                        {std.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {std.description}
                      </p>
                      <p className="font-body text-body-xs text-light-on-surface">
                        <strong>الشواهد المطلوبة: </strong>
                        {std.evidenceRequired}
                      </p>
                    </div>

                    <div className="flex items-center gap-gutter-lg shrink-0">
                      <div className="text-left">
                        <span className="font-label text-label-sm text-light-on-surface-variant block">
                          المؤشر الفعلي / المستهدف
                        </span>
                        <span
                          className={`font-mono text-headline-md tabular-nums ${
                            meetsTarget ? 'text-success' : 'text-warning'
                          }`}
                        >
                          {livePct}% / {std.targetPct}%
                        </span>
                      </div>
                      <span
                        className={`font-label text-label-md whitespace-nowrap ${
                          meetsTarget ? 'text-success' : 'text-warning'
                        }`}
                      >
                        {meetsTarget ? 'مستوفٍ للمعيار' : 'يتطلب متابعة'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Modal 1: Record Faculty & Course Performance Evaluation */}
      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title="تسجيل تقييم أداء تدريسي لمقرر"
        subtitle="توثيق التقييم الدوري لعضو هيئة التدريس وفق معايير الالتزام بالتوصيف، الحضور 501، دقة الرصد، وتقييم الطلبة"
      >
        <form onSubmit={handleCreateEvaluation} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="qa-eval-faculty" className="font-label text-label-md">
              عضو هيئة التدريس
            </label>
            <SearchableSelect
              id="qa-eval-faculty"
              value={evalFacultyId}
              onChange={(e) => setEvalFacultyId(e.target.value)}
              searchPlaceholder="ابحث عن الأستاذ..."
              className="w-full"
            >
              {facultyMembers.map((f) => (
                <option key={f.id} value={f.id} data-keywords={`${f.school} ${f.department}`}>
                  {f.name} — {f.school}
                </option>
              ))}
            </SearchableSelect>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="qa-eval-course" className="font-label text-label-md">
              المقرر الدراسي
            </label>
            <SearchableSelect
              id="qa-eval-course"
              value={evalCourseCode}
              onChange={(e) => setEvalCourseCode(e.target.value)}
              searchPlaceholder="ابحث برمز أو اسم المقرر..."
              className="w-full"
            >
              {allProgramCourses.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </SearchableSelect>
          </div>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>الالتزام بالتوصيف (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={evalSyllabusPct}
                onChange={(e) => setEvalSyllabusPct(Number(e.target.value))}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>انتظام الحضور 501 (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={evalAttendancePct}
                onChange={(e) => setEvalAttendancePct(Number(e.target.value))}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>انضباط رصد الدرجات (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={evalGradingPct}
                onChange={(e) => setEvalGradingPct(Number(e.target.value))}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>استبيان الطلبة (من 5.0)</span>
              <input
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={evalFeedbackScore}
                onChange={(e) => setEvalFeedbackScore(Number(e.target.value))}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 font-label text-label-sm">
            <span>توصيات مكتب الجودة وتقييم الأداء</span>
            <textarea
              rows={2}
              value={evalNotes}
              onChange={(e) => setEvalNotes(e.target.value)}
              placeholder="ملاحظات نوعية حول الأداء التدريسي أو التطوير المطلوب..."
              className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
            />
          </label>

          <div className="flex justify-end gap-gutter-sm pt-2">
            <button
              type="button"
              onClick={() => setEvalModalOpen(false)}
              className="px-gutter-md py-2 rounded border border-light-outline-variant font-label text-label-md"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              اعتماد وحفظ التقييم
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Create CAPA / Quality Audit Finding */}
      <Modal
        open={capaModalOpen}
        onClose={() => setCapaModalOpen(false)}
        title="تسجيل ملاحظة تدقيق وإجراء تصحيحي (CAPA)"
        subtitle="إصدار طلب إجراء تصحيحي مرتبط بمعايير الاعتماد للمدرسة العلمية أو البرنامج"
      >
        <form onSubmit={handleCreateFinding} className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>المدرسة العلمية</span>
              <select
                value={capaSchool}
                onChange={(e) => setCapaSchool(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                {ACADEMY_SCHOOLS.map((school) => (
                  <option key={school} value={school}>
                    {school}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>المعيار المرجعي</span>
              <select
                value={capaStandardCode}
                onChange={(e) => setCapaStandardCode(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                {QUALITY_STANDARDS_MATRIX.map((std) => (
                  <option key={std.code} value={std.code}>
                    {std.code} — {std.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>البرنامج العلمي المستهدف</span>
              <input
                type="text"
                required
                value={capaProgramName}
                onChange={(e) => setCapaProgramName(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </label>

            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>درجة الأهمية</span>
              <select
                value={capaSeverity}
                onChange={(e) => setCapaSeverity(e.target.value as QualityAuditFinding['severity'])}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="عالية">عالية</option>
                <option value="متوسطة">متوسطة</option>
                <option value="منخفضة">منخفضة</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 font-label text-label-sm">
            <span>وصف الملاحظة / الفجوة التدقيقية</span>
            <textarea
              rows={2}
              required
              value={capaFindingText}
              onChange={(e) => setCapaFindingText(e.target.value)}
              placeholder="صف الحالة المرصودة أثناء المراجعة الداخلية..."
              className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-1 font-label text-label-sm">
            <span>الإجراء التصحيحي المطلوب</span>
            <textarea
              rows={2}
              required
              value={capaActionText}
              onChange={(e) => setCapaActionText(e.target.value)}
              placeholder="حدد خطوات المعالجة والتحقق المطلوبة..."
              className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>الجهة المسؤولة عن التنفيذ</span>
              <input
                type="text"
                required
                value={capaOwnerLabel}
                onChange={(e) => setCapaOwnerLabel(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1 font-label text-label-sm">
              <span>تاريخ الاستحقاق</span>
              <input
                type="date"
                required
                value={capaDueDate}
                onChange={(e) => setCapaDueDate(e.target.value)}
                className="rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm"
              />
            </label>
          </div>

          <div className="flex justify-end gap-gutter-sm pt-2">
            <button
              type="button"
              onClick={() => setCapaModalOpen(false)}
              className="px-gutter-md py-2 rounded border border-light-outline-variant font-label text-label-md"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
            >
              إصدار طلب الإجراء التصحيحي
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
