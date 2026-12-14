import { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';

export function ProgramCoordinatorPortal() {
  const {
    navigate,
    coordinatorAssignments,
    coordinatorSyllabi,
    recommendSyllabusToDept,
    coordinatorEquivalencies,
    recommendEquivalencyToDept,
    departmentStudentFiles,
    programCourses,
    coordinatorAlerts,
    acknowledgeCoordinatorAlert,
    acknowledgeAllCoordinatorAlerts,
    openStudentFilePage,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<
    'syllabi' | 'equivalency' | 'students' | 'alerts' | 'quality'
  >('syllabi');
  const [selectedProgram, setSelectedProgram] = useState<'msc' | 'phd' | 'diploma'>('msc');
  const [scopeAllPrograms, setScopeAllPrograms] = useState(false);

  const unreadAlertsCount = coordinatorAlerts.filter((a) => !a.acknowledged).length;

  const activeAssignment =
    coordinatorAssignments.find((c) => c.programKey === selectedProgram) ||
    coordinatorAssignments[0];

  const programStudents = departmentStudentFiles.filter(
    (f) => scopeAllPrograms || f.programKey === selectedProgram,
  );
  const visibleSyllabi = coordinatorSyllabi.filter(
    (s) => scopeAllPrograms || s.programName === activeAssignment.programName,
  );
  const visibleEquivalencies = coordinatorEquivalencies.filter(
    (e) => scopeAllPrograms || e.programName === activeAssignment.programName,
  );
  const visibleAlerts = coordinatorAlerts.filter(
    (a) => scopeAllPrograms || a.programKey === selectedProgram,
  );

  return (
    <PortalLayout
      role={PortalRole.Coordinator}
      title="بوابة منسق البرنامج العلمي"
      subtitle={`تابع لرئيس القسم العلمي — ${activeAssignment.programName} (${activeAssignment.coordinatorName})`}
    >
      <RoleDirectorCue
        role={PortalRole.Coordinator}
        activeEpisodeLabel="الحلقتان 1 و 3: توصيف المقررات، المعادلات، وتنبيهات قيد البرنامج"
        actions={[
          {
            id: 'coord_alerts',
            label: 'تنبيهات القيد من القسم',
            statusText:
              unreadAlertsCount > 0
                ? `${unreadAlertsCount} تنبيهات بانتظار الاطلاع`
                : 'تم تأكيد كافة التنبيهات',
            urgent: unreadAlertsCount > 0,
            done: unreadAlertsCount === 0,
            onClick: () => setActiveTab('alerts'),
          },
          {
            id: 'coord_syllabi',
            label: 'رفع توصيف المقررات',
            statusText: `${coordinatorSyllabi.filter((s) => s.status === 'pending').length} توصيفات قيد الإعداد`,
            urgent: coordinatorSyllabi.some((s) => s.status === 'pending'),
            onClick: () => setActiveTab('syllabi'),
          },
          {
            id: 'coord_equiv',
            label: 'توصيات المعادلات',
            statusText: `${coordinatorEquivalencies.filter((e) => e.status === 'pending').length} معادلات للمراجعة`,
            urgent: coordinatorEquivalencies.some((e) => e.status === 'pending'),
            onClick: () => setActiveTab('equivalency'),
          },
          {
            id: 'coord_curriculum',
            label: 'تحديث الخطة الدراسية',
            statusText: 'رفع المقترح لرئيس القسم العلمي',
            onClick: () => navigate(ScreenId.ProgramCurriculumManagement),
          },
        ]}
      />

      {/* Program Selector Bar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-label text-label-md text-light-on-surface-variant">
            البرنامج العلمي المنسّق:
          </span>
          {coordinatorAssignments.map((assign) => (
            <button
              key={assign.programKey}
              type="button"
              onClick={() => setSelectedProgram(assign.programKey)}
              className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ${
                selectedProgram === assign.programKey
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {assign.programName}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="inline-flex items-center gap-gutter-xs cursor-pointer select-none font-body text-body-sm text-light-on-surface-variant">
            <input
              type="checkbox"
              checked={scopeAllPrograms}
              onChange={(e) => setScopeAllPrograms(e.target.checked)}
            />
            <span>عرض جميع برامج القسم</span>
          </label>
          <button
            type="button"
            onClick={() => navigate(ScreenId.ProgramCurriculumManagement)}
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
          >
            إدارة الخطة الدراسية ({activeAssignment.coordinatorId})
          </button>
        </div>
      </section>

      {unreadAlertsCount > 0 && (
        <section
          aria-label="تنبيهات جديدة من رئيس القسم العلمي"
          className="bg-warning-container/45 border border-warning/40 rounded-md px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              notifications_active
            </span>
            <span className="font-body text-body-md text-light-on-surface tabular-nums">
              وردت <strong className="font-semibold">{unreadAlertsCount}</strong> تنبيهات جديدة من
              رئيس القسم العلمي بشأن اعتماد أو رفض قيد الطلبة في المواد الدراسية.
            </span>
          </div>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
            >
              استعراض التنبيهات
            </button>
            <button
              type="button"
              onClick={acknowledgeAllCoordinatorAlerts}
              className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
            >
              تأكيد اطلاع الجميع
            </button>
          </div>
        </section>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">مقررات الخطة</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              schema
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {programCourses[selectedProgram].length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            مقرر إجباري واختياري مطروح
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إحالات التوصيف للقسم
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              verified
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {coordinatorSyllabi.filter((s) => s.status !== 'pending').length} /{' '}
            {coordinatorSyllabi.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {coordinatorSyllabi.filter((s) => s.status === 'approved').length} معتمدة من رئيس القسم
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              معادلات وخطط فردية
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              swap_horiz
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {coordinatorEquivalencies.filter((e) => e.status === 'pending').length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            بانتظار توصية المنسق وإحالتها للقسم
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">طلبة البرنامج</h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {activeAssignment.studentCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {programStudents.length} ملفات تفصيلية متاحة للعرض
          </p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام منسق البرنامج"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          {[
            { id: 'syllabi' as const, label: 'المقررات وتوصيفاتها' },
            { id: 'equivalency' as const, label: 'معادلة المواد والإرشاد' },
            { id: 'students' as const, label: 'ملفات الطلبة والدرجات والبحث' },
            {
              id: 'alerts' as const,
              label: `تنبيهات قيد الطلبة (${coordinatorAlerts.length})`,
            },
            { id: 'quality' as const, label: 'جودة الخطة الدراسية' },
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

        {/* Panel 1: Syllabi */}
        {activeTab === 'syllabi' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المقرر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    منسق المقرر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تحديث التوصيف
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإحالة والاعتماد
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {visibleSyllabi.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                      لا توجد توصيفات مقررات معلقة لهذا البرنامج؛ يمكنك تفعيل «عرض جميع برامج القسم» أو إدارة الخطة الدراسية.
                    </td>
                  </tr>
                ) : (
                  visibleSyllabi.map((item) => (
                    <tr key={item.code} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">
                        {item.title}
                        <span className="block font-body text-body-sm text-light-on-surface-variant">
                          {item.programName}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        {item.courseCoordinator}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm">
                        {item.updatedAt}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {item.status === 'approved' ? (
                          <Badge variant="success">معتمد من رئيس القسم</Badge>
                        ) : item.status === 'recommended' ? (
                          <Badge variant="secondary">أُحيل بتوصية لرئيس القسم</Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() => recommendSyllabusToDept(item.code)}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap"
                          >
                            توصية وإحالة لرئيس القسم
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Panel 2: Equivalency & Advising */}
        {activeTab === 'equivalency' && (
          <div className="flex flex-col gap-gutter-md">
            {visibleEquivalencies.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد طلبات معادلة أو خطط فردية للبرنامج المحدد حالياً.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                {visibleEquivalencies.map((eq) => (
                  <article
                    key={eq.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-gutter-sm mb-1">
                        <h3 className="font-headline text-title-lg">{eq.studentName}</h3>
                        <Badge
                          variant={
                            eq.status === 'approved'
                              ? 'success'
                              : eq.status === 'recommended'
                                ? 'secondary'
                                : 'warning'
                          }
                        >
                          {eq.status === 'approved'
                            ? 'معتمد من رئيس القسم'
                            : eq.status === 'recommended'
                              ? 'أُحيل بتوصية للقسم'
                              : 'بانتظار التوصية'}
                        </Badge>
                      </div>
                      <span className="font-mono text-body-sm text-light-on-surface-variant block mb-2">
                        {eq.studentId} • {eq.transferSource}
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {eq.details}
                      </p>
                    </div>
                    {eq.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => recommendEquivalencyToDept(eq.id)}
                        className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
                      >
                        توصية بالموافقة وإحالة لرئيس القسم
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Panel 3: Student Files, Transcripts & Research Progress */}
        {activeTab === 'students' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الطالب
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الساعات والمعدل
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تقدم المرحلة البحثية
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    كشف الدرجات والملف
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {programStudents.map((student) => (
                  <tr key={student.studentId} className="hover:bg-light-surface-container-low">
                    <td className="px-gutter-md py-gutter-md">
                      <span className="font-body text-body-md block">{student.studentName}</span>
                      <span className="font-mono text-body-sm text-light-primary tabular-nums">
                        {student.studentId} • {student.programName}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                      {student.completedCredits} / {student.requiredCredits} ساعة • GPA {student.gpa}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col gap-1 min-w-[200px]">
                        <div className="flex items-center justify-between text-body-sm">
                          <span className="font-body text-light-on-surface-variant">
                            {student.researchStage}
                          </span>
                          <span className="font-mono text-light-primary tabular-nums">
                            {student.researchProgress}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                          <div
                            className="h-full bg-light-primary"
                            style={{ width: `${student.researchProgress}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <button
                        type="button"
                        onClick={() =>
                          openStudentFilePage(
                            student.studentId,
                            ScreenId.ProgramCoordinatorPortal,
                            'overview',
                          )
                        }
                        className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
                      >
                        فتح ملف الطالب الكامل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Panel 4: Department Head Enrollment Decision Alerts */}
        {activeTab === 'alerts' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setScopeAllPrograms(true)}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md whitespace-nowrap shrink-0 ${
                    scopeAllPrograms
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant'
                  }`}
                >
                  جميع البرامج ({coordinatorAlerts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeAllPrograms(false)}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md whitespace-nowrap shrink-0 ${
                    !scopeAllPrograms
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant'
                  }`}
                >
                  {activeAssignment.programName} فقط
                </button>
              </div>
              {unreadAlertsCount > 0 && (
                <button
                  type="button"
                  onClick={acknowledgeAllCoordinatorAlerts}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
                >
                  تأكيد الاطلاع على جميع التنبيهات ({unreadAlertsCount})
                </button>
              )}
            </div>

            {visibleAlerts.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد إشعارات واردة من رئيس القسم العلمي لهذا البرنامج حالياً.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {visibleAlerts.map((alert) => (
                  <article
                    key={alert.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-start justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span
                          className={`font-label text-label-md ${
                            alert.decision === 'approved' ? 'text-success' : 'text-light-error'
                          }`}
                        >
                          {alert.decision === 'approved'
                            ? 'اعتماد قيد طالب في المواد الدراسية'
                            : 'رفض / إرجاع قيد طالب للمراجعة'}
                        </span>
                        <span className="text-light-outline-variant" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {alert.timestamp}
                        </span>
                      </div>
                      <h3 className="font-title text-title-md text-light-on-surface">
                        {alert.studentName} ({alert.studentId}) — {alert.programName}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        المقررات: {alert.coursesSummary}
                        {alert.note ? ` · ${alert.note}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-gutter-sm shrink-0">
                      {alert.acknowledged ? (
                        <span className="font-label text-label-md text-success whitespace-nowrap">
                          تم الاطلاع والمتابعة
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => acknowledgeCoordinatorAlert(alert.id)}
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                        >
                          تأكيد الاطلاع
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Panel 5: Quality */}
        {activeTab === 'quality' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                مواءمة مخرجات التعلم مع اللائحة 501
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تحققت مواءمة 13 مقرراً من أصل 14 مع مصفوفة المهارات البحثية والتطبيقية، ومتبقي مقرر
                اختياري قيد المراجعة الدورية.
              </p>
              <span className="font-mono text-title-md text-success tabular-nums">92% مطابقة</span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                مراجعة استبيانات الطلبة الفصلية
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                متوسط رضا طلبة البرنامج عن محتوى المقررات وتوفر المراجع الرقمية بلغ 4.4 / 5.0 لفصل
                ربيع 2026.
              </p>
              <span className="font-mono text-title-md text-light-primary tabular-nums">4.4 / 5.0</span>
            </article>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
