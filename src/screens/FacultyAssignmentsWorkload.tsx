import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import {
  ACTIVE_SCHOOL_NAME,
  ADMIN_ROLE_CATEGORY_LABELS,
  usePortal,
} from '../context/PortalContext';
import { PortalRole } from '../types/portal';

export function FacultyAssignmentsWorkload() {
  const {
    facultyMembers,
    addFacultyAssignment,
    vpDecisions,
    approveVpDecision,
    committeeProposals,
    showToast,
    sessionRole,
  } = usePortal();
  const [activeTab, setActiveTab] = useState<'workload' | 'defense' | 'committees'>('workload');
  const [typeFilter, setTypeFilter] = useState<'all' | 'permanent' | 'collaborator'>('all');
  const phdDefenseApproved = Boolean(vpDecisions['phd_defense_abdullah']);
  const canManageAssignments =
    sessionRole === PortalRole.Department ||
    sessionRole === PortalRole.School ||
    sessionRole === PortalRole.FacultyAffairs ||
    sessionRole === PortalRole.Leadership;

  const schoolFacultyMembers = facultyMembers.filter(
    (f) => f.school === ACTIVE_SCHOOL_NAME,
  );

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedFacultyId, setSelectedFacultyId] = useState(
    schoolFacultyMembers[0]?.id || 'FAC-1084',
  );
  const [assignType, setAssignType] = useState('لجنة مناقشة رسالة ماجستير');
  const [assignNote, setAssignNote] = useState('');

  const filteredWorkloads = schoolFacultyMembers.filter(
    (w) => typeFilter === 'all' || w.typeKey === typeFilter,
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = schoolFacultyMembers.find((w) => w.id === selectedFacultyId);
    if (!target) return;
    const label = assignNote.trim() ? `${assignType} (${assignNote.trim()})` : assignType;
    const added = addFacultyAssignment(selectedFacultyId, label);
    if (!added) return;
    showToast(`تم إصدار قرار تكليف (${assignType}) للأستاذ ${target.name}`);
    setAssignModalOpen(false);
    setAssignNote('');
  };

  return (
    <PortalLayout
      role={
        sessionRole === PortalRole.Professor ||
        sessionRole === PortalRole.Supervisor ||
        sessionRole === PortalRole.FacultyAffairs ||
        sessionRole === PortalRole.Admin
          ? sessionRole
          : PortalRole.Department
      }
      title="التكليفات واللجان والمناقشات والأعباء لأعضاء هيئة التدريس"
      subtitle="متابعة النصاب التدريسي، حصص الإشراف العلمي، قرارات لجان المناقشة والحكم، واللجان الأكاديمية والإدارية وفق اللائحة 501"
    >
      {/* Workload & Committee KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              النصاب التدريسي الموزع
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              schedule
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">144</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ساعة معتمدة لخريف 2026
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              أعباء الإشراف العلمي
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              supervisor_account
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">42</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            رسالة ماجستير ودكتوراه قيد الإشراف
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              لجان المناقشة والحكم
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {committeeProposals.length + (phdDefenseApproved ? 2 : 1)}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            لجان مناقشة مجدولة ومفعلة ({schoolFacultyMembers.length} عضو بالمدرسة)
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              اللجان العلمية والإدارية
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">6</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            لجان دائمة ومؤقتة فعالة
          </p>
        </article>
      </section>

      {/* Tabs + Primary Action */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div role="tablist" aria-label="تبويبات التكليفات والأعباء" className="flex items-center gap-gutter-lg overflow-x-auto">
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'workload'}
              onClick={() => setActiveTab('workload')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'workload'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الأعباء التدريسية والإشرافية والإدارية
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'defense'}
              onClick={() => setActiveTab('defense')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'defense'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              لجان المناقشة والحكم
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'committees'}
              onClick={() => setActiveTab('committees')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'committees'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              اللجان العلمية والإدارية
            </button>
          </div>

          {canManageAssignments && (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_task
              </span>
              <span className="font-label text-label-lg">إصدار تكليف جديد</span>
            </button>
          )}
        </div>

        {/* Panel 1: Workload Table */}
        {activeTab === 'workload' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <label htmlFor="faculty-type-filter" className="font-label text-label-md text-light-on-surface-variant">
                  تصنيف العضو:
                </label>
                <SearchableSelect
                  id="faculty-type-filter"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | 'permanent' | 'collaborator')
                  }
                  searchPlaceholder="ابحث في تصنيف الأعضاء..."
                  className="min-w-[230px]"
                >
                  <option value="all">جميع الأعضاء (القارّون والمتعاونون)</option>
                  <option value="permanent">أعضاء هيئة التدريس القارّون</option>
                  <option value="collaborator">المتعاونون والزائرون</option>
                </SearchableSelect>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                الحد الأعلى للإشراف وفق اللائحة 501: 8 رسائل للعضو القارّ
              </span>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      عضو هيئة التدريس
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الصفة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النصاب التدريسي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      عبء الإشراف (501)
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التكليفات الإدارية واللجان
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاعتماد
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredWorkloads.map((row) => {
                    const hasExtraHours = row.teachingLoad.startsWith('12');
                    const statusVariant = hasExtraHours ? 'warning' : 'success';
                    const statusLabel = hasExtraHours
                      ? 'ساعات إضافية (3)'
                      : row.typeKey === 'permanent'
                        ? 'مستوفٍ ومعتمد'
                        : 'عقد فصلي معتمد';
                    return (
                      <tr key={row.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-body text-body-md text-light-on-surface">{row.name}</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {row.department} • <span className="font-mono">{row.id}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={row.typeKey === 'permanent' ? 'success' : 'warning'}>
                            {row.type}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                          {row.teachingLoad}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                          {row.supervisionLoad}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {row.adminRoleCategory !== 'none' && (
                            <div className="font-label text-label-sm text-light-primary mb-0.5">
                              {ADMIN_ROLE_CATEGORY_LABELS[row.adminRoleCategory]}
                              {row.adminPositionTitle ? ` — ${row.adminPositionTitle}` : ''}
                            </div>
                          )}
                          <div>{row.adminAssignments}</div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={statusVariant}>{statusLabel}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Defense Committees */}
        {activeTab === 'defense' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    لجنة مناقشة رسالة ماجستير — فاطمة علي الزروق
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تطوير إطار حوكمة أمنية للمنصات التعليمية وفق المعايير القياسية
                  </p>
                </div>
                <Badge variant="success">قرار معتمد</Badge>
              </div>
              <ul className="text-body-sm text-light-on-surface flex flex-col gap-gutter-xs bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                <li>• رئيس اللجنة والمشرف: أ.د. خالد محمد المنصوري (جامعة طرابلس / الأكاديمية)</li>
                <li>• الممتحن الداخلي: د. طارق فرج العوامي (الأكاديمية الليبية)</li>
                <li>• الممتحن الخارجي: أ.د. سالم عبد الله الشريف (جامعة بنغازي)</li>
              </ul>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                موعد المناقشة: 2026/12/14 — الساعة 10:00 صباحاً (قاعة المناقشات الرئيسية)
              </span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div>
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      لجنة مناقشة أطروحة دكتوراه — عبد الله سالم البرعصي
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      التحول الرقمي والحوكمة المالية في المؤسسات العامة الليبية
                    </p>
                  </div>
                  <Badge variant={phdDefenseApproved ? 'success' : 'warning'}>
                    {phdDefenseApproved ? 'قرار معتمد' : 'بانتظار اعتماد العميد'}
                  </Badge>
                </div>
                <ul className="text-body-sm text-light-on-surface flex flex-col gap-gutter-xs bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant">
                  <li>• المشرف الرئيسي: أ.د. خالد محمد المنصوري</li>
                  <li>• الممتحن الداخلي: د. نجلاء مصطفى الترهوني</li>
                  <li>• الممتحن الخارجي: أ.د. مصطفى علي السنوسي (جامعة مصراتة)</li>
                </ul>
              </div>
              <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  الموعد المقترح: 2026/12/22
                </span>
                {!phdDefenseApproved && canManageAssignments && (
                  <button
                    type="button"
                    onClick={() =>
                      approveVpDecision(
                        'phd_defense_abdullah',
                        'د. علي الترهوني (DEPT-SE-01)',
                        'اعتماد تشكيل لجنة مناقشة أطروحة دكتوراه — عبد الله سالم البرعصي',
                      )
                    }
                    className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
                  >
                    اعتماد تشكيل اللجنة
                  </button>
                )}
              </div>
            </article>
          </div>
        )}

        {/* Panel 3: Standing Academic & Admin Committees */}
        {activeTab === 'committees' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  لجنة الدراسات العليا والبحث العلمي
                </h3>
                <Badge variant="success">دائمة</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                رئيس اللجنة: د. علي المبروك الترهوني • المقرر: أ.د. خالد المنصوري (5 أعضاء)
              </p>
              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                الجلسة القادمة: 2026/12/08
              </span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  لجنة الامتحانات والمراقبة والطعون
                </h3>
                <Badge variant="success">فصلية</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                رئيس اللجنة: د. طارق فرج العوامي • عضوية مكتب الدراسة والامتحانات (4 أعضاء)
              </p>
              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                مفعلة لفصل الخريف 2026
              </span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  لجنة تطوير المناهج وضمان الجودة
                </h3>
                <Badge variant="warning">مؤقتة</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                رئيس اللجنة: د. نجلاء مصطفى الترهوني • تحديث توصيفات المقررات وفق 501
              </p>
              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                نسبة الإنجاز: 92%
              </span>
            </article>
          </div>
        )}
      </section>

      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="إصدار قرار تكليف أكاديمي أو إداري"
        subtitle="تسجيل التكليف في ملف العبء الوظيفي وفق ضوابط اللائحة 501"
      >
        <form onSubmit={handleAssignSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="assign-faculty" className="font-label text-label-md">
              عضو هيئة التدريس
            </label>
            <SearchableSelect
              id="assign-faculty"
              value={selectedFacultyId}
              onChange={(e) => setSelectedFacultyId(e.target.value)}
              searchPlaceholder="ابحث باسم العضو أو رمزه الوظيفي..."
              className="w-full"
            >
              {schoolFacultyMembers.map((w) => (
                <option key={w.id} value={w.id} data-keywords={w.department}>
                  {w.name} ({w.id})
                </option>
              ))}
            </SearchableSelect>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="assign-type" className="font-label text-label-md">
              نوع التكليف / اللجنة
            </label>
            <SearchableSelect
              id="assign-type"
              value={assignType}
              onChange={(e) => setAssignType(e.target.value)}
              searchPlaceholder="ابحث في نوع اللجنة أو التكليف..."
              className="w-full"
            >
              <option value="لجنة مناقشة رسالة ماجستير">لجنة مناقشة رسالة ماجستير</option>
              <option value="لجنة مناقشة أطروحة دكتوراه">لجنة مناقشة أطروحة دكتوراه</option>
              <option value="عضوية لجنة المراجعة والطعون">عضوية لجنة المراجعة والطعون</option>
              <option value="مراجعة خطة برنامج علمي">مراجعة خطة برنامج علمي</option>
            </SearchableSelect>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="assign-note" className="font-label text-label-md">
              ملاحظات القرار والمدة
            </label>
            <textarea
              id="assign-note"
              rows={2}
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="رقم القرار أو تفاصيل اللجنة..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          {(() => {
            const selectedMember = schoolFacultyMembers.find((w) => w.id === selectedFacultyId);
            const activeCount = selectedMember
              ? selectedMember.adminAssignments
                  .split('•')
                  .map((p) => p.trim())
                  .filter(
                    (p) =>
                      p &&
                      p !== '— (متعاون تدريس وإشراف)' &&
                      p !== 'عضو هيئة تدريس مسجل حديثاً',
                  ).length
              : 0;
            return (
              <p
                className={`font-body text-body-sm tabular-nums ${
                  activeCount >= 4 ? 'text-light-error' : 'text-light-on-surface-variant'
                }`}
              >
                التكليفات الحالية للعضو: {activeCount} / 4 لجان (يُمنع التكرار وتجاوز الحد الأعلى)
              </p>
            );
          })()}
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              اعتماد وإصدار التكليف
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
