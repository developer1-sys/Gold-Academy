import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import {
  ACADEMY_SCHOOLS,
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

type AcademyTab = 'directory' | 'promotions' | 'secondment' | 'retirement';

export function AcademyFacultyAffairs() {
  const {
    facultyMembers,
    addFacultyMember,
    promoteFacultyMember,
    transferFacultySchool,
    vpDecisions,
    approveVpDecision,
    supervisedStudents,
    openStudentFilePage,
    sessionRole,
    isPortalAdmin,
    navigate,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<AcademyTab>('directory');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [specializationFilter, setSpecializationFilter] = useState<string>('all');
  const [rankFilter, setRankFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'permanent' | 'collaborator'>('all');
  const [adminRoleFilter, setAdminRoleFilter] = useState<'all' | 'assigned_only' | AdminRoleCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<FacultySearchScope>('all');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'قارّ' | 'متعاون'>('قارّ');
  const [newRank, setNewRank] = useState<'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد'>('أستاذ مساعد');
  const [newSchool, setNewSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [newDepartment, setNewDepartment] = useState('هندسة البرمجيات');
  const [newSpecialization, setNewSpecialization] = useState('هندسة المتطلبات والأنظمة الموزعة');

  const [selectedProfile, setSelectedProfile] = useState<FacultyMemberState | null>(null);
  const [transferTarget, setTransferTarget] = useState<FacultyMemberState | null>(null);
  const [transferSchool, setTransferSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [transferDepartment, setTransferDepartment] = useState('');

  const effectiveRole =
    sessionRole === PortalRole.Admin || isPortalAdmin
      ? PortalRole.Admin
      : sessionRole === PortalRole.FacultyAffairs
        ? PortalRole.FacultyAffairs
        : PortalRole.Leadership;
  const canIssueExecutiveDecree =
    effectiveRole === PortalRole.Leadership ||
    effectiveRole === PortalRole.FacultyAffairs;

  const awamiPromoted = Boolean(vpDecisions['promo_FAC_1129']);
  const warfaliPromoted = Boolean(vpDecisions['acad_promo_warfali']);
  const fitouriSabbaticalDecree = Boolean(vpDecisions['acad_sabbatical_fitouri']);
  const sharifSecondmentDecree = Boolean(vpDecisions['acad_secondment_sharif']);
  const houniRetirementDecree = Boolean(vpDecisions['acad_retirement_houni']);

  const schoolRecAwami = Boolean(vpDecisions['school_rec_promo_FAC_1129']);
  const schoolRecSabbatical = Boolean(vpDecisions['school_rec_sabbatical_fitouri']);
  const schoolRecSecondment = Boolean(vpDecisions['school_rec_secondment_sharif']);
  const schoolRecRetirement = Boolean(vpDecisions['school_rec_retirement_houni']);

  const pendingCentralDecrees = [
    !awamiPromoted,
    !warfaliPromoted,
    !fitouriSabbaticalDecree,
    !sharifSecondmentDecree,
    !houniRetirementDecree,
  ].filter(Boolean).length;

  const schoolBreakdown = useMemo(
    () =>
      ACADEMY_SCHOOLS.map((schoolName) => {
        const members = facultyMembers.filter((m) => m.school === schoolName);
        return {
          schoolName,
          total: members.length,
          permanent: members.filter((m) => m.typeKey === 'permanent').length,
          collaborators: members.filter((m) => m.typeKey === 'collaborator').length,
        };
      }),
    [facultyMembers],
  );

  const departmentOptions = useMemo(() => {
    const scoped =
      schoolFilter === 'all'
        ? facultyMembers
        : facultyMembers.filter((m) => m.school === schoolFilter);
    return Array.from(new Set(scoped.map((m) => m.department).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'ar'),
    );
  }, [facultyMembers, schoolFilter]);

  const specializationOptions = useMemo(() => {
    const scoped = facultyMembers.filter(
      (m) =>
        (schoolFilter === 'all' || m.school === schoolFilter) &&
        (departmentFilter === 'all' || m.department === departmentFilter),
    );
    return Array.from(new Set(scoped.map((m) => m.specialization).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'ar'),
    );
  }, [facultyMembers, schoolFilter, departmentFilter]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    searchScope !== 'all' ||
    schoolFilter !== 'all' ||
    departmentFilter !== 'all' ||
    specializationFilter !== 'all' ||
    rankFilter !== 'all' ||
    typeFilter !== 'all' ||
    adminRoleFilter !== 'all';

  const resetAllFilters = () => {
    setSearchQuery('');
    setSearchScope('all');
    setSchoolFilter('all');
    setDepartmentFilter('all');
    setSpecializationFilter('all');
    setRankFilter('all');
    setTypeFilter('all');
    setAdminRoleFilter('all');
  };

  const filteredFaculty = useMemo(() => {
    return facultyMembers.filter((row) => {
      const matchesSchool = schoolFilter === 'all' || row.school === schoolFilter;
      const matchesDepartment =
        departmentFilter === 'all' || row.department === departmentFilter;
      const matchesSpecialization =
        specializationFilter === 'all' || row.specialization === specializationFilter;
      const matchesRank = rankFilter === 'all' || row.rank === rankFilter;
      const matchesType = typeFilter === 'all' || row.typeKey === typeFilter;
      const matchesAdminRole =
        adminRoleFilter === 'all'
          ? true
          : adminRoleFilter === 'assigned_only'
            ? row.adminRoleCategory !== 'none'
            : row.adminRoleCategory === adminRoleFilter;
      const matchesSearch = matchesFacultySearch(row, searchQuery, searchScope);
      return (
        matchesSchool &&
        matchesDepartment &&
        matchesSpecialization &&
        matchesRank &&
        matchesType &&
        matchesAdminRole &&
        matchesSearch
      );
    });
  }, [
    facultyMembers,
    schoolFilter,
    departmentFilter,
    specializationFilter,
    rankFilter,
    typeFilter,
    adminRoleFilter,
    searchQuery,
    searchScope,
  ]);

  const handleAddCentralFaculty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const deptValue = newDepartment.trim() || 'القسم العلمي';
    addFacultyMember({
      name: newName.trim(),
      type: newType,
      typeKey: newType === 'قارّ' ? 'permanent' : 'collaborator',
      rank: newRank,
      school: newSchool,
      department: deptValue,
      specialization: newSpecialization.trim() || deptValue,
      status: newType === 'قارّ' ? 'تعيين مركزي بالأكاديمية' : 'عقد متعاون معتمد مركزياً',
    });
    setAddModalOpen(false);
    setNewName('');
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    transferFacultySchool(transferTarget.id, transferSchool, transferDepartment);
    setTransferTarget(null);
    setTransferDepartment('');
  };

  if (selectedProfile) {
    const isPrimarySupervisor = selectedProfile.id === 'FAC-1084';
    const relatedStudents = isPrimarySupervisor
      ? supervisedStudents
      : selectedProfile.school === 'العلوم التطبيقية والهندسية'
        ? supervisedStudents.slice(0, 2)
        : [];

    return (
      <PortalLayout
        role={effectiveRole}
        title={`الملف المركزي لعضو هيئة التدريس: ${selectedProfile.name}`}
        subtitle={`${selectedProfile.id} · ${selectedProfile.school} — ${selectedProfile.department} · التخصص الدقيق: ${selectedProfile.specialization}`}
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
            <span>العودة إلى السجل الموحد لكل مدارس الأكاديمية</span>
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge variant={selectedProfile.typeKey === 'permanent' ? 'success' : 'secondary'}>
              {selectedProfile.type}
            </Badge>
            {canIssueExecutiveDecree && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedProfile;
                  setSelectedProfile(null);
                  setTransferTarget(target);
                  setTransferSchool(target.school);
                  setTransferDepartment(target.department);
                }}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0"
              >
                نقل تنسيب بين المدارس
              </button>
            )}
          </div>
        </div>

        <section
          aria-label="ملخص الملف المركزي"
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
              المدرسة، القسم، والتخصص الدقيق
            </span>
            <span className="font-title text-title-md text-light-on-surface">
              {selectedProfile.school}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {selectedProfile.department} · {selectedProfile.specialization}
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
              الحالة الإدارية المركزية
            </span>
            <span className="font-title text-title-md text-light-on-surface">
              {selectedProfile.status}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              السجل السيادي للأكاديمية
            </span>
          </article>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              التكليفات والموقف من القرارات السيادية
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
                {(selectedProfile.adminAssignmentDecree || selectedProfile.adminAssignmentStartDate) && (
                  <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    {selectedProfile.adminAssignmentDecree || '—'}
                    {selectedProfile.adminAssignmentStartDate
                      ? ` · من ${selectedProfile.adminAssignmentStartDate}`
                      : ''}
                  </span>
                )}
              </div>
            )}
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                التكليفات الأكاديمية والإدارية
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                {selectedProfile.adminAssignments}
              </span>
            </div>

            {selectedProfile.id === 'FAC-1129' && (
              <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface">
                  قرار الترقية إلى درجة أستاذ
                </span>
                <Badge variant={awamiPromoted ? 'success' : 'warning'}>
                  {awamiPromoted ? 'صدر القرار المركزي' : 'بانتظار البت'}
                </Badge>
              </div>
            )}
            {selectedProfile.id === 'FAC-1091' && (
              <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface">
                  قرار الترقية إلى درجة أستاذ مشارك
                </span>
                <Badge variant={warfaliPromoted ? 'success' : 'warning'}>
                  {warfaliPromoted ? 'صدر القرار المركزي' : 'قيد التحكيم'}
                </Badge>
              </div>
            )}
            {selectedProfile.id === 'FAC-1102' && (
              <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface">
                  قرار التفرغ العلمي السنوي
                </span>
                <Badge variant={fitouriSabbaticalDecree ? 'success' : 'warning'}>
                  {fitouriSabbaticalDecree ? 'صادر ومعتمد' : 'بانتظار الاعتماد'}
                </Badge>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  سجل الإشراف البحثي والطلبة المرتبطين
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  متابعة ملفات الباحثين والرسائل العلمية في نطاق المدرسة والأكاديمية
                </p>
              </div>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {relatedStudents.length} ملفات نشطة
              </span>
            </div>

            {relatedStudents.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-gutter-md">
                البيانات التفصيلية للأطروحات المرتبطة بهذا العضو تُدار ضمن أرشيف {selectedProfile.school}.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
                {relatedStudents.map((st) => (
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
                        openStudentFilePage(st.id, ScreenId.AcademyFacultyAffairs, 'progress')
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
      title="شؤون أعضاء هيئة التدريس للأكاديمية وكل مدارسها"
      subtitle={`المكتب المركزي للأكاديمية الليبية للدراسات العليا — التعيين القارّ، التنسيب بين المدارس العلمية (${ACADEMY_SCHOOLS.length} مدارس)، قرارات الترقيات، التفرغ العلمي، الإعارة الخارجية، والتقاعد المركزي`}
    >
      <RoleDirectorCue
        role={effectiveRole}
        activeEpisodeLabel={`النطاق السيادي المركزي: إدارة كوادر الأكاديمية في جميع المدارس (${ACADEMY_SCHOOLS.length} مدارس علمية)`}
        actions={[
          {
            id: 'acad_fac_dir',
            label: 'السجل الموحد لكل المدارس',
            statusText: `${facultyMembers.length} عضواً عبر ${ACADEMY_SCHOOLS.length} مدارس`,
            onClick: () => setActiveTab('directory'),
          },
          {
            id: 'acad_fac_promo',
            label: 'الترقيات والتفرغ العلمي',
            statusText:
              !awamiPromoted || !fitouriSabbaticalDecree || !warfaliPromoted
                ? 'قرارات سيادية بانتظار البت'
                : 'كافة الترقيات والتفرغ معتمدة',
            urgent: !awamiPromoted || !fitouriSabbaticalDecree || !warfaliPromoted,
            done: awamiPromoted && fitouriSabbaticalDecree && warfaliPromoted,
            onClick: () => setActiveTab('promotions'),
          },
          {
            id: 'acad_fac_sec',
            label: 'الندب الخارجي والتقاعد المركزي',
            statusText:
              !sharifSecondmentDecree || !houniRetirementDecree
                ? 'إحالات من المدارس قيد الاعتماد'
                : 'مكتمل الاعتماد المركزي',
            urgent: !sharifSecondmentDecree || !houniRetirementDecree,
            done: sharifSecondmentDecree && houniRetirementDecree,
            onClick: () => setActiveTab('secondment'),
          },
          {
            id: 'acad_fac_back',
            label:
              effectiveRole === PortalRole.Leadership
                ? 'بوابة وكيل الشؤون العلمية'
                : 'إدارة الصلاحيات والتدقيق',
            statusText:
              effectiveRole === PortalRole.Leadership
                ? 'الخطط والنتائج ومجلس الشؤون العلمية'
                : 'مراجعة مصفوفة الصلاحيات والسجل',
            onClick: () =>
              navigate(
                effectiveRole === PortalRole.Leadership
                  ? ScreenId.VicePresidentAcademic
                  : ScreenId.UsersPermissionsAudit,
              ),
          },
        ]}
      />

      {/* Academy-Wide Interactive KPIs */}
      <section
        aria-label="مؤشرات هيئة التدريس على مستوى الأكاديمية"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          aria-pressed={activeTab === 'directory' && typeFilter === 'permanent'}
          onClick={() => {
            setActiveTab('directory');
            setTypeFilter((prev) => (prev === 'permanent' ? 'all' : 'permanent'));
          }}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'directory' && typeFilter === 'permanent'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي القارّين بالأكاديمية
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              account_balance
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {facultyMembers.filter((f) => f.typeKey === 'permanent').length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            موزعون على {ACADEMY_SCHOOLS.length} مدارس علمية
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'directory' && typeFilter === 'collaborator'}
          onClick={() => {
            setActiveTab('directory');
            setTypeFilter((prev) => (prev === 'collaborator' ? 'all' : 'collaborator'));
          }}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'directory' && typeFilter === 'collaborator'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المتعاونون عبر كل المدارس
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              handshake
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {facultyMembers.filter((f) => f.typeKey === 'collaborator').length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            عقود فصلية مصادق عليها مركزياً
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'promotions'}
          onClick={() => setActiveTab('promotions')}
          className={`text-right h-full rounded-md p-gutter-lg border flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'promotions'
              ? 'bg-light-primary/5 border-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
          }`}
        >
          <header className="w-full flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              قرارات سيادية معلقة
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {pendingCentralDecrees}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            ترقيات وتفرغ وندب وتقاعد محال من المدارس
          </p>
        </button>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              نطاق الصلاحية
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              public
            </span>
          </header>
          <span className="font-headline text-title-lg text-light-on-surface">
            مركزي — كل المدارس
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            يعتمد التوصيات الواردة من مجالس المدارس
          </p>
        </article>
      </section>

      {/* Per-School Distribution Filter Bar */}
      <section
        aria-label="توزيع الكادر على مدارس الأكاديمية"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-md text-light-on-surface">
            توزيع هيئة التدريس حسب المدرسة العلمية بالأكاديمية
          </h2>
          <button
            type="button"
            onClick={() => setSchoolFilter('all')}
            className={`px-gutter-sm py-1 rounded font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
              schoolFilter === 'all'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            عرض جميع المدارس ({facultyMembers.length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          {schoolBreakdown.map((item) => {
            const active = schoolFilter === item.schoolName;
            return (
              <button
                key={item.schoolName}
                type="button"
                onClick={() => {
                  setSchoolFilter(active ? 'all' : item.schoolName);
                  setDepartmentFilter('all');
                  setSpecializationFilter('all');
                  setActiveTab('directory');
                }}
                className={`text-right p-gutter-md rounded border transition-colors duration-state-change flex flex-col gap-1 ${
                  active
                    ? 'bg-light-primary/10 border-light-primary text-light-on-surface'
                    : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                }`}
              >
                <span className="font-label text-label-lg truncate">{item.schoolName}</span>
                <div className="flex items-center gap-gutter-xs font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  <span>{item.total} إجمالي</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.permanent} قارّ</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.collaborators} متعاون</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام شؤون هيئة التدريس للأكاديمية"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          {[
            { id: 'directory' as const, label: 'السجل الموحد لكل مدارس الأكاديمية' },
            { id: 'promotions' as const, label: 'قرارات الترقيات والتفرغ العلمي' },
            { id: 'secondment' as const, label: 'الندب الخارجي والإعارة المؤسسية' },
            { id: 'retirement' as const, label: 'التقاعد المركزي ونهاية الخدمة' },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === tab.id
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Cross-School Directory */}
        {activeTab === 'directory' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-end justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-end gap-gutter-sm flex-1 min-w-[280px]">
                  <div className="relative flex-1 min-w-[240px]">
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
                      placeholder="ابحث بالاسم، الرقم الأكاديمي (ACA)، الرقم الوظيفي، القسم، أو التخصص..."
                      aria-label="بحث في سجل الأكاديمية لهيئة التدريس"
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

                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    person_add
                  </span>
                  <span className="font-label text-label-lg">تعيين عضو بأي مدرسة</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  aria-label="تصفية حسب المدرسة"
                  value={schoolFilter}
                  onChange={(e) => {
                    setSchoolFilter(e.target.value);
                    setDepartmentFilter('all');
                    setSpecializationFilter('all');
                  }}
                  searchPlaceholder="ابحث باسم المدرسة العلمية..."
                  className="min-w-[200px]"
                >
                  <option value="all">جميع مدارس الأكاديمية ({ACADEMY_SCHOOLS.length})</option>
                  {ACADEMY_SCHOOLS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </SearchableSelect>
                <SearchableSelect
                  aria-label="تصفية حسب القسم العلمي"
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setSpecializationFilter('all');
                  }}
                  searchPlaceholder="ابحث باسم القسم العلمي..."
                  className="min-w-[175px]"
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
                  className="min-w-[195px]"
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
                  searchPlaceholder="ابحث في الدرجات العلمية..."
                  className="min-w-[155px]"
                >
                  <option value="all">جميع الدرجات</option>
                  <option value="أستاذ">أستاذ</option>
                  <option value="أستاذ مشارك">أستاذ مشارك</option>
                  <option value="أستاذ مساعد">أستاذ مساعد</option>
                </SearchableSelect>
                <SearchableSelect
                  aria-label="تصفية حسب صفة التعاقد"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | 'permanent' | 'collaborator')
                  }
                  searchPlaceholder="ابحث في صفة التعاقد..."
                  className="min-w-[165px]"
                >
                  <option value="all">القارّون والمتعاونون</option>
                  <option value="permanent">قارّون فقط</option>
                  <option value="collaborator">متعاونون فقط</option>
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
                  <strong className="text-light-on-surface font-label">{facultyMembers.length}</strong> عضو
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
                      الاسم والدرجة العلمية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة، القسم، والتخصص الدقيق
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النصاب والصفة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة المركزية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراءات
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
                          <span className="font-label text-label-lg text-light-on-surface">
                            {row.name}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {row.rank}
                          </span>
                          {row.adminRoleCategory !== 'none' && (
                            <span className="font-label text-label-sm text-light-primary">
                              {ADMIN_ROLE_CATEGORY_LABELS[row.adminRoleCategory]}
                              {row.adminPositionTitle ? ` · ${row.adminPositionTitle}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {row.school}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {row.department} · {row.specialization}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex items-center gap-gutter-xs">
                          <Badge variant={row.typeKey === 'permanent' ? 'success' : 'secondary'}>
                            {row.type}
                          </Badge>
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            {row.teachingLoad}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface">
                        {row.status}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex items-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => setSelectedProfile(row)}
                            className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                          >
                            الملف
                          </button>
                          {canIssueExecutiveDecree && (
                            <button
                              type="button"
                              onClick={() => {
                                setTransferTarget(row);
                                setTransferSchool(row.school);
                                setTransferDepartment(row.department);
                              }}
                              className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary whitespace-nowrap"
                            >
                              نقل مدرسة
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredFaculty.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                        لا توجد ملفات مطابقة لمعايير البحث والتصفية الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Academy-Wide Promotions & Long Sabbaticals */}
        {activeTab === 'promotions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  قرارات الترقيات العلمية بالأكاديمية
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تُرفع توصيات الأقسام ومجالس المدارس إلى اللجنة العلمية العليا بالأكاديمية لإصدار قرار الترقية السيادي
                </p>
              </div>
              <div className="divide-y divide-light-outline-variant">
                <div className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">د. طارق فرج العوامي (FAC-1129)</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة العلوم التطبيقية والهندسية · ترقية إلى درجة «أستاذ» (5 بحوث محكمة)
                    </p>
                    <span className="font-body text-body-sm text-light-primary">
                      {schoolRecAwami
                        ? 'مؤيّد بتوصية مجلس المدرسة والقسم العلمي'
                        : 'بانتظار إشعار مجلس المدرسة أو البت القيادي المباشر'}
                    </span>
                  </div>
                  {awamiPromoted ? (
                    <Badge variant="success">تم إصدار قرار الترقية</Badge>
                  ) : (
                    <button
                      type="button"
                      disabled={!canIssueExecutiveDecree}
                      onClick={() => {
                        approveVpDecision(
                          'promo_FAC_1129',
                          'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                          'قرار مجلس الشؤون العلمية بترقية د. طارق فرج العوامي إلى درجة أستاذ على مستوى الأكاديمية',
                        );
                        promoteFacultyMember('FAC-1129', 'أستاذ');
                      }}
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      إصدار قرار الترقية
                    </button>
                  )}
                </div>

                <div className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">د. عائشة بشير الورفلي (FAC-1091)</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة العلوم الإنسانية · ترقية إلى درجة «أستاذ مشارك» (محكمون خارجيون)
                    </p>
                  </div>
                  {warfaliPromoted ? (
                    <Badge variant="success">تم إصدار قرار الترقية</Badge>
                  ) : (
                    <button
                      type="button"
                      disabled={!canIssueExecutiveDecree}
                      onClick={() => {
                        approveVpDecision(
                          'acad_promo_warfali',
                          'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                          'قرار مجلس الشؤون العلمية بترقية د. عائشة الورفلي (العلوم الإنسانية) إلى درجة أستاذ مشارك',
                        );
                        promoteFacultyMember('FAC-1091', 'أستاذ مشارك');
                      }}
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      اعتماد الترقية
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  إجازات التفرغ العلمي الطويل (قرار الأكاديمية)
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تختص رئاسة الأكاديمية بإصدار قرارات التفرغ العلمي السنوي والبحث خارج البلاد لكافة المدارس
                </p>
              </div>
              <div className="divide-y divide-light-outline-variant">
                <div className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">أ.د. عبد السلام رجب الفيتوري (FAC-1102)</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة العلوم الإدارية والمالية · تفرغ علمي لمدة سنة كاملة (جامعة ماليزيا الوطنية)
                    </p>
                    <span className="font-body text-body-sm text-light-primary">
                      {schoolRecSabbatical
                        ? 'توصية مرفوعة من المدرسة ومستوفية للنصاب البديل'
                        : 'مرفوع مباشرة من لجنة المراجعة المركزية'}
                    </span>
                  </div>
                  {fitouriSabbaticalDecree ? (
                    <Badge variant="success">قرار تفرغ صادر</Badge>
                  ) : (
                    <button
                      type="button"
                      disabled={!canIssueExecutiveDecree}
                      onClick={() =>
                        approveVpDecision(
                          'acad_sabbatical_fitouri',
                          'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                          'إصدار قرار التفرغ العلمي السنوي للأستاذ الدكتور عبد السلام الفيتوري (العلوم الإدارية والمالية)',
                        )
                      }
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      إصدار قرار التفرغ
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Cross-Institution Secondments */}
        {activeTab === 'secondment' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    عضو هيئة التدريس والمدرسة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    نوع القرار السيادي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الجهة الخارجية والمدة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الاعتماد المركزي
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                <tr>
                  <td className="px-gutter-md py-gutter-md">
                    <span className="font-body text-body-md block">أ.د. الصديق عمر الشريف</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      العلوم التطبيقية والهندسية · {schoolRecSecondment ? 'بتوصية المدرسة' : 'طلب مركزي'}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant="warning">تمديد إعارة خارجية</Badge>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    هيئة أبحاث العلوم الطبيعية — سنة إضافية
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {sharifSecondmentDecree ? (
                      <Badge variant="success">قرار إعارة صادر من الأكاديمية</Badge>
                    ) : (
                      <button
                        type="button"
                        disabled={!canIssueExecutiveDecree}
                        onClick={() =>
                          approveVpDecision(
                            'acad_secondment_sharif',
                            'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                            'اعتماد قرار تمديد الإعارة المؤسسية للأستاذ الدكتور الصديق عمر الشريف',
                          )
                        }
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        اعتماد قرار الإعارة
                      </button>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-gutter-md py-gutter-md">
                    <span className="font-body text-body-md block">د. سالمة مفتاح الزواوي</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة القانون · القانون الدولي
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant="secondary">ندب استشاري خارجي</Badge>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    مركز البحوث القانونية — فصلان دراسيان
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant="success">قرار ساري المفعول</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: Central Retirement & End of Service */}
        {activeTab === 'retirement' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    عضو هيئة التدريس والمدرسة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الحالة التنظيمية بالأكاديمية
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تاريخ الاستحقاق
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    القرار المركزي
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                <tr>
                  <td className="px-gutter-md py-gutter-md">
                    <span className="font-body text-body-md block">أ.د. السنوسي محمد الهوني (FAC-1114)</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة القانون · {schoolRecRetirement ? 'محال ببراءة ذمة من المدرسة' : 'مراجعة مركزية'}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    بلوغ السن القانونية — براءة ذمة علمية ومالية مكتملة
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    2027/01/15
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    {houniRetirementDecree ? (
                      <Badge variant="success">صدر قرار التقاعد وشهادة الخبرة</Badge>
                    ) : (
                      <button
                        type="button"
                        disabled={!canIssueExecutiveDecree}
                        onClick={() =>
                          approveVpDecision(
                            'acad_retirement_houni',
                            'أ.د. وكيل الشؤون العلمية (VP-ACAD-01)',
                            'اعتماد قرار الإحالة للتقاعد وإصدار شهادة الخبرة المركزية للأستاذ الدكتور السنوسي الهوني',
                          )
                        }
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        إصدار قرار التقاعد المركزي
                      </button>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-gutter-md py-gutter-md">
                    <span className="font-body text-body-md block">د. فوزية عياد الشكشوكي</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      مدرسة العلوم الإدارية والمالية
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    نهاية خدمة اختيارية — مستوفاة إلكترونياً
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    2026/11/30
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant="success">مُقفل ومُسوى مركزياً</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Faculty Member to Any Academy School */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="تعيين عضو هيئة تدريس بسجل الأكاديمية"
        subtitle="التنسيب المباشر على مستوى كافة مدارس الأكاديمية الليبية للدراسات العليا"
      >
        <form onSubmit={handleAddCentralFaculty} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="acad-fac-name" className="font-label text-label-md">
              الاسم واللقب العلمي
            </label>
            <input
              id="acad-fac-name"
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
              <label htmlFor="acad-fac-type" className="font-label text-label-md">
                الصفة الوظيفية
              </label>
              <SearchableSelect
                id="acad-fac-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as 'قارّ' | 'متعاون')}
                searchPlaceholder="ابحث في الصفة الوظيفية..."
                className="w-full"
              >
                <option value="قارّ">قارّ</option>
                <option value="متعاون">متعاون</option>
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="acad-fac-rank" className="font-label text-label-md">
                الدرجة العلمية
              </label>
              <SearchableSelect
                id="acad-fac-rank"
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
              <label htmlFor="acad-fac-school" className="font-label text-label-md">
                المدرسة العلمية بالأكاديمية
              </label>
              <SearchableSelect
                id="acad-fac-school"
                value={newSchool}
                onChange={(e) => setNewSchool(e.target.value)}
                searchPlaceholder="ابحث باسم المدرسة العلمية..."
                className="w-full"
              >
                {ACADEMY_SCHOOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="acad-fac-dept" className="font-label text-label-md">
                القسم العلمي
              </label>
              <input
                id="acad-fac-dept"
                type="text"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md"
              />
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="acad-fac-spec" className="font-label text-label-md">
              التخصص الدقيق
            </label>
            <input
              id="acad-fac-spec"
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
              اعتماد التعيين المركزي
            </button>
          </div>
        </form>
      </Modal>

      {/* Cross-School Transfer Modal */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`نقل تنسيب: ${transferTarget?.name || ''}`}
        subtitle="إعادة توزيع عضو هيئة التدريس بين مدارس الأكاديمية"
      >
        {transferTarget && (
          <form onSubmit={handleTransferSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="transfer-school" className="font-label text-label-md">
                المدرسة المنقول إليها
              </label>
              <SearchableSelect
                id="transfer-school"
                value={transferSchool}
                onChange={(e) => setTransferSchool(e.target.value)}
                searchPlaceholder="ابحث باسم المدرسة المنقول إليها..."
                className="w-full"
              >
                {ACADEMY_SCHOOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="transfer-dept" className="font-label text-label-md">
                القسم العلمي الجديد
              </label>
              <input
                id="transfer-dept"
                type="text"
                value={transferDepartment}
                onChange={(e) => setTransferDepartment(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md"
              />
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                حفظ قرار التنسيب
              </button>
            </div>
          </form>
        )}
      </Modal>
    </PortalLayout>
  );
}
