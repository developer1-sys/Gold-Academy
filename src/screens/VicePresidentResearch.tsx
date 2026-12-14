import { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';

export function VicePresidentResearch() {
  const { vpDecisions, approveVpDecision, supervisedStudents, committeeProposals, navigate } = usePortal();
  const [activeTab, setActiveTab] = useState<'proposals' | 'projects' | 'publications'>('proposals');
  const ahmedApproved = Boolean(vpDecisions['ahmed_defense']);
  const solarApproved = Boolean(vpDecisions['solar_grant']);
  const najlaApproved = Boolean(vpDecisions['najla_pub']);
  const ahmedSupervised = supervisedStudents.find((s) => s.id === 'LA-2025-1042');
  const pendingCommitteeDecisions = committeeProposals.filter(
    (c) => !vpDecisions[`vp_committee_${c.id}`],
  ).length;
  const pendingResearchDecisions =
    [!ahmedApproved, !solarApproved, !najlaApproved].filter(Boolean).length +
    pendingCommitteeDecisions;

  return (
    <PortalLayout
      role={PortalRole.Leadership}
      title="بوابة وكيل البحث والدراسات العليا"
      subtitle="اعتماد خطط الرسائل ولجان المناقشة العليا، تمويل المشاريع البحثية، ودعم النشر العلمي والمؤتمرات"
    >
      <RoleDirectorCue
        role={PortalRole.Leadership}
        activeEpisodeLabel="الحلقة 5: المصادقة العليا على لجان المناقشة والتمويل البحثي"
        actions={[
          {
            id: 'vp_res_proposals',
            label: 'لجان المناقشة والمقترحات',
            statusText:
              !ahmedApproved || pendingCommitteeDecisions > 0
                ? `${pendingCommitteeDecisions + (!ahmedApproved ? 1 : 0)} ملفاً بانتظار البت`
                : 'جميع اللجان معتمدة',
            urgent: !ahmedApproved || pendingCommitteeDecisions > 0,
            done: ahmedApproved && pendingCommitteeDecisions === 0,
            onClick: () => setActiveTab('proposals'),
          },
          {
            id: 'vp_res_projects',
            label: 'المشاريع البحثية والمنح',
            statusText: solarApproved ? 'تم اعتماد المنحة البحثية' : 'طلب تمويل 85,000 د.ل معلق',
            urgent: !solarApproved,
            done: solarApproved,
            onClick: () => setActiveTab('projects'),
          },
          {
            id: 'vp_res_pubs',
            label: 'دعم النشر والمؤتمرات',
            statusText: najlaApproved ? 'تمت الموافقة على الدعم' : 'طلب دعم Q1 بانتظار الاعتماد',
            urgent: !najlaApproved,
            done: najlaApproved,
            onClick: () => setActiveTab('publications'),
          },
          {
            id: 'vp_res_lifecycle',
            label: 'مخطط دورة الحياة (11 دوراً)',
            statusText: 'تتبع حلقة البحث من المشرف حتى التخرج',
            onClick: () => navigate(ScreenId.SystemLifecycleGovernance),
          },
        ]}
      />

      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">الرسائل المسجلة</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">142</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ماجستير ودكتوراه قيد الإنجاز
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">المشاريع البحثية</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              biotech
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">18</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">مشاريع ممولة ومشتركة</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">منشورات محكمة</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              article
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">64</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">في مجلات مفهرسة 2026</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">لجان قيد الاعتماد</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {pendingResearchDecisions}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">مقترحات ومناقشات مرفوعة</p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام البحث والدراسات العليا"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'proposals'}
            onClick={() => setActiveTab('proposals')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'proposals'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            المقترحات ولجان المناقشة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'projects'}
            onClick={() => setActiveTab('projects')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'projects'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            المشاريع البحثية والمنح
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'publications'}
            onClick={() => setActiveTab('publications')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'publications'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            دعم النشر والمؤتمرات
          </button>
        </div>

        {/* Panel 1 */}
        {activeTab === 'proposals' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الباحث
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الطلب والموضوع ومسار التصعيد
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المدرسة العلمية
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الاعتماد النهائي
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {committeeProposals.map((proposal) => {
                  const schoolRatified = Boolean(vpDecisions[`school_committee_${proposal.id}`]);
                  const vpRatified = Boolean(vpDecisions[`vp_committee_${proposal.id}`]);
                  return (
                    <tr key={proposal.id} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">
                        <div className="flex flex-col">
                          <span>{proposal.studentName}</span>
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            {proposal.studentId} · {proposal.id}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col gap-1">
                          <span className="font-body text-body-sm text-light-on-surface">
                            {proposal.requestType} — {proposal.committeeDetails}
                          </span>
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <Badge variant={proposal.approved ? 'success' : 'secondary'}>
                              {proposal.approved ? 'معتمد من القسم' : 'بانتظار القسم'}
                            </Badge>
                            <Badge variant={schoolRatified ? 'success' : 'warning'}>
                              {schoolRatified ? 'مصدّق من مجلس المدرسة' : 'بانتظار مجلس المدرسة'}
                            </Badge>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        العلوم التطبيقية والهندسية
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {vpRatified ? (
                          <Badge variant="success">معتمد نهائياً من البحث العلمي</Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              approveVpDecision(
                                `vp_committee_${proposal.id}`,
                                'أ.د. وكيل البحث والدراسات العليا (VP-RES-01)',
                                `الاعتماد النهائي للجنة المناقشة (${proposal.id}): ${proposal.studentName}`,
                              )
                            }
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
                          >
                            {schoolRatified ? 'الاعتماد النهائي للجنة' : 'مصادقة قيادية للجنة'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    أحمد محمد السنوسي (LA-2025-1042)
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    اعتماد عنوان رسالة الماجستير وتشكيل لجنة المناقشة
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    العلوم التطبيقية والهندسية
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {ahmedApproved ? (
                      <Badge variant="success">معتمد نهائياً</Badge>
                    ) : (
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {ahmedSupervised?.recommendedForDefense
                            ? 'توصية المشرف مكتملة'
                            : 'إشعار مبكر — جاهز للمراجعة'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            approveVpDecision(
                              'ahmed_defense',
                              'أ.د. وكيل البحث والدراسات العليا (VP-RES-01)',
                              'اعتماد خطة البحث ولجنة المناقشة للباحث أحمد محمد السنوسي (LA-2025-1042)',
                            )
                          }
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
                        >
                          اعتماد القرار
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    خديجة علي المصراتي (LA-2023-0740)
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    قرار مناقشة أطروحة دكتوراه — حوكمة المصارف الإسلامية
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    العلوم الإدارية والمالية
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant="success">معتمد ومنشور</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Panel 2 */}
        {activeTab === 'projects' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <div>
                <div className="flex items-center justify-between gap-gutter-sm mb-2">
                  <h3 className="font-headline text-title-lg">
                    تحلية المياه بالطاقة الشمسية للمناطق الجنوبية
                  </h3>
                  <Badge variant={solarApproved ? 'success' : 'warning'}>
                    {solarApproved ? 'منحة معتمدة' : 'بانتظار الصرف'}
                  </Badge>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  الفريق البحثي: مدرسة العلوم التطبيقية والهندسية • الميزانية المقترحة: 85,000 د.ل
                </p>
              </div>
              {!solarApproved && (
                <button
                  type="button"
                  onClick={() =>
                    approveVpDecision(
                      'solar_grant',
                      'أ.د. وكيل البحث والدراسات العليا (VP-RES-01)',
                      'اعتماد تمويل المشروع البحثي: تحلية المياه بالطاقة الشمسية (85,000 د.ل)',
                    )
                  }
                  className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  اعتماد التمويل البحثي
                </button>
              )}
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-lg">تطوير نماذج المعالجة الآلية للنصوص العربية</h3>
                <Badge variant="success">قيد التنفيذ</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                المرحلة الثانية مكتملة بنسبة 70% مع نشر ورقتين علميتين باسم الأكاديمية.
              </p>
            </article>
          </div>
        )}

        {/* Panel 3 */}
        {activeTab === 'publications' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الباحث / العضو
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المجلة / المؤتمر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    قيمة الدعم
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الحالة
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    د. نجلاء مصطفى الترهوني
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-body-sm">
                    IEEE Access (Q1)
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    4,200 د.ل
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {najlaApproved ? (
                      <Badge variant="success">تم اعتماد الدعم</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          approveVpDecision(
                            'najla_pub',
                            'أ.د. وكيل البحث والدراسات العليا (VP-RES-01)',
                            'اعتماد دعم رسوم النشر العلمي في مجلة IEEE Access للدكتورة نجلاء الترهوني',
                          )
                        }
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                      >
                        اعتماد الدعم
                      </button>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
