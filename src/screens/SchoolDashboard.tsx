import { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { ACTIVE_SCHOOL_NAME, usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';

type SchoolTab = 'departments' | 'endorsements' | 'faculty' | 'oversight';

interface SchoolDepartmentSummary {
  code: string;
  name: string;
  headName: string;
  headCode: string;
  programsLabel: string;
  activeStudents: number;
  facultyCount: number;
  pendingCouncilItems: number;
  councilStatus: string;
  primaryDept: boolean;
}

export function SchoolDashboard() {
  const {
    facultyMembers,
    coordinatorAssignments,
    coordinatorSyllabi,
    coordinatorEquivalencies,
    committeeProposals,
    deptGradeSheets,
    departmentStudentFiles,
    vpDecisions,
    approveVpDecision,
    setPrintDocKey,
    setPrintStudentId,
    openStudentFilePage,
    navigate,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<SchoolTab>('departments');
  const [facultySearch, setFacultySearch] = useState('');
  const [facultyTypeFilter, setFacultyTypeFilter] = useState<'all' | 'permanent' | 'collaborator'>(
    'all',
  );

  const deptCurApproved = Boolean(vpDecisions['dept_curriculum_approval']);
  const schoolCurRatified = Boolean(vpDecisions['school_curriculum_ratification']);

  const deptApprovedSyllabi = useMemo(
    () => coordinatorSyllabi.filter((s) => s.status === 'approved'),
    [coordinatorSyllabi],
  );
  const deptApprovedEquivs = useMemo(
    () => coordinatorEquivalencies.filter((e) => e.status === 'approved'),
    [coordinatorEquivalencies],
  );
  const deptApprovedCommittees = useMemo(
    () => committeeProposals.filter((c) => c.approved),
    [committeeProposals],
  );

  const pendingCouncilEndorsements =
    (deptCurApproved && !schoolCurRatified ? 1 : 0) +
    deptApprovedCommittees.filter((c) => !vpDecisions[`school_committee_${c.id}`]).length +
    deptApprovedSyllabi.filter((s) => !vpDecisions[`school_syllabus_${s.code}`]).length +
    deptApprovedEquivs.filter((e) => !vpDecisions[`school_equiv_${e.id}`]).length;

  const schoolFacultyMembers = useMemo(
    () => facultyMembers.filter((f) => f.school === ACTIVE_SCHOOL_NAME),
    [facultyMembers],
  );

  const permanentFacultyCount = schoolFacultyMembers.filter((f) => f.typeKey === 'permanent').length;
  const collaboratorFacultyCount = schoolFacultyMembers.filter((f) => f.typeKey === 'collaborator').length;

  const departmentsOverview: SchoolDepartmentSummary[] = [
    {
      code: 'DEPT-SE-01',
      name: 'قسم هندسة البرمجيات',
      headName: 'د. علي المبروك الترهوني',
      headCode: 'DEPT-SE-01',
      programsLabel: 'ماجستير هندسة البرمجيات',
      activeStudents: departmentStudentFiles.filter((f) => f.programKey === 'msc').length + 46,
      facultyCount: Math.max(1, schoolFacultyMembers.filter((f) => f.department.includes('البرمجيات')).length),
      pendingCouncilItems: pendingCouncilEndorsements,
      councilStatus: pendingCouncilEndorsements > 0 ? 'محال لمجلس المدرسة' : 'مكتمل المصادقة',
      primaryDept: true,
    },
    {
      code: 'DEPT-CS-02',
      name: 'قسم علوم الحاسوب',
      headName: 'أ.د. سالم عمر الفيتوري',
      headCode: 'DEPT-CS-02',
      programsLabel: 'دكتوراه علوم الحاسوب',
      activeStudents: departmentStudentFiles.filter((f) => f.programKey === 'phd').length + 28,
      facultyCount: Math.max(1, schoolFacultyMembers.filter((f) => f.department.includes('الحاسوب')).length),
      pendingCouncilItems: 0,
      councilStatus: 'مستقر أكاديمياً',
      primaryDept: false,
    },
    {
      code: 'DEPT-CY-03',
      name: 'قسم الأمن السيبراني والشبكات',
      headName: 'د. نادية مصطفى البرغثي',
      headCode: 'DEPT-CY-03',
      programsLabel: 'الدبلوم العالي في الأمن السيبراني',
      activeStudents: departmentStudentFiles.filter((f) => f.programKey === 'diploma').length + 34,
      facultyCount: Math.max(1, schoolFacultyMembers.filter((f) => f.department.includes('السيبراني')).length),
      pendingCouncilItems: 0,
      councilStatus: 'مستقر أكاديمياً',
      primaryDept: false,
    },
  ];

  const filteredFaculty = useMemo(() => {
    const q = facultySearch.trim().toLowerCase();
    return schoolFacultyMembers.filter((member) => {
      const matchesType = facultyTypeFilter === 'all' || member.typeKey === facultyTypeFilter;
      const matchesQuery =
        !q ||
        member.name.toLowerCase().includes(q) ||
        member.id.toLowerCase().includes(q) ||
        member.department.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [schoolFacultyMembers, facultySearch, facultyTypeFilter]);

  const sealedSheetsCount = deptGradeSheets.filter((s) => s.examsOfficeApproved).length;
  const deptApprovedSheetsCount = deptGradeSheets.filter((s) => s.approved).length;

  return (
    <PortalLayout
      role={PortalRole.School}
      title="لوحة المدرسة العلمية ومجلس المدرسة"
      subtitle="مدرسة العلوم التطبيقية والهندسية — الإشراف العام على الأقسام العلمية، تصديق خطط البرامج ومقترحات اللجان، ومتابعة الكادر التدريسي"
    >
      <RoleDirectorCue
        role={PortalRole.School}
        activeEpisodeLabel="الحلقتان 1 و 5: إشراف المدرسة وتصديق الخطط ولجان المناقشة للقيادة العليا"
        actions={[
          {
            id: 'sch_endorsements',
            label: 'تصديقات مجلس المدرسة',
            statusText:
              pendingCouncilEndorsements > 0
                ? `${pendingCouncilEndorsements} إحالات بانتظار التصديق`
                : 'كافة الإحالات مصدّقة',
            urgent: pendingCouncilEndorsements > 0,
            done: pendingCouncilEndorsements === 0,
            onClick: () => setActiveTab('endorsements'),
          },
          {
            id: 'sch_depts',
            label: 'الأقسام العلمية التابعة',
            statusText: `${departmentsOverview.length} أقسام · ${coordinatorAssignments.length} برامج`,
            onClick: () => setActiveTab('departments'),
          },
          {
            id: 'sch_curriculum',
            label: 'الخطط الدراسية بالمدرسة',
            statusText: 'اعتماد ورفع الخطط للشؤون العلمية',
            onClick: () => navigate(ScreenId.ProgramCurriculumManagement),
          },
          {
            id: 'sch_bi',
            label: 'مؤشرات المدرسة والتقارير',
            statusText: 'تقارير الأداء والمخرجات البحثية',
            onClick: () => navigate(ScreenId.ReportsAnalyticsBI),
          },
        ]}
      />

      {/* 4 Interactive Summary KPI Cards */}
      <section
        aria-label="مؤشرات المدرسة العلمية"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          aria-pressed={activeTab === 'departments'}
          onClick={() => setActiveTab('departments')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'departments'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الأقسام العلمية والبرامج
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              account_balance
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {departmentsOverview.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              أقسام علمية تابعة ({coordinatorAssignments.length} برامج)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            إشراف مجلس المدرسة على الأقسام العلمية
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'endorsements'}
          onClick={() => setActiveTab('endorsements')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'endorsements'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إحالات بانتظار تصديق المجلس
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {pendingCouncilEndorsements}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              موضوعاً محالاً من الأقسام
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            خطط برامج، لجان مناقشة، توصيفات ومعادلات
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'faculty'}
          onClick={() => setActiveTab('faculty')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'faculty'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              أعضاء هيئة التدريس بالمدرسة
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {schoolFacultyMembers.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              ({permanentFacultyCount} قارّ · {collaboratorFacultyCount} متعاون)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            التوزيع التدريسي والبحثي على أقسام المدرسة
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'oversight'}
          onClick={() => setActiveTab('oversight')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'oversight'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              مؤشرات النتائج والبحث
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              analytics
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {sealedSheetsCount}/{deptGradeSheets.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              كشوف مقفلة نهائياً
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {deptApprovedSheetsCount} معتمدة قسمياً · {departmentStudentFiles.length} ملفاً بحثياً نشطاً
          </p>
        </button>
      </section>

      {/* Workspace Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام لوحة المدرسة العلمية"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          {[
            { id: 'departments' as const, label: 'الأقسام العلمية والبرامج' },
            {
              id: 'endorsements' as const,
              label:
                pendingCouncilEndorsements > 0
                  ? `اعتمادات مجلس المدرسة (${pendingCouncilEndorsements})`
                  : 'اعتمادات مجلس المدرسة',
            },
            { id: 'faculty' as const, label: 'الهيئة التدريسية بالمدرسة' },
            { id: 'oversight' as const, label: 'متابعة النتائج والملفات البحثية' },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === tab.id
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Academic Departments & Programs Overview */}
        {activeTab === 'departments' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  هيكلة الأقسام العلمية التابعة لمدرسة العلوم التطبيقية والهندسية
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  متابعة أداء رؤساء الأقسام العلمية ومستوى استقرار البرامج الدراسية ورفع التوصيات للقيادة العليا
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.ProgramCurriculumManagement)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    schema
                  </span>
                  <span className="font-label text-label-md">مراجعة الخطط الدراسية</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.ReportsAnalyticsBI)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    analytics
                  </span>
                  <span className="font-label text-label-md">مركز تقارير المدرسة والقيادة</span>
                </button>
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رمز القسم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      القسم العلمي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رئيس القسم العلمي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      البرامج المشغّلة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطلبة / الكادر
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      حالة الإحالات لمجلس المدرسة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {departmentsOverview.map((dept) => (
                    <tr
                      key={dept.code}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                        {dept.code}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-label text-label-lg text-light-on-surface">
                        {dept.name}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {dept.headName}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {dept.programsLabel}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums text-light-on-surface">
                        {dept.activeStudents} طالباً · {dept.facultyCount} أساتذة
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {dept.pendingCouncilItems > 0 ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('endorsements')}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-warning-container text-on-warning-container hover:opacity-90 font-label text-label-md whitespace-nowrap"
                          >
                            <span>{dept.pendingCouncilItems} بانتظار التصديق</span>
                          </button>
                        ) : (
                          <Badge variant="success">{dept.councilStatus}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: School Council Endorsements */}
        {activeTab === 'endorsements' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Curriculum Plan Endorsement */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    اعتماد وتصديق خطة البرنامج الدراسي المرفوعة من القسم
                  </h2>
                  <Badge
                    variant={
                      schoolCurRatified ? 'success' : deptCurApproved ? 'warning' : 'secondary'
                    }
                  >
                    {schoolCurRatified
                      ? 'مصادق عليها من مجلس المدرسة'
                      : deptCurApproved
                        ? 'معتمدة من القسم وبانتظار مجلس المدرسة'
                        : 'بانتظار اعتماد مجلس القسم أولاً'}
                  </Badge>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  توصية المنسق ← اعتماد مجلس القسم العلمي ← تصديق مجلس المدرسة العلمية ← الرفع للقيادة العليا
                </p>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={!deptCurApproved || schoolCurRatified}
                  onClick={() =>
                    approveVpDecision(
                      'school_curriculum_ratification',
                      'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                      'تصديق مجلس المدرسة العلمية على خطة البرنامج الدراسي وإحالتها للقيادة العليا',
                    )
                  }
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    verified
                  </span>
                  <span className="font-label text-label-md">
                    {schoolCurRatified ? 'تمت المصادقة المجلسية' : 'تصديق خطة البرنامج'}
                  </span>
                </button>
              </div>
            </section>

            {/* Committee Proposals Ratification */}
            <section className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  مقترحات لجان المناقشة والرسائل المحالة من الأقسام
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تُحال مقترحات تشكيل اللجان إلى مجلس المدرسة بعد اعتمادها من مجلس القسم العلمي للمصادقة ورفعها لوكيل البحث العلمي
                </p>
              </div>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب / الرقم
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نوع المقترح وتفاصيل اللجنة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        قرار القسم العلمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        تصديق مجلس المدرسة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {committeeProposals.map((item) => {
                      const councilKey = `school_committee_${item.id}`;
                      const isCouncilRatified = Boolean(vpDecisions[councilKey]);
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-label text-label-lg text-light-on-surface block">
                              {item.studentName}
                            </span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                              {item.studentId}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-label text-label-md text-light-primary block">
                              {item.requestType}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {item.committeeDetails}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <Badge variant={item.approved ? 'success' : 'warning'}>
                              {item.approved ? 'معتمد من القسم العلمي' : 'قيد الدراسة بالقسم'}
                            </Badge>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            {isCouncilRatified ? (
                              <Badge variant="success">مصدق ومحال للقيادة</Badge>
                            ) : (
                              <button
                                type="button"
                                disabled={!item.approved}
                                onClick={() =>
                                  approveVpDecision(
                                    councilKey,
                                    'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                                    `تصديق مجلس المدرسة على مقترح لجنة (${item.studentName}) وإحالته للبحث العلمي`,
                                  )
                                }
                                className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                <span className="font-label text-label-md">تصديق وإحالة للبحث العلمي</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Syllabi & Equivalencies Ratification */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md items-stretch">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  توصيفات المقررات المعتمدة من الأقسام
                </h3>
                {deptApprovedSyllabi.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    لا توجد توصيفات مقررات معتمدة قسمياً بانتظار المصادقة حالياً.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {deptApprovedSyllabi.map((syl) => {
                      const sKey = `school_syllabus_${syl.code}`;
                      const ratified = Boolean(vpDecisions[sKey]);
                      return (
                        <div
                          key={syl.code}
                          className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-label-md text-light-primary block tabular-nums">
                              {syl.code} — {syl.title}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {syl.programName} · {syl.courseCoordinator}
                            </span>
                          </div>
                          {ratified ? (
                            <Badge variant="success">مصدق</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                approveVpDecision(
                                  sKey,
                                  'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                                  `تصديق مجلس المدرسة على توصيف المقرر ${syl.code}`,
                                )
                              }
                              className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
                            >
                              تصديق المجلس
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  معادلات المقررات المعتمدة من الأقسام
                </h3>
                {deptApprovedEquivs.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    لا توجد طلبات معادلة معتمدة قسمياً بانتظار المصادقة حالياً.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {deptApprovedEquivs.map((eq) => {
                      const eKey = `school_equiv_${eq.id}`;
                      const ratified = Boolean(vpDecisions[eKey]);
                      return (
                        <div
                          key={eq.id}
                          className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="min-w-0">
                            <span className="font-label text-label-md text-light-on-surface block">
                              {eq.studentName} ({eq.studentId})
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant block">
                              {eq.details} — {eq.transferSource}
                            </span>
                          </div>
                          {ratified ? (
                            <Badge variant="success">مصدق</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                approveVpDecision(
                                  eKey,
                                  'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                                  `تصديق مجلس المدرسة على معادلة الطالب ${eq.studentName}`,
                                )
                              }
                              className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
                            >
                              تصديق المجلس
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* Tab 3: School-Wide Faculty Roster */}
        {activeTab === 'faculty' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={facultySearch}
                  onChange={(e) => setFacultySearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الرمز أو القسم..."
                  aria-label="بحث في الهيئة التدريسية"
                  className="w-64 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface"
                />
                <SearchableSelect
                  aria-label="تصفية حسب صفة التعاقد"
                  value={facultyTypeFilter}
                  onChange={(e) =>
                    setFacultyTypeFilter(e.target.value as 'all' | 'permanent' | 'collaborator')
                  }
                  searchPlaceholder="ابحث في صفة التعاقد..."
                  className="min-w-[205px]"
                >
                  <option value="all">جميع أعضاء هيئة التدريس</option>
                  <option value="permanent">أعضاء هيئة التدريس القارّون</option>
                  <option value="collaborator">الأساتذة المتعاونون</option>
                </SearchableSelect>
              </div>
              <button
                type="button"
                onClick={() => navigate(ScreenId.FacultyAffairsManagement)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>فتح سجل شؤون هيئة التدريس</span>
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرمز
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاسم والدرجة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      القسم / التخصص
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النصاب التدريسي والبحثي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة الوظيفية
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredFaculty.map((member) => (
                    <tr
                      key={member.id}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                        {member.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-label text-label-lg text-light-on-surface block">
                          {member.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {member.rank} · {member.type}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface">
                        {member.department}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums text-light-on-surface-variant">
                        {member.teachingLoad} · {member.supervisionLoad}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={member.typeKey === 'permanent' ? 'success' : 'secondary'}>
                          {member.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: School Oversight on Grade Sheets, Research Files & PDF Reports */}
        {activeTab === 'oversight' && (
          <div className="flex flex-col gap-gutter-lg">
            <section className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  رقابة المدرسة على كشوف الدرجات الفصلية (قراءة ومتابعة)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  يُرفع الكشف من الأستاذ ← يعتمده رئيس القسم العلمي ← يُختم من الدراسة والامتحانات؛ وتتابع المدرسة نسب الإنجاز
                </p>
              </div>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقرر
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        أستاذ المادة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطلبة / النجاح
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        مرحلة الاعتماد
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {deptGradeSheets.map((sheet) => (
                      <tr
                        key={sheet.code}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-mono text-label-md text-light-primary block tabular-nums">
                            {sheet.code}
                          </span>
                          <span className="font-body text-body-md text-light-on-surface">
                            {sheet.title}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                          {sheet.instructor}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums text-light-on-surface">
                          {sheet.studentCount} طالباً ({sheet.passRate})
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge
                            variant={
                              sheet.examsOfficeApproved
                                ? 'success'
                                : sheet.approved
                                  ? 'secondary'
                                  : 'warning'
                            }
                          >
                            {sheet.examsOfficeApproved
                              ? 'معتمد ومقفل بالدراسة والامتحانات'
                              : sheet.approved
                                ? 'معتمد قسمياً ومحَال للامتحانات'
                                : sheet.submittedByProfessor
                                  ? 'بانتظار اعتماد القسم العلمي'
                                  : 'قيد الرصد لدى الأستاذ'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  ملخص المسار البحثي وتقارير التقدم PDF على مستوى المدرسة
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  معاينة حالة الرسائل العلمية وتصدير تقارير القيد والتقدم الأكاديمي الرسمية
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {departmentStudentFiles.map((file) => (
                  <article
                    key={file.studentId}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div>
                        <h3 className="font-headline text-title-md text-light-on-surface">
                          {file.studentName}
                        </h3>
                        <p className="font-mono text-body-sm text-light-primary tabular-nums">
                          {file.studentId} · {file.programName}
                        </p>
                      </div>
                      <Badge variant={file.researchProgress >= 80 ? 'success' : 'secondary'}>
                        {file.researchProgress}% إنجاز
                      </Badge>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {file.thesisTitle}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        المشرف: {file.supervisorName}
                      </span>
                      <div className="flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() =>
                            openStudentFilePage(file.studentId, ScreenId.SchoolDashboard, 'overview')
                          }
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap"
                        >
                          فتح ملف الطالب
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPrintStudentId(file.studentId);
                            setPrintDocKey('progress');
                            navigate(ScreenId.PrintingPdfViewer);
                          }}
                          className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap"
                        >
                          تصدير PDF
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
