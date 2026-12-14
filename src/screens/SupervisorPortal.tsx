import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';

export function SupervisorPortal() {
  const { supervisedStudents, recommendStudentForDefense, navigate, setSupervisionTrack } =
    usePortal();
  const readyForDefenseCount = supervisedStudents.filter(
    (s) => !s.recommendedForDefense && s.progress >= 90,
  ).length;

  return (
    <PortalLayout
      role={PortalRole.Supervisor}
      title="بوابة المشرف العلمي"
      subtitle="إدارة الطلبة الباحثين، اعتماد خطط البحث، فحص الاقتباس، والتوصية بلجان المناقشة"
    >
      <RoleDirectorCue
        role={PortalRole.Supervisor}
        activeEpisodeLabel="الحلقة 5: متابعة الرسائل، فحص الاستلال، وإجازة لجان المناقشة"
        actions={[
          {
            id: 'sup_defense',
            label: 'رسائل جاهزة للمناقشة',
            statusText:
              readyForDefenseCount > 0
                ? `${readyForDefenseCount} رسالة بانتظار الإجازة`
                : 'تمت التوصية للجاهزين',
            urgent: readyForDefenseCount > 0,
            done: readyForDefenseCount === 0,
            onClick: () => {
              setSupervisionTrack('msc');
              navigate(ScreenId.ThesisSupervisionStages);
            },
          },
          {
            id: 'sup_stages',
            label: 'مراحل الرسالة والاستلال',
            statusText: `${supervisedStudents.length} باحثين تحت الإشراف`,
            onClick: () => navigate(ScreenId.ThesisSupervisionStages),
          },
          {
            id: 'sup_prof',
            label: 'بوابة الأستاذ والدرجات',
            statusText: 'اعتماد التسجيل وكشوف المقررات',
            onClick: () => navigate(ScreenId.ProfessorDashboard),
          },
          {
            id: 'sup_workload',
            label: 'نصاب الإشراف (المادة 29)',
            statusText: 'العبء التدريسي والإشرافي',
            onClick: () => navigate(ScreenId.FacultyAssignmentsWorkload),
          },
        ]}
      />

      {/* Supervisor KPIs */}
      <section
        aria-label="مؤشرات الإشراف العلمي"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              نصاب الإشراف (المادة 29)
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">6</span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              / 8 باحثين
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            4 ماجستير • 2 دكتوراه
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              مسودات فصول للمراجعة
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              rate_review
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">3</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مسودات مرفوعة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            تشمل تقارير فحص الاقتباس
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات إشراف جديدة
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              person_add
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">2</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مقترحات بحث
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            محالة من القسم العلمي
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              رسائل جاهزة للمناقشة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              verified
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {supervisedStudents.filter((s) => !s.recommendedForDefense && s.progress >= 90).length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              بانتظار الإجازة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            التوصية بتشكيل لجنة المناقشة
          </p>
        </article>
      </section>

      {/* Supervised Students Portfolio Table */}
      <section aria-label="الطلبة الباحثون تحت الإشراف" className="flex flex-col gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-lg text-light-on-surface">
            قائمة الباحثين تحت الإشراف العلمي
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            متابعة نسبة الإنجاز، فحص الاقتباس العلمي، وإصدار التوصية للمناقشة
          </p>
        </div>

        <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الباحث والدرجة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  عنوان الرسالة / الأطروحة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الإنجاز
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  نسبة الاقتباس
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الحالة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الإجراء
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {supervisedStudents.map((student) => (
                <tr
                  key={student.id}
                  className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <td className="px-gutter-md py-gutter-md">
                    <div className="flex flex-col">
                      <span className="font-body text-body-md text-light-on-surface">
                        {student.name}
                      </span>
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        {student.id} • {student.degree}
                      </span>
                    </div>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface">
                    {student.thesisTitle}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    {student.progress}%
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-success tabular-nums">
                    {student.plagiarismRate}%
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={student.recommendedForDefense ? 'success' : student.statusVariant}>
                      {student.status}
                    </Badge>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {student.progress >= 90 ? (
                      student.recommendedForDefense ? (
                        <span className="font-body text-body-sm text-success">
                          تمت الإجازة وإحالة اللجنة للقسم
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => recommendStudentForDefense(student.id)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">إجازة للمناقشة</span>
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSupervisionTrack(student.track);
                          navigate(ScreenId.ThesisSupervisionStages);
                        }}
                        className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
                      >
                        <span className="font-label text-label-md">
                          {student.degree === 'دكتوراه' ? 'متابعة الأطروحة' : 'مراجعة واعتماد'}
                        </span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </PortalLayout>
  );
}
