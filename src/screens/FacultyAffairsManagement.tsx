import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import {
  ACTIVE_SCHOOL_NAME,
  ADMIN_ROLE_CATEGORY_LABELS,
  AdminRoleCategory,
  FacultyMemberState,
  usePortal,
} from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import {
  FacultySearchScope,
  matchesFacultySearch,
} from '../utils/facultySearch';

const SCHOOL_DEPARTMENTS = [
  'هندسة البرمجيات',
  'علوم الحاسوب',
  'الأمن السيبراني والشبكات',
];

export function FacultyAffairsManagement() {
  const {
    facultyMembers,
    addFacultyMember,
    recordAuditAction,
    showToast,
    sessionRole,
    vpDecisions,
    approveVpDecision,
    supervisedStudents,
    openStudentFilePage,
    navigate,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<'directory' | 'contracts' | 'escalations'>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<FacultySearchScope>('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [specializationFilter, setSpecializationFilter] = useState('all');
  const [rankFilter, setRankFilter] = useState('all');
  const [adminRoleFilter, setAdminRoleFilter] = useState<'all' | 'assigned_only' | AdminRoleCategory>('all');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'قارّ' | 'متعاون'>('متعاون');
  const [newRank, setNewRank] = useState<'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد'>('أستاذ مساعد');
  const [newDepartment, setNewDepartment] = useState(SCHOOL_DEPARTMENTS[0]);
  const [newSpecialization, setNewSpecialization] = useState('هندسة المتطلبات والأنظمة الموزعة');
  const [selectedProfile, setSelectedProfile] = useState<FacultyMemberState | null>(null);

  const [approvedInternalLeaves, setApprovedInternalLeaves] = useState<Record<string, boolean>>({});

  const effectiveRole =
    sessionRole === PortalRole.School
      ? PortalRole.School
      : sessionRole === PortalRole.FacultyAffairs
        ? PortalRole.FacultyAffairs
        : sessionRole === PortalRole.Admin
          ? PortalRole.Admin
          : PortalRole.Department;
  const isSchoolRole = effectiveRole === PortalRole.School;

  // Strictly scoped to this School only (العلوم التطبيقية والهندسية)
  const schoolFacultyMembers = useMemo(
    () => facultyMembers.filter((row) => row.school === ACTIVE_SCHOOL_NAME),
    [facultyMembers],
  );

  const departmentOptions = useMemo(
    () =>
      Array.from(new Set(schoolFacultyMembers.map((m) => m.department).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'ar'),
      ),
    [schoolFacultyMembers],
  );

  const specializationOptions = useMemo(() => {
    const scoped =
      departmentFilter === 'all'
        ? schoolFacultyMembers
        : schoolFacultyMembers.filter((m) => m.department === departmentFilter);
    return Array.from(new Set(scoped.map((m) => m.specialization).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'ar'),
    );
  }, [schoolFacultyMembers, departmentFilter]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    searchScope !== 'all' ||
    departmentFilter !== 'all' ||
    specializationFilter !== 'all' ||
    rankFilter !== 'all' ||
    adminRoleFilter !== 'all';

  const resetAllFilters = () => {
    setSearchQuery('');
    setSearchScope('all');
    setDepartmentFilter('all');
    setSpecializationFilter('all');
    setRankFilter('all');
    setAdminRoleFilter('all');
  };

  const filteredFaculty = useMemo(() => {
    return schoolFacultyMembers.filter((row) => {
      const matchesSearch = matchesFacultySearch(row, searchQuery, searchScope);
      const matchesDepartment =
        departmentFilter === 'all' || row.department === departmentFilter;
      const matchesSpecialization =
        specializationFilter === 'all' || row.specialization === specializationFilter;
      const matchesRank = rankFilter === 'all' || row.rank === rankFilter;
      const matchesAdminRole =
        adminRoleFilter === 'all'
          ? true
          : adminRoleFilter === 'assigned_only'
            ? row.adminRoleCategory !== 'none'
            : row.adminRoleCategory === adminRoleFilter;
      return (
        matchesSearch &&
        matchesDepartment &&
        matchesSpecialization &&
        matchesRank &&
        matchesAdminRole
      );
    });
  }, [
    schoolFacultyMembers,
    searchQuery,
    searchScope,
    departmentFilter,
    specializationFilter,
    rankFilter,
    adminRoleFilter,
  ]);

  const schoolRecPromo = Boolean(vpDecisions['school_rec_promo_FAC_1129']);
  const schoolRecSabbatical = Boolean(vpDecisions['school_rec_sabbatical_fitouri']);
  const schoolRecSecondment = Boolean(vpDecisions['school_rec_secondment_sharif']);
  const schoolRecRetirement = Boolean(vpDecisions['school_rec_retirement_houni']);

  const acadPromoDecree = Boolean(vpDecisions['promo_FAC_1129']);
  const acadSecondmentDecree = Boolean(vpDecisions['acad_secondment_sharif']);

  const pendingSchoolRecommendations = [
    !schoolRecPromo,
    !schoolRecSecondment,
    !schoolRecSabbatical,
    !schoolRecRetirement,
  ].filter(Boolean).length;

  const handleAddSchoolFaculty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addFacultyMember({
      name: newName.trim(),
      type: newType,
      typeKey: newType === 'قارّ' ? 'permanent' : 'collaborator',
      rank: newRank,
      school: ACTIVE_SCHOOL_NAME,
      department: newDepartment,
      specialization: newSpecialization.trim() || newDepartment,
      status: newType === 'متعاون' ? 'عقد فصلي بالمدرسة' : 'مقترح تنسيب بالمدرسة',
    });
    setAddModalOpen(false);
    setNewName('');
  };

  if (selectedProfile) {
    const isPrimarySupervisor = selectedProfile.id === 'FAC-1084';
    const relatedResearchers = isPrimarySupervisor
      ? supervisedStudents
      : supervisedStudents.filter((s) =>
          selectedProfile.department.includes('هندسة البرمجيات') ? s.track === 'msc' : s.track === 'phd',
        );

    return (
      <PortalLayout
        role={effectiveRole}
        title={`الملف الأكاديمي بالمدرسة: ${selectedProfile.name}`}
        subtitle={`${selectedProfile.id} · ${selectedProfile.department} (${selectedProfile.specialization}) — مدرسة ${selectedProfile.school}`}
      >
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => setSelectedProfile(null)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة إلى سجل أعضاء هيئة التدريس بالمدرسة</span>
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge variant={selectedProfile.typeKey === 'permanent' ? 'success' : 'warning'}>
              {selectedProfile.type}
            </Badge>
            <button
              type="button"
              onClick={() => {
                setSelectedProfile(null);
                setActiveTab('escalations');
              }}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary font-label text-label-md whitespace-nowrap shrink-0"
            >
              توصيات المدرسة للأكاديمية
            </button>
          </div>
        </div>

        <section
          aria-label="ملخص الملف الوظيفي"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              الرقم الأكاديمي والوظيفي والدرجة
            </span>
            <span className="font-mono text-headline-sm text-light-primary tabular-nums">
              {selectedProfile.academicId}
            </span>
            <span className="font-body text-body-sm text-light-on-surface tabular-nums">
              {selectedProfile.id} · {selectedProfile.rank} · {selectedProfile.type}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              القسم العلمي والتخصص الدقيق
            </span>
            <span className="font-title text-title-md text-light-on-surface">
              {selectedProfile.department}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {selectedProfile.specialization} · مدرسة {selectedProfile.school}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              العبء التدريسي والإشرافي
            </span>
            <span className="font-mono text-title-md text-light-on-surface tabular-nums">
              {selectedProfile.teachingLoad}
            </span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              الإشراف: {selectedProfile.supervisionLoad}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              الحالة التنظيمية
            </span>
            <span className="font-title text-title-md text-light-on-surface">
              {selectedProfile.status}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              ضمن نطاق عمادة المدرسة
            </span>
          </article>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              التكليفات الأكاديمية والإجازات
            </h2>
            {selectedProfile.adminRoleCategory !== 'none' && (
              <div className="p-gutter-md rounded border border-light-primary/35 bg-light-surface-container-low flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-primary">
                  التكليف الإداري القيادي: {ADMIN_ROLE_CATEGORY_LABELS[selectedProfile.adminRoleCategory]}
                </span>
                {selectedProfile.adminPositionTitle && (
                  <span className="font-body text-body-md text-light-on-surface">
                    {selectedProfile.adminPositionTitle}
                  </span>
                )}
              </div>
            )}
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                المهام واللجان المكلف بها
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                {selectedProfile.adminAssignments}
              </span>
            </div>
            {selectedProfile.id === 'FAC-1084' && (
              <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                <div>
                  <span className="font-label text-label-md text-light-on-surface block">
                    المهمة العلمية القصيرة (7 أيام)
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    مؤتمر هندسة البرمجيات
                  </span>
                </div>
                <Badge variant={approvedInternalLeaves['mansouri_conf'] ? 'success' : 'warning'}>
                  {approvedInternalLeaves['mansouri_conf'] ? 'معتمدة بالمدرسة' : 'قيد المراجعة'}
                </Badge>
              </div>
            )}
            {selectedProfile.id === 'FAC-1129' && (
              <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                <div>
                  <span className="font-label text-label-md text-light-on-surface block">
                    ملف الترقية إلى درجة أستاذ
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    توصية المدرسة ومجلس الشؤون العلمية
                  </span>
                </div>
                <Badge variant={acadPromoDecree ? 'success' : schoolRecPromo ? 'warning' : 'secondary'}>
                  {acadPromoDecree ? 'مرقّى بقرار الأكاديمية' : schoolRecPromo ? 'مرفوع للأكاديمية' : 'بانتظار الرفع'}
                </Badge>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  باحثو الدراسات العليا المرتبطون بالإشراف واللجان
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  متابعة تقدم الرسائل والوصول المباشر إلى الملف الشامل للطالب
                </p>
              </div>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {relatedResearchers.length} باحثين
              </span>
            </div>

            {relatedResearchers.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-gutter-md">
                لا توجد رسائل مسجلة مباشرة باسم هذا العضو في الدورة الحالية.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
                {relatedResearchers.map((st) => (
                  <div
                    key={st.id}
                    className="px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col">
                      <span className="font-body text-body-md text-light-on-surface">
                        {st.name} ·{' '}
                        <span className="font-mono text-body-sm text-light-primary tabular-nums">{st.id}</span>
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {st.degree} · {st.thesisTitle} ({st.progress}% إنجاز)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openStudentFilePage(st.id, ScreenId.FacultyAffairsManagement, 'progress')
                      }
                      className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        person_search
                      </span>
                      <span>فتح ملف الطالب</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      role={effectiveRole}
      title={`شؤون أعضاء هيئة التدريس — مدرسة ${ACTIVE_SCHOOL_NAME}`}
      subtitle="نطاق المدرسة العلمية فقط: توزيع الكادر داخل الأقسام التابعة، التعاقدات الفصلية للمتعاونين، الإجازات القصيرة، ورفع توصيات الترقيات والإعارات لمكتب الأكاديمية"
    >
      <RoleDirectorCue
        role={effectiveRole}
        activeEpisodeLabel={`نطاق المدرسة فقط: ${ACTIVE_SCHOOL_NAME} (توزيع داخلي + رفع التوصيات للأكاديمية)`}
        actions={[
          {
            id: 'sch_fac_dir',
            label: 'كادر المدرسة وأقسامها',
            statusText: `${schoolFacultyMembers.length} أعضاء داخل المدرسة فقط`,
            onClick: () => setActiveTab('directory'),
          },
          {
            id: 'sch_fac_contracts',
            label: 'تعاقدات المتعاونين والإجازات القصيرة',
            statusText: `${schoolFacultyMembers.filter((f) => f.typeKey === 'collaborator').length} متعاونين بالمدرسة`,
            onClick: () => setActiveTab('contracts'),
          },
          {
            id: 'sch_fac_escalations',
            label: 'رفع التوصيات لمكتب الأكاديمية',
            statusText:
              pendingSchoolRecommendations > 0
                ? `${pendingSchoolRecommendations} توصيات بانتظار الرفع للأكاديمية`
                : 'تم رفع كافة التوصيات للأكاديمية',
            urgent: pendingSchoolRecommendations > 0,
            done: pendingSchoolRecommendations === 0,
            onClick: () => setActiveTab('escalations'),
          },
          {
            id: 'sch_fac_home',
            label:
              effectiveRole === PortalRole.School
                ? 'العودة للوحة المدرسة'
                : 'التكليفات والأعباء بالقسم',
            statusText:
              effectiveRole === PortalRole.School
                ? 'الأقسام العلمية واعتمادات المجلس'
                : 'نصاب الساعات ولجان المناقشة',
            onClick: () =>
              navigate(
                effectiveRole === PortalRole.School
                  ? ScreenId.SchoolDashboard
                  : ScreenId.FacultyAssignmentsWorkload,
              ),
          },
        ]}
      />

      {/* School-Only Interactive KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <button
          type="button"
          aria-pressed={activeTab === 'directory'}
          onClick={() => setActiveTab('directory')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'directory'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              القارّون بهذه المدرسة فقط
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              badge
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {schoolFacultyMembers.filter((f) => f.typeKey === 'permanent').length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            في أقسام {SCHOOL_DEPARTMENTS.length} داخل المدرسة
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'contracts'}
          onClick={() => setActiveTab('contracts')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'contracts'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المتعاونون الفصليون بالمدرسة
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              handshake
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {schoolFacultyMembers.filter((f) => f.typeKey === 'collaborator').length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            مكلفون بتدريس وإشراف المدرسة
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'escalations'}
          onClick={() => setActiveTab('escalations')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'escalations'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              توصيات محالة للأكاديمية
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              upcoming
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {4 - pendingSchoolRecommendations} / 4
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ترقيات وتفرغ وإعارة وتقاعد بانتظار البت المركزي
          </p>
        </button>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              نطاق الصلاحية
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              domain
            </span>
          </header>
          <span className="font-headline text-title-lg text-light-on-surface">
            المدرسة فقط
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            القرارات السيادية النهائية تصدر من الأكاديمية
          </p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام شؤون هيئة التدريس بالمدرسة"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'directory'}
            onClick={() => setActiveTab('directory')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'directory'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            سجل الكادر بالمدرسة فقط
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'contracts'}
            onClick={() => setActiveTab('contracts')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'contracts'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            التعاقدات الفصلية والإجازات القصيرة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'escalations'}
            onClick={() => setActiveTab('escalations')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              activeTab === 'escalations'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            توصيات مرفوعة للأكاديمية (ترقية · تفرغ · إعارة · تقاعد)
          </button>
        </div>

        {/* Panel 1: School-Only Directory */}
        {activeTab === 'directory' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex flex-wrap items-center gap-gutter-sm flex-1 min-w-[280px]">
                  <div className="relative flex-1 min-w-[230px]">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-on-surface-variant pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث داخل المدرسة بالاسم، الرقم الأكاديمي، القسم، أو التخصص..."
                      aria-label="بحث في أعضاء هيئة التدريس بالمدرسة"
                      className="w-full min-h-[42px] rounded border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-9 py-gutter-xs font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح نص البحث"
                        className="absolute left-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant hover:text-light-on-surface"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    )}
                  </div>
                  <SearchableSelect
                    aria-label="نطاق البحث"
                    value={searchScope}
                    onChange={(e) => setSearchScope(e.target.value as FacultySearchScope)}
                    searchPlaceholder="اختر حقل البحث..."
                    className="min-w-[215px]"
                  >
                    <option value="all">الكل (الاسم / الرقم الأكاديمي / التخصص / التكليف)</option>
                    <option value="name">بالاسم والرقم الأكاديمي / الوظيفي</option>
                    <option value="department">بالقسم العلمي</option>
                    <option value="specialization">بالتخصص الدقيق</option>
                    <option value="adminRole">بالتكليف الإداري والمنصب</option>
                  </SearchableSelect>
                </div>
                {isSchoolRole && (
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      person_add
                    </span>
                    <span className="font-label text-label-lg">إضافة متعاون / منسب بالمدرسة</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  aria-label="تصفية حسب القسم العلمي"
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setSpecializationFilter('all');
                  }}
                  searchPlaceholder="ابحث باسم القسم العلمي..."
                  className="min-w-[180px]"
                >
                  <option value="all">جميع الأقسام ({departmentOptions.length})</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </SearchableSelect>
                <SearchableSelect
                  aria-label="تصفية حسب التخصص الدقيق"
                  value={specializationFilter}
                  onChange={(e) => setSpecializationFilter(e.target.value)}
                  searchPlaceholder="ابحث بالتخصص الدقيق..."
                  className="min-w-[205px]"
                >
                  <option value="all">جميع التخصصات ({specializationOptions.length})</option>
                  {specializationOptions.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </SearchableSelect>
                <SearchableSelect
                  aria-label="تصفية حسب الدرجة العلمية"
                  value={rankFilter}
                  onChange={(e) => setRankFilter(e.target.value)}
                  searchPlaceholder="ابحث في الدرجة العلمية..."
                  className="min-w-[175px]"
                >
                  <option value="all">جميع الدرجات بالمدرسة</option>
                  <option value="أستاذ">أستاذ</option>
                  <option value="أستاذ مشارك">أستاذ مشارك</option>
                  <option value="أستاذ مساعد">أستاذ مساعد</option>
                </SearchableSelect>
                <SearchableSelect
                  aria-label="تصفية حسب التكليف الإداري القيادي"
                  value={adminRoleFilter}
                  onChange={(e) =>
                    setAdminRoleFilter(
                      e.target.value as 'all' | 'assigned_only' | AdminRoleCategory,
                    )
                  }
                  searchPlaceholder="ابحث في المناصب القيادية..."
                  className="min-w-[190px]"
                >
                  <option value="all">جميع التكليفات الإدارية</option>
                  <option value="assigned_only">المكلفون بمهام قيادية فقط</option>
                  <option value="vice_dean_academic">{ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic}</option>
                  <option value="dept_head">{ADMIN_ROLE_CATEGORY_LABELS.dept_head}</option>
                  <option value="admin_director">{ADMIN_ROLE_CATEGORY_LABELS.admin_director}</option>
                  <option value="office_director">{ADMIN_ROLE_CATEGORY_LABELS.office_director}</option>
                  <option value="center_director">{ADMIN_ROLE_CATEGORY_LABELS.center_director}</option>
                  <option value="none">{ADMIN_ROLE_CATEGORY_LABELS.none}</option>
                </SearchableSelect>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                <span aria-live="polite" className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  عرض <strong className="text-light-on-surface font-label">{filteredFaculty.length}</strong> من أصل{' '}
                  <strong className="text-light-on-surface font-label">{schoolFacultyMembers.length}</strong> عضو بالمدرسة
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    مسح البحث والتصفية
                  </button>
                )}
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم الأكاديمي والوظيفي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الاسم والصفة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدرجة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      القسم والتخصص الدقيق
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      العبء والوضع
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراء
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredFaculty.map((row) => (
                    <tr key={row.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                        <div className="text-light-primary">{row.academicId}</div>
                        <div className="text-light-on-surface-variant">{row.id}</div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-gutter-sm">
                            <span className="font-body text-body-md text-light-on-surface">{row.name}</span>
                            <Badge variant={row.typeKey === 'permanent' ? 'success' : 'warning'}>
                              {row.type}
                            </Badge>
                          </div>
                          {row.adminRoleCategory !== 'none' && (
                            <span className="font-label text-label-sm text-light-primary">
                              {ADMIN_ROLE_CATEGORY_LABELS[row.adminRoleCategory]}
                              {row.adminPositionTitle ? ` · ${row.adminPositionTitle}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">{row.rank}</td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-sm text-light-on-surface">
                            {row.department}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {row.specialization}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {row.teachingLoad} · {row.status}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <button
                          type="button"
                          onClick={() => setSelectedProfile(row)}
                          className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                        >
                          عرض سجل المدرسة
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredFaculty.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                        لا توجد سجلات مطابقة لمعايير البحث والتصفية الحالية داخل المدرسة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: School Collaborator Contracts & Short Internal Leaves */}
        {activeTab === 'contracts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                الإجازات العلمية القصيرة ومؤتمرات المدرسة (داخل صلاحية المدرسة)
              </h3>
              <div className="divide-y divide-light-outline-variant">
                <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">أ.د. خالد محمد المنصوري</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      مهمة علمية قصيرة (7 أيام) — مؤتمر هندسة البرمجيات مع تكليف بديل من القسم
                    </p>
                  </div>
                  {approvedInternalLeaves['mansouri_conf'] ? (
                    <Badge variant="success">معتمد من المدرسة</Badge>
                  ) : isSchoolRole ? (
                    <button
                      type="button"
                      onClick={() => {
                        setApprovedInternalLeaves((p) => ({ ...p, mansouri_conf: true }));
                        recordAuditAction(
                          'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                          'اعتماد',
                          'اعتماد مهمة علمية قصيرة للأستاذ الدكتور خالد المنصوري داخل نطاق المدرسة',
                        );
                        showToast('تم اعتماد الإجازة القصيرة داخل المدرسة دون حاجة لقرار مركزي.');
                      }}
                      className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
                    >
                      اعتماد بالمدرسة
                    </button>
                  ) : (
                    <Badge variant="warning">بانتظار عميد المدرسة</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                العقود الفصلية للمتعاونين بالمدرسة
              </h3>
              <div className="divide-y divide-light-outline-variant">
                {schoolFacultyMembers
                  .filter((f) => f.typeKey === 'collaborator')
                  .map((col) => (
                    <div
                      key={col.id}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <p className="font-body text-title-md">{col.name}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {col.department} · {col.teachingLoad}
                        </p>
                      </div>
                      <Badge variant="success">{col.status}</Badge>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* Panel 3: Escalations Upward to Academy Faculty Affairs Office */}
        {activeTab === 'escalations' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    عضو هيئة التدريس بالمدرسة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    نوع التوصية المرفوعة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    قرار مجلس المدرسة / القسم
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    البت المركزي بالأكاديمية
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    د. طارق فرج العوامي (FAC-1129)
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    توصية ترقية إلى درجة «أستاذ» (5 بحوث محكمة)
                  </td>
                    <td className="px-gutter-md py-gutter-md">
                    {schoolRecPromo ? (
                      <Badge variant="success">مرفوعة لمكتب الأكاديمية</Badge>
                    ) : isSchoolRole ? (
                      <button
                        type="button"
                        onClick={() =>
                          approveVpDecision(
                            'school_rec_promo_FAC_1129',
                            'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                            'رفع توصية ترقية د. طارق فرج العوامي من المدرسة إلى شؤون هيئة التدريس بالأكاديمية',
                          )
                        }
                        className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                      >
                        تأييد ورفع للأكاديمية
                      </button>
                    ) : (
                      <Badge variant="warning">اختصاص عميد المدرسة</Badge>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={acadPromoDecree ? 'success' : 'warning'}>
                      {acadPromoDecree ? 'صدر قرار الأكاديمية بالترقية' : 'بانتظار وكيل الشؤون العلمية'}
                    </Badge>
                  </td>
                </tr>

                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    أ.د. الصديق عمر الشريف
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    توصية تمديد إعارة خارجية (هيئة أبحاث العلوم الطبيعية)
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {schoolRecSecondment ? (
                      <Badge variant="success">مرفوعة لمكتب الأكاديمية</Badge>
                    ) : isSchoolRole ? (
                      <button
                        type="button"
                        onClick={() =>
                          approveVpDecision(
                            'school_rec_secondment_sharif',
                            'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                            'رفع توصية تمديد إعارة أ.د. الصديق الشريف من المدرسة إلى الأكاديمية',
                          )
                        }
                        className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                      >
                        تأييد ورفع للأكاديمية
                      </button>
                    ) : (
                      <Badge variant="warning">اختصاص عميد المدرسة</Badge>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={acadSecondmentDecree ? 'success' : 'warning'}>
                      {acadSecondmentDecree ? 'صدر قرار الإعارة بالأكاديمية' : 'بانتظار مكتب الأكاديمية'}
                    </Badge>
                  </td>
                </tr>

                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    توفير البديل التدريسي لحالات التفرغ بالمدرسة
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    موافقة القسم والمدرسة على استقرار الجدول عند التفرغ العلمي
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {schoolRecSabbatical ? (
                      <Badge variant="success">مؤكدة ومرفوعة</Badge>
                    ) : isSchoolRole ? (
                      <button
                        type="button"
                        onClick={() =>
                          approveVpDecision(
                            'school_rec_sabbatical_fitouri',
                            'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                            'تأكيد خطة التغطية التدريسية بالمدرسة ورفع توصية التفرغ لمكتب الأكاديمية',
                          )
                        }
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md whitespace-nowrap hover:bg-light-surface-container-low"
                      >
                        توثيق التغطية والرفع
                      </button>
                    ) : (
                      <Badge variant="warning">اختصاص عميد المدرسة</Badge>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={vpDecisions['acad_sabbatical_fitouri'] ? 'success' : 'secondary'}>
                      {vpDecisions['acad_sabbatical_fitouri'] ? 'معتمد بالأكاديمية' : 'مسار مركزي'}
                    </Badge>
                  </td>
                </tr>

                <tr>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">
                    براءة الذمة العلمية بالمدرسة (ملفات التقاعد)
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                    توثيق تسليم الرسائل والمقررات قبل إحالة التقاعد للأكاديمية
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {schoolRecRetirement ? (
                      <Badge variant="success">براءة ذمة المدرسة مرفوعة</Badge>
                    ) : isSchoolRole ? (
                      <button
                        type="button"
                        onClick={() =>
                          approveVpDecision(
                            'school_rec_retirement_houni',
                            'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                            'إصدار براءة ذمة المدرسة ورفع ملف نهاية الخدمة للأكاديمية',
                          )
                        }
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md whitespace-nowrap hover:bg-light-surface-container-low"
                      >
                        توثيق براءة الذمة بالمدرسة
                      </button>
                    ) : (
                      <Badge variant="warning">اختصاص عميد المدرسة</Badge>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={vpDecisions['acad_retirement_houni'] ? 'success' : 'secondary'}>
                      {vpDecisions['acad_retirement_houni'] ? 'قرار التقاعد صادر' : 'بانتظار الأكاديمية'}
                    </Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Faculty Modal (Locked to Active School) */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="إضافة عضو متعاون أو منسب بالمدرسة"
        subtitle={`مقيد بمدرسة ${ACTIVE_SCHOOL_NAME} فقط`}
      >
        <form onSubmit={handleAddSchoolFaculty} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="faculty-name" className="font-label text-label-md">
              الاسم واللقب العلمي
            </label>
            <input
              id="faculty-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: د. فتحي سالم الزنتاني"
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="faculty-type" className="font-label text-label-md">
                الصفة بالمدرسة
              </label>
              <SearchableSelect
                id="faculty-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as 'قارّ' | 'متعاون')}
                searchPlaceholder="ابحث في الصفة الوظيفية..."
                className="w-full"
              >
                <option value="متعاون">متعاون (عقد فصلي بالمدرسة)</option>
                <option value="قارّ">قارّ (تنسيب مقترح)</option>
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="faculty-rank" className="font-label text-label-md">
                الدرجة العلمية
              </label>
              <SearchableSelect
                id="faculty-rank"
                value={newRank}
                onChange={(e) =>
                  setNewRank(e.target.value as 'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد')
                }
                searchPlaceholder="ابحث في الدرجة العلمية..."
                className="w-full"
              >
                <option value="أستاذ">أستاذ</option>
                <option value="أستاذ مشارك">أستاذ مشارك</option>
                <option value="أستاذ مساعد">أستاذ مساعد</option>
              </SearchableSelect>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المدرسة العلمية (مقفلة على النطاق)
              </span>
              <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md text-light-on-surface">
                {ACTIVE_SCHOOL_NAME}
              </div>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="faculty-dept" className="font-label text-label-md">
                القسم العلمي التابع بالمدرسة
              </label>
              <SearchableSelect
                id="faculty-dept"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                searchPlaceholder="ابحث باسم القسم العلمي..."
                className="w-full"
              >
                {SCHOOL_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </SearchableSelect>
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="faculty-spec" className="font-label text-label-md">
              التخصص الدقيق
            </label>
            <input
              id="faculty-spec"
              type="text"
              value={newSpecialization}
              onChange={(e) => setNewSpecialization(e.target.value)}
              placeholder="مثال: أمن الشبكات والتشفير التطبيقي"
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              حفظ بسجل المدرسة
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
