import React, { useMemo, useRef, useState } from 'react';
import { Badge } from '../components/Badge';
import { AcademyLogo, PortalLayout } from '../components/PortalLayout';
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
  buildFacultyClassificationGroups,
  buildFacultySummaryStats,
  exportFacultyToCsv,
  exportFacultyToExcelXls,
  FacultyClassificationDimension,
} from '../utils/facultyExport';
import {
  FacultySearchScope,
  matchesFacultySearch,
} from '../utils/facultySearch';

type PortalTab =
  | 'directory'
  | 'classification'
  | 'contracts'
  | 'decrees'
  | 'workload'
  | 'reports';
type DecreeFilter = 'all' | 'pending' | 'approved';

const STATUS_OPTIONS = [
  'على رأس العمل',
  'عقد فصلي ساري',
  'مرشح للترقية وإجازة تفرغ',
  'ملف ترقية قيد التحكيم',
  'إجازة تفرغ علمي معتمدة',
  'إعارة خارجية معتمدة',
  'ملف تقاعد مركزي',
];

const ASSIGNMENT_TEMPLATES = [
  'عضو لجنة الدراسات العليا بالمدرسة',
  'لجنة مناقشة رسالة ماجستير',
  'لجنة مناقشة أطروحة دكتوراه',
  'منسق ضمان الجودة بالقسم',
  'لجنة إعداد ومراجعة المناهج',
  'لجنة فحص ومعادلة المقررات',
];

function parseCommitteeCount(adminAssignments: string): number {
  return adminAssignments
    .split('•')
    .map((p) => p.trim())
    .filter(
      (p) =>
        p &&
        p !== '— (متعاون تدريس وإشراف)' &&
        p !== 'عضو هيئة تدريس مسجل حديثاً',
    ).length;
}

export function FacultyAffairsPortal() {
  const {
    facultyMembers,
    addFacultyMember,
    updateFacultyMemberProfile,
    promoteFacultyMember,
    transferFacultySchool,
    updateFacultyStatus,
    renewCollaboratorContract,
    addFacultyAssignment,
    vpDecisions,
    approveVpDecision,
    supervisedStudents,
    smartCards,
    issueSmartCardForHolder,
    openStudentFilePage,
    showToast,
    sessionRole,
    isPortalAdmin,
    navigate,
  } = usePortal();

  const workspacePanelRef = useRef<HTMLElement | null>(null);

  const effectiveRole: PortalRole =
    sessionRole === PortalRole.Admin || isPortalAdmin
      ? PortalRole.Admin
      : sessionRole === PortalRole.Leadership
        ? PortalRole.Leadership
        : PortalRole.FacultyAffairs;

  const canOperate =
    effectiveRole === PortalRole.FacultyAffairs ||
    effectiveRole === PortalRole.Leadership;

  const [activeTab, setActiveTab] = useState<PortalTab>('directory');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [specializationFilter, setSpecializationFilter] = useState<string>('all');
  const [rankFilter, setRankFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'permanent' | 'collaborator'>('all');
  const [adminRoleFilter, setAdminRoleFilter] = useState<'all' | 'assigned_only' | AdminRoleCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<FacultySearchScope>('all');
  const [decreeFilter, setDecreeFilter] = useState<DecreeFilter>('all');
  const [renewalTerm, setRenewalTerm] = useState('ربيع 2027');

  // Classification & Reports UI state
  const [classificationDim, setClassificationDim] =
    useState<FacultyClassificationDimension>('rank');
  const [selectedClassKey, setSelectedClassKey] = useState<string | null>(null);
  const [reportScope, setReportScope] = useState<'all' | 'filtered'>('all');

  // Rich full-page sub-views (no cramped modals)
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [registerPageOpen, setRegisterPageOpen] = useState(false);

  // Registration form state
  const [newAcademicId, setNewAcademicId] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'قارّ' | 'متعاون'>('قارّ');
  const [newRank, setNewRank] = useState<'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد'>('أستاذ مساعد');
  const [newSchool, setNewSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [newDepartment, setNewDepartment] = useState('هندسة البرمجيات');
  const [newSpecialization, setNewSpecialization] = useState('هندسة المتطلبات والأنظمة الموزعة');
  const [newQualification, setNewQualification] = useState('دكتوراه الفلسفة (Ph.D)');
  const [newGraduatedFrom, setNewGraduatedFrom] = useState('');
  const [newGraduationYear, setNewGraduationYear] = useState('');
  const [newResearchInterests, setNewResearchInterests] = useState('');
  const [newAppointmentDate, setNewAppointmentDate] = useState('');
  const [newDecreeNumber, setNewDecreeNumber] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newStatus, setNewStatus] = useState('على رأس العمل');
  const [newAdminRoleCategory, setNewAdminRoleCategory] = useState<AdminRoleCategory>('none');
  const [newAdminPositionTitle, setNewAdminPositionTitle] = useState('');
  const [newAdminAssignmentDecree, setNewAdminAssignmentDecree] = useState('');
  const [newAdminAssignmentStartDate, setNewAdminAssignmentStartDate] = useState('');

  // Unified Member Dossier — Continuous Full Edit state
  const [editModeOpen, setEditModeOpen] = useState(false);
  const [editAcademicId, setEditAcademicId] = useState('');
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<'قارّ' | 'متعاون'>('قارّ');
  const [editRank, setEditRank] = useState<FacultyMemberState['rank']>('أستاذ مشارك');
  const [editSchool, setEditSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [editDepartment, setEditDepartment] = useState('');
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editQualification, setEditQualification] = useState('');
  const [editGraduatedFrom, setEditGraduatedFrom] = useState('');
  const [editGraduationYear, setEditGraduationYear] = useState('');
  const [editResearchInterests, setEditResearchInterests] = useState('');
  const [editAppointmentDate, setEditAppointmentDate] = useState('');
  const [editDecreeNumber, setEditDecreeNumber] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStatus, setEditStatus] = useState('على رأس العمل');
  const [editTeachingLoad, setEditTeachingLoad] = useState('');
  const [editSupervisionLoad, setEditSupervisionLoad] = useState('');
  const [editAdminRoleCategory, setEditAdminRoleCategory] = useState<AdminRoleCategory>('none');
  const [editAdminPositionTitle, setEditAdminPositionTitle] = useState('');
  const [editAdminAssignmentDecree, setEditAdminAssignmentDecree] = useState('');
  const [editAdminAssignmentStartDate, setEditAdminAssignmentStartDate] = useState('');
  const [editAdminAssignments, setEditAdminAssignments] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  // Quick Dossier operations state
  const [dossierRank, setDossierRank] = useState<FacultyMemberState['rank']>('أستاذ مشارك');
  const [dossierSchool, setDossierSchool] = useState<string>(ACADEMY_SCHOOLS[0]);
  const [dossierDepartment, setDossierDepartment] = useState('');
  const [dossierStatus, setDossierStatus] = useState('على رأس العمل');
  const [dossierAssignment, setDossierAssignment] = useState(ASSIGNMENT_TEMPLATES[0]);
  const [dossierAssignmentNote, setDossierAssignmentNote] = useState('');
  const [dossierAdminRoleCategory, setDossierAdminRoleCategory] = useState<AdminRoleCategory>('none');
  const [dossierAdminPositionTitle, setDossierAdminPositionTitle] = useState('');
  const [dossierAdminAssignmentDecree, setDossierAdminAssignmentDecree] = useState('');
  const [dossierAdminAssignmentStartDate, setDossierAdminAssignmentStartDate] = useState('');

  // Workload quick-assign state
  const [workloadFacultyId, setWorkloadFacultyId] = useState(
    facultyMembers[0]?.id || 'FAC-1084',
  );
  const [workloadTemplate, setWorkloadTemplate] = useState(ASSIGNMENT_TEMPLATES[1]);
  const [workloadNote, setWorkloadNote] = useState('');

  const selectedProfile = useMemo(
    () => facultyMembers.find((m) => m.id === selectedMemberId) || null,
    [facultyMembers, selectedMemberId],
  );

  const populateEditForm = (member: FacultyMemberState) => {
    setEditAcademicId(member.academicId || '');
    setEditName(member.name);
    setEditType(member.type);
    setEditRank(member.rank);
    setEditSchool(member.school);
    setEditDepartment(member.department);
    setEditSpecialization(member.specialization);
    setEditQualification(member.qualification || '');
    setEditGraduatedFrom(member.graduatedFrom || '');
    setEditGraduationYear(member.graduationYear || '');
    setEditResearchInterests(member.researchInterests || '');
    setEditAppointmentDate(member.appointmentDate || '');
    setEditDecreeNumber(member.decreeNumber || '');
    setEditEmail(member.email || '');
    setEditPhone(member.phone || '');
    setEditStatus(member.status);
    setEditTeachingLoad(member.teachingLoad);
    setEditSupervisionLoad(member.supervisionLoad);
    setEditAdminRoleCategory(member.adminRoleCategory || 'none');
    setEditAdminPositionTitle(member.adminPositionTitle || '');
    setEditAdminAssignmentDecree(member.adminAssignmentDecree || '');
    setEditAdminAssignmentStartDate(member.adminAssignmentStartDate || '');
    setEditAdminAssignments(member.adminAssignments);
    setEditAdminNotes(member.adminNotes || '');
  };

  const openMemberDossier = (member: FacultyMemberState, startInEditMode = false) => {
    setSelectedMemberId(member.id);
    setDossierRank(member.rank);
    setDossierSchool(member.school);
    setDossierDepartment(member.department);
    setDossierStatus(member.status);
    setDossierAdminRoleCategory(member.adminRoleCategory || 'none');
    setDossierAdminPositionTitle(member.adminPositionTitle || '');
    setDossierAdminAssignmentDecree(member.adminAssignmentDecree || '');
    setDossierAdminAssignmentStartDate(member.adminAssignmentStartDate || '');
    populateEditForm(member);
    setEditModeOpen(startInEditMode);
    setRegisterPageOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const awamiPromoted = Boolean(vpDecisions['promo_FAC_1129']);
  const warfaliPromoted = Boolean(vpDecisions['acad_promo_warfali']);
  const fitouriSabbaticalDecree = Boolean(vpDecisions['acad_sabbatical_fitouri']);
  const sharifSecondmentDecree = Boolean(vpDecisions['acad_secondment_sharif']);
  const houniRetirementDecree = Boolean(vpDecisions['acad_retirement_houni']);

  const schoolRecAwami = Boolean(vpDecisions['school_rec_promo_FAC_1129']);
  const schoolRecSabbatical = Boolean(vpDecisions['school_rec_sabbatical_fitouri']);
  const schoolRecSecondment = Boolean(vpDecisions['school_rec_secondment_sharif']);
  const schoolRecRetirement = Boolean(vpDecisions['school_rec_retirement_houni']);

  const permanentCount = useMemo(
    () => facultyMembers.filter((m) => m.typeKey === 'permanent').length,
    [facultyMembers],
  );
  const collaboratorCount = useMemo(
    () => facultyMembers.filter((m) => m.typeKey === 'collaborator').length,
    [facultyMembers],
  );
  const adminAssignedCount = useMemo(
    () => facultyMembers.filter((m) => m.adminRoleCategory !== 'none').length,
    [facultyMembers],
  );
  const adminRoleBreakdown = useMemo(
    () =>
      (
        [
          'vice_dean_academic',
          'dept_head',
          'admin_director',
          'office_director',
          'center_director',
        ] as const
      ).map((category) => ({
        category,
        label: ADMIN_ROLE_CATEGORY_LABELS[category],
        count: facultyMembers.filter((m) => m.adminRoleCategory === category).length,
      })),
    [facultyMembers],
  );

  const decreeItems = useMemo(
    () => [
      {
        id: 'promo_FAC_1129',
        facultyId: 'FAC-1129',
        facultyName: 'د. طارق فرج العوامي',
        school: 'العلوم التطبيقية والهندسية',
        category: 'ترقية علمية',
        summary: 'ترقية من أستاذ مشارك إلى درجة أستاذ وفق لجنة التحكيم العلمية واللائحة 501.',
        schoolRecReady: schoolRecAwami,
        approved: awamiPromoted,
        onApprove: () => {
          approveVpDecision(
            'promo_FAC_1129',
            'إدارة شؤون هيئة التدريس (FAC-AFF-01)',
            'اعتماد ترقية د. طارق فرج العوامي إلى درجة أستاذ',
          );
          promoteFacultyMember('FAC-1129', 'أستاذ');
          updateFacultyStatus('FAC-1129', 'على رأس العمل (أستاذ)');
        },
      },
      {
        id: 'acad_promo_warfali',
        facultyId: 'FAC-1091',
        facultyName: 'د. عائشة بشير الورفلي',
        school: 'العلوم الإنسانية',
        category: 'ترقية علمية',
        summary: 'ترقية من أستاذ مساعد إلى درجة أستاذ مشارك بقسم التربية وعلم النفس.',
        schoolRecReady: true,
        approved: warfaliPromoted,
        onApprove: () => {
          approveVpDecision(
            'acad_promo_warfali',
            'إدارة شؤون هيئة التدريس (FAC-AFF-01)',
            'اعتماد ترقية د. عائشة بشير الورفلي إلى درجة أستاذ مشارك',
          );
          promoteFacultyMember('FAC-1091', 'أستاذ مشارك');
          updateFacultyStatus('FAC-1091', 'على رأس العمل (أستاذ مشارك)');
        },
      },
      {
        id: 'acad_sabbatical_fitouri',
        facultyId: 'FAC-1102',
        facultyName: 'أ.د. عبد السلام رجب الفيتوري',
        school: 'العلوم الإدارية والمالية',
        category: 'تفرغ علمي',
        summary: 'طلب إجازة تفرغ علمي لمدة فصلين لإنجاز أبحاث التمويل الإسلامي.',
        schoolRecReady: schoolRecSabbatical,
        approved: fitouriSabbaticalDecree,
        onApprove: () => {
          approveVpDecision(
            'acad_sabbatical_fitouri',
            'إدارة شؤون هيئة التدريس (FAC-AFF-01)',
            'اعتماد إجازة التفرغ العلمي للأستاذ د. عبد السلام الفيتوري',
          );
          updateFacultyStatus('FAC-1102', 'إجازة تفرغ علمي معتمدة');
        },
      },
      {
        id: 'acad_secondment_sharif',
        facultyId: 'FAC-1084',
        facultyName: 'د. مصطفى الشريف (ملف إعارة)',
        school: 'العلوم التطبيقية والهندسية',
        category: 'إعارة خارجية',
        summary: 'طلب إعارة أكاديمية لمدة عام دراسي وفق ضوابط الكفاية بالقسم.',
        schoolRecReady: schoolRecSecondment,
        approved: sharifSecondmentDecree,
        onApprove: () => {
          approveVpDecision(
            'acad_secondment_sharif',
            'إدارة شؤون هيئة التدريس (FAC-AFF-01)',
            'اعتماد قرار الإعارة الخارجية للدكتور مصطفى الشريف',
          );
        },
      },
      {
        id: 'acad_retirement_houni',
        facultyId: 'FAC-1114',
        facultyName: 'أ.د. السنوسي محمد الهوني',
        school: 'العلوم القانونية',
        category: 'إنهاء خدمة / تقاعد',
        summary: 'إحالة للتقاعد النظامي مع استمرار عضوية لجان المناقشة كأستاذ متمرس.',
        schoolRecReady: schoolRecRetirement,
        approved: houniRetirementDecree,
        onApprove: () => {
          approveVpDecision(
            'acad_retirement_houni',
            'إدارة شؤون هيئة التدريس (FAC-AFF-01)',
            'اعتماد قرار التقاعد المركزي للأستاذ د. السنوسي الهوني',
          );
          updateFacultyStatus('FAC-1114', 'أستاذ متمرس (تقاعد معتمد)');
        },
      },
    ],
    [
      awamiPromoted,
      warfaliPromoted,
      fitouriSabbaticalDecree,
      sharifSecondmentDecree,
      houniRetirementDecree,
      schoolRecAwami,
      schoolRecSabbatical,
      schoolRecSecondment,
      schoolRecRetirement,
      approveVpDecision,
      promoteFacultyMember,
      updateFacultyStatus,
    ],
  );

  const pendingDecreesCount = decreeItems.filter((d) => !d.approved).length;

  const filteredDecrees = useMemo(() => {
    if (decreeFilter === 'pending') return decreeItems.filter((d) => !d.approved);
    if (decreeFilter === 'approved') return decreeItems.filter((d) => d.approved);
    return decreeItems;
  }, [decreeItems, decreeFilter]);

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

  const collaboratorsList = useMemo(
    () =>
      facultyMembers.filter(
        (m) =>
          m.typeKey === 'collaborator' &&
          (schoolFilter === 'all' || m.school === schoolFilter) &&
          (departmentFilter === 'all' || m.department === departmentFilter) &&
          (specializationFilter === 'all' || m.specialization === specializationFilter) &&
          matchesFacultySearch(m, searchQuery, searchScope),
      ),
    [facultyMembers, schoolFilter, departmentFilter, specializationFilter, searchQuery, searchScope],
  );

  const filteredWorkloadMembers = useMemo(
    () =>
      facultyMembers.filter((m) => {
        const matchesAdminRole =
          adminRoleFilter === 'all'
            ? true
            : adminRoleFilter === 'assigned_only'
              ? m.adminRoleCategory !== 'none'
              : m.adminRoleCategory === adminRoleFilter;
        return (
          (schoolFilter === 'all' || m.school === schoolFilter) &&
          (departmentFilter === 'all' || m.department === departmentFilter) &&
          (specializationFilter === 'all' || m.specialization === specializationFilter) &&
          matchesAdminRole &&
          matchesFacultySearch(m, searchQuery, searchScope)
        );
      }),
    [
      facultyMembers,
      schoolFilter,
      departmentFilter,
      specializationFilter,
      adminRoleFilter,
      searchQuery,
      searchScope,
    ],
  );

  const classificationGroups = useMemo(
    () => buildFacultyClassificationGroups(facultyMembers, classificationDim),
    [facultyMembers, classificationDim],
  );

  const activeClassGroup = useMemo(() => {
    if (classificationGroups.length === 0) return null;
    return (
      classificationGroups.find((g) => g.key === selectedClassKey) ||
      classificationGroups[0]
    );
  }, [classificationGroups, selectedClassKey]);

  const reportMembers = useMemo(
    () => (reportScope === 'filtered' ? filteredFaculty : facultyMembers),
    [reportScope, filteredFaculty, facultyMembers],
  );

  const reportStats = useMemo(
    () => buildFacultySummaryStats(reportMembers),
    [reportMembers],
  );

  const handleExportExcel = (
    membersToExport: FacultyMemberState[],
    scopeLabel: string,
  ) => {
    exportFacultyToExcelXls(membersToExport, scopeLabel);
    showToast(`تم تصدير التقرير بصيغة Excel (${membersToExport.length} سجل).`);
  };

  const handleExportCsv = (membersToExport: FacultyMemberState[]) => {
    exportFacultyToCsv(membersToExport);
    showToast(`تم تصدير السجل بصيغة CSV (${membersToExport.length} سجل).`);
  };

  const handlePrintPdfReport = () => {
    if (activeTab !== 'reports') {
      setActiveTab('reports');
      window.setTimeout(() => {
        window.print();
      }, 120);
      return;
    }
    window.print();
  };

  const scrollToWorkspace = () => {
    window.setTimeout(() => {
      workspacePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const deptValue = newDepartment.trim() || 'القسم العلمي';
    const created = addFacultyMember({
      academicId: newAcademicId.trim() || undefined,
      name: newName.trim(),
      type: newType,
      typeKey: newType === 'قارّ' ? 'permanent' : 'collaborator',
      rank: newRank,
      school: newSchool,
      department: deptValue,
      specialization: newSpecialization.trim() || deptValue,
      qualification: newQualification.trim() || undefined,
      graduatedFrom: newGraduatedFrom.trim() || undefined,
      graduationYear: newGraduationYear.trim() || undefined,
      researchInterests: newResearchInterests.trim() || undefined,
      appointmentDate: newAppointmentDate.trim() || undefined,
      decreeNumber: newDecreeNumber.trim() || undefined,
      email: newEmail.trim() || undefined,
      phone: newPhone.trim() || undefined,
      adminRoleCategory: newAdminRoleCategory,
      adminPositionTitle:
        newAdminRoleCategory === 'none' ? '' : newAdminPositionTitle.trim(),
      adminAssignmentDecree:
        newAdminRoleCategory === 'none' ? '' : newAdminAssignmentDecree.trim(),
      adminAssignmentStartDate:
        newAdminRoleCategory === 'none' ? '' : newAdminAssignmentStartDate.trim(),
      status:
        newStatus.trim() ||
        (newType === 'قارّ' ? 'على رأس العمل' : 'عقد فصلي ساري'),
    });
    if (created.id !== 'ERR-UNAUTH') {
      setRegisterPageOpen(false);
      setNewName('');
      setNewAcademicId('');
      setNewGraduatedFrom('');
      setNewGraduationYear('');
      setNewResearchInterests('');
      setNewAppointmentDate('');
      setNewDecreeNumber('');
      setNewEmail('');
      setNewPhone('');
      setNewAdminRoleCategory('none');
      setNewAdminPositionTitle('');
      setNewAdminAssignmentDecree('');
      setNewAdminAssignmentStartDate('');
      openMemberDossier(created);
    }
  };

  const handleFullProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile || !editName.trim()) return;
    const ok = updateFacultyMemberProfile(selectedProfile.id, {
      academicId: editAcademicId.trim() || selectedProfile.academicId,
      name: editName.trim(),
      type: editType,
      rank: editRank,
      school: editSchool,
      department: editDepartment.trim() || selectedProfile.department,
      specialization: editSpecialization.trim() || selectedProfile.specialization,
      qualification: editQualification.trim(),
      graduatedFrom: editGraduatedFrom.trim(),
      graduationYear: editGraduationYear.trim(),
      researchInterests: editResearchInterests.trim(),
      appointmentDate: editAppointmentDate.trim(),
      decreeNumber: editDecreeNumber.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim(),
      status: editStatus.trim() || selectedProfile.status,
      teachingLoad: editTeachingLoad.trim() || selectedProfile.teachingLoad,
      supervisionLoad: editSupervisionLoad.trim() || selectedProfile.supervisionLoad,
      adminRoleCategory: editAdminRoleCategory,
      adminPositionTitle:
        editAdminRoleCategory === 'none' ? '' : editAdminPositionTitle.trim(),
      adminAssignmentDecree:
        editAdminRoleCategory === 'none' ? '' : editAdminAssignmentDecree.trim(),
      adminAssignmentStartDate:
        editAdminRoleCategory === 'none' ? '' : editAdminAssignmentStartDate.trim(),
      adminAssignments: editAdminAssignments.trim() || selectedProfile.adminAssignments,
      adminNotes: editAdminNotes.trim(),
    });
    if (ok) {
      setDossierAdminRoleCategory(editAdminRoleCategory);
      setDossierAdminPositionTitle(
        editAdminRoleCategory === 'none'
          ? ''
          : editAdminPositionTitle.trim() || ADMIN_ROLE_CATEGORY_LABELS[editAdminRoleCategory],
      );
      setDossierAdminAssignmentDecree(
        editAdminRoleCategory === 'none' ? '' : editAdminAssignmentDecree.trim(),
      );
      setDossierAdminAssignmentStartDate(
        editAdminRoleCategory === 'none' ? '' : editAdminAssignmentStartDate.trim(),
      );
      setEditModeOpen(false);
    }
  };

  const handleQuickWorkloadAssign = (e: React.FormEvent) => {
    e.preventDefault();
    const label = workloadNote.trim()
      ? `${workloadTemplate} (${workloadNote.trim()})`
      : workloadTemplate;
    if (addFacultyAssignment(workloadFacultyId, label)) {
      setWorkloadNote('');
    }
  };

  // --- Rich Full-Page Registration View ---
  if (registerPageOpen) {
    return (
      <PortalLayout
        role={effectiveRole}
        title="تسجيل وتنسيب عضو هيئة تدريس جديد"
        subtitle="إدارة شؤون أعضاء هيئة التدريس — فتح ملف وظيفي جديد وربطه بالمدرسة العلمية والبطاقة الذكية"
      >
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => setRegisterPageOpen(false)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة إلى لوحة شؤون هيئة التدريس</span>
          </button>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            يُنشئ النظام الرقم الوظيفي تلقائياً (FAC للأعضاء القارّين / COL للمتعاونين)
          </span>
        </div>

        <form
          onSubmit={handleRegisterSubmit}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              البيانات الأساسية والتنسيب الأكاديمي
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تُدرج البيانات في السجل الموحد وتصبح جاهزة لإصدار البطاقة الذكية وتوزيع الأعباء مباشرة.
            </p>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-name" className="font-label text-label-md text-light-on-surface">
                الاسم الرباعي واللقب العلمي
              </label>
              <input
                id="fac-reg-name"
                type="text"
                required
                placeholder="مثال: د. عبد الرحمن مفتاح بن عمران"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-type" className="font-label text-label-md text-light-on-surface">
                صفة التعاقد / الكادر
              </label>
              <SearchableSelect
                id="fac-reg-type"
                value={newType}
                onChange={(e) => {
                  const val = e.target.value as 'قارّ' | 'متعاون';
                  setNewType(val);
                  setNewStatus(val === 'قارّ' ? 'على رأس العمل' : 'عقد فصلي ساري');
                }}
              >
                <option value="قارّ">عضو هيئة تدريس قارّ (FAC)</option>
                <option value="متعاون">عضو هيئة تدريس متعاون / زائر (COL)</option>
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-rank" className="font-label text-label-md text-light-on-surface">
                الدرجة العلمية
              </label>
              <SearchableSelect
                id="fac-reg-rank"
                value={newRank}
                onChange={(e) =>
                  setNewRank(e.target.value as 'أستاذ' | 'أستاذ مشارك' | 'أستاذ مساعد')
                }
              >
                <option value="أستاذ مساعد">أستاذ مساعد</option>
                <option value="أستاذ مشارك">أستاذ مشارك</option>
                <option value="أستاذ">أستاذ</option>
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-school" className="font-label text-label-md text-light-on-surface">
                المدرسة العلمية المنسب إليها
              </label>
              <SearchableSelect
                id="fac-reg-school"
                value={newSchool}
                onChange={(e) => setNewSchool(e.target.value)}
              >
                {ACADEMY_SCHOOLS.map((school) => (
                  <option key={school} value={school}>
                    {school}
                  </option>
                ))}
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-dept" className="font-label text-label-md text-light-on-surface">
                القسم العلمي
              </label>
              <input
                id="fac-reg-dept"
                type="text"
                required
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-spec" className="font-label text-label-md text-light-on-surface">
                التخصص الدقيق
              </label>
              <input
                id="fac-reg-spec"
                type="text"
                required
                placeholder="مثال: الذكاء الاصطناعي وتعلم الآلة"
                value={newSpecialization}
                onChange={(e) => setNewSpecialization(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-acad-id" className="font-label text-label-md text-light-on-surface">
                الرقم الأكاديمي (اختياري — يولّد تلقائياً عند الترك)
              </label>
              <input
                id="fac-reg-acad-id"
                type="text"
                placeholder="مثال: ACA-2026-1140"
                value={newAcademicId}
                onChange={(e) => setNewAcademicId(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md font-mono text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-status" className="font-label text-label-md text-light-on-surface">
                الحالة الوظيفية الابتدائية
              </label>
              <SearchableSelect
                id="fac-reg-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-qual" className="font-label text-label-md text-light-on-surface">
                المؤهل العلمي
              </label>
              <input
                id="fac-reg-qual"
                type="text"
                value={newQualification}
                onChange={(e) => setNewQualification(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-uni" className="font-label text-label-md text-light-on-surface">
                الجامعة المانحة وسنة التخرج
              </label>
              <div className="grid grid-cols-3 gap-gutter-xs">
                <input
                  id="fac-reg-uni"
                  type="text"
                  placeholder="الجامعة المانحة"
                  value={newGraduatedFrom}
                  onChange={(e) => setNewGraduatedFrom(e.target.value)}
                  className="col-span-2 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                />
                <input
                  type="text"
                  aria-label="سنة التخرج"
                  placeholder="السنة"
                  value={newGraduationYear}
                  onChange={(e) => setNewGraduationYear(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                />
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-date" className="font-label text-label-md text-light-on-surface">
                تاريخ التعيين / المباشرة
              </label>
              <input
                id="fac-reg-date"
                type="date"
                value={newAppointmentDate}
                onChange={(e) => setNewAppointmentDate(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md font-mono text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-decree" className="font-label text-label-md text-light-on-surface">
                رقم قرار التعيين أو العقد
              </label>
              <input
                id="fac-reg-decree"
                type="text"
                placeholder="مثال: قرار تعيين 104 / 2026"
                value={newDecreeNumber}
                onChange={(e) => setNewDecreeNumber(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-email" className="font-label text-label-md text-light-on-surface">
                البريد الإلكتروني الأكاديمي
              </label>
              <input
                id="fac-reg-email"
                type="email"
                placeholder="member@academy.edu.ly"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md font-mono text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-phone" className="font-label text-label-md text-light-on-surface">
                رقم الهاتف
              </label>
              <input
                id="fac-reg-phone"
                type="text"
                placeholder="091-0000000"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md font-mono text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs md:col-span-2">
              <label htmlFor="fac-reg-research" className="font-label text-label-md text-light-on-surface">
                الاهتمامات البحثية
              </label>
              <input
                id="fac-reg-research"
                type="text"
                placeholder="مثال: الحوسبة السحابية، أمن المعلومات، تحليل البيانات"
                value={newResearchInterests}
                onChange={(e) => setNewResearchInterests(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="md:col-span-2 pt-gutter-sm border-t border-light-outline-variant">
              <h3 className="font-title text-title-md text-light-primary">
                التكليف الإداري أو القيادي (إن وجد)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                يُحدّد هنا إن كان عضو هيئة التدريس مكلفاً كمدير إدارة، مدير مكتب، رئيس قسم علمي، مدير مركز، أو وكيل شؤون علمية.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-admin-role" className="font-label text-label-md text-light-on-surface">
                صفة التكليف الإداري القيادي
              </label>
              <SearchableSelect
                id="fac-reg-admin-role"
                value={newAdminRoleCategory}
                onChange={(e) => {
                  const val = e.target.value as AdminRoleCategory;
                  setNewAdminRoleCategory(val);
                  if (val === 'none') {
                    setNewAdminPositionTitle('');
                    setNewAdminAssignmentDecree('');
                    setNewAdminAssignmentStartDate('');
                  }
                }}
              >
                <option value="none">{ADMIN_ROLE_CATEGORY_LABELS.none}</option>
                <option value="vice_dean_academic">{ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic}</option>
                <option value="dept_head">{ADMIN_ROLE_CATEGORY_LABELS.dept_head}</option>
                <option value="admin_director">{ADMIN_ROLE_CATEGORY_LABELS.admin_director}</option>
                <option value="office_director">{ADMIN_ROLE_CATEGORY_LABELS.office_director}</option>
                <option value="center_director">{ADMIN_ROLE_CATEGORY_LABELS.center_director}</option>
              </SearchableSelect>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-admin-title" className="font-label text-label-md text-light-on-surface">
                المسمى الإداري / الإدارة أو المركز المكلف به
              </label>
              <input
                id="fac-reg-admin-title"
                type="text"
                disabled={newAdminRoleCategory === 'none'}
                placeholder="مثال: مدير إدارة شؤون أعضاء هيئة التدريس"
                value={newAdminPositionTitle}
                onChange={(e) => setNewAdminPositionTitle(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-admin-decree" className="font-label text-label-md text-light-on-surface">
                رقم قرار التكليف الإداري
              </label>
              <input
                id="fac-reg-admin-decree"
                type="text"
                disabled={newAdminRoleCategory === 'none'}
                placeholder="مثال: قرار تكليف إداري 32 / 2026"
                value={newAdminAssignmentDecree}
                onChange={(e) => setNewAdminAssignmentDecree(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-md py-2 text-body-md text-light-on-surface"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fac-reg-admin-date" className="font-label text-label-md text-light-on-surface">
                تاريخ مباشرة التكليف الإداري
              </label>
              <input
                id="fac-reg-admin-date"
                type="date"
                disabled={newAdminRoleCategory === 'none'}
                value={newAdminAssignmentStartDate}
                onChange={(e) => setNewAdminAssignmentStartDate(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-md py-2 text-body-md font-mono text-light-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setRegisterPageOpen(false)}
              className="px-gutter-lg py-gutter-sm min-h-[44px] rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={!canOperate}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span>اعتماد التسجيل وفتح الملف الوظيفي</span>
            </button>
          </div>
        </form>
      </PortalLayout>
    );
  }

  // --- Rich Full-Page Unified Faculty Member Dossier (Single-Page Academic & Admin + Continuous Edit + Print PDF) ---
  if (selectedProfile) {
    const linkedCard = smartCards.find((c) => c.holderId === selectedProfile.id);
    const committeeCount = parseCommitteeCount(selectedProfile.adminAssignments);
    const isPrimarySupervisor = selectedProfile.id === 'FAC-1084';
    const relatedStudents = isPrimarySupervisor
      ? supervisedStudents
      : selectedProfile.school === 'العلوم التطبيقية والهندسية'
        ? supervisedStudents.slice(0, 2)
        : [];

    return (
      <PortalLayout
        role={effectiveRole}
        title={`الملف الموحد لعضو هيئة التدريس: ${selectedProfile.name}`}
        subtitle={`${selectedProfile.academicId} · ${selectedProfile.id} · ${selectedProfile.school} — ${selectedProfile.department}`}
      >
        {/* Top Action Bar (hidden during print) */}
        <div className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              setSelectedMemberId(null);
              setEditModeOpen(false);
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة إلى لوحة شؤون أعضاء هيئة التدريس</span>
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {canOperate && (
              <button
                type="button"
                onClick={() => {
                  if (!editModeOpen) {
                    populateEditForm(selectedProfile);
                  }
                  setEditModeOpen((prev) => !prev);
                }}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded font-label text-label-md whitespace-nowrap shrink-0 ${
                  editModeOpen
                    ? 'border border-light-primary bg-light-surface-container-low text-light-primary'
                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {editModeOpen ? 'close' : 'edit_square'}
                </span>
                <span>{editModeOpen ? 'إغلاق وضع التعديل' : 'تعديل وتحديث البيانات'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleExportExcel([selectedProfile], selectedProfile.name)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                table_view
              </span>
              <span>تصدير Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                picture_as_pdf
              </span>
              <span>طباعة / PDF</span>
            </button>

            {linkedCard ? (
              <button
                type="button"
                onClick={() => navigate(ScreenId.SmartIdCards, effectiveRole)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  qr_code_2
                </span>
                <span>البطاقة الذكية ({linkedCard.qrToken})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canOperate}
                onClick={() => issueSmartCardForHolder(selectedProfile.id)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  badge
                </span>
                <span>إصدار البطاقة الذكية</span>
              </button>
            )}
          </div>
        </div>

        {/* Continuous Full Data Update Form (inline on the unified page, hidden when printing) */}
        {editModeOpen && canOperate && (
          <form
            onSubmit={handleFullProfileSave}
            className="print:hidden bg-light-surface-container-lowest border-2 border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-lg"
          >
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-sm">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-headline-sm text-light-primary">
                  تعديل وتحديث البيانات الأكاديمية والإدارية المستمر
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تُحفظ التعديلات مباشرة في قاعدة البيانات المركزية ويُوثّق التحديث في سجل المراجعة وتاريخ آخر تحديث.
                </p>
              </div>
              <span className="font-mono text-label-md text-light-on-surface-variant tabular-nums">
                {selectedProfile.id} · {selectedProfile.academicId}
              </span>
            </header>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
              {/* Academic Fields Group */}
              <div className="flex flex-col gap-gutter-md">
                <h3 className="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-1">
                  1. البيانات الأكاديمية والعلمية
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-name" className="font-label text-label-sm text-light-on-surface">
                      الاسم الرباعي واللقب العلمي
                    </label>
                    <input
                      id="edit-fac-name"
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-acad-id" className="font-label text-label-sm text-light-on-surface">
                      الرقم الأكاديمي
                    </label>
                    <input
                      id="edit-fac-acad-id"
                      type="text"
                      required
                      value={editAcademicId}
                      onChange={(e) => setEditAcademicId(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-rank" className="font-label text-label-sm text-light-on-surface">
                      الدرجة العلمية
                    </label>
                    <SearchableSelect
                      id="edit-fac-rank"
                      value={editRank}
                      onChange={(e) =>
                        setEditRank(e.target.value as FacultyMemberState['rank'])
                      }
                    >
                      <option value="أستاذ">أستاذ</option>
                      <option value="أستاذ مشارك">أستاذ مشارك</option>
                      <option value="أستاذ مساعد">أستاذ مساعد</option>
                    </SearchableSelect>
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-spec" className="font-label text-label-sm text-light-on-surface">
                      التخصص الدقيق
                    </label>
                    <input
                      id="edit-fac-spec"
                      type="text"
                      required
                      value={editSpecialization}
                      onChange={(e) => setEditSpecialization(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-qual" className="font-label text-label-sm text-light-on-surface">
                      المؤهل العلمي
                    </label>
                    <input
                      id="edit-fac-qual"
                      type="text"
                      value={editQualification}
                      onChange={(e) => setEditQualification(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-uni" className="font-label text-label-sm text-light-on-surface">
                      الجامعة المانحة للمؤهل
                    </label>
                    <input
                      id="edit-fac-uni"
                      type="text"
                      value={editGraduatedFrom}
                      onChange={(e) => setEditGraduatedFrom(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-year" className="font-label text-label-sm text-light-on-surface">
                      سنة التخرج
                    </label>
                    <input
                      id="edit-fac-year"
                      type="text"
                      value={editGraduationYear}
                      onChange={(e) => setEditGraduationYear(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-research" className="font-label text-label-sm text-light-on-surface">
                      الاهتمامات البحثية
                    </label>
                    <input
                      id="edit-fac-research"
                      type="text"
                      value={editResearchInterests}
                      onChange={(e) => setEditResearchInterests(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-teach" className="font-label text-label-sm text-light-on-surface">
                      النصاب التدريسي
                    </label>
                    <input
                      id="edit-fac-teach"
                      type="text"
                      value={editTeachingLoad}
                      onChange={(e) => setEditTeachingLoad(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-sup" className="font-label text-label-sm text-light-on-surface">
                      عبء الإشراف
                    </label>
                    <input
                      id="edit-fac-sup"
                      type="text"
                      value={editSupervisionLoad}
                      onChange={(e) => setEditSupervisionLoad(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                </div>
              </div>

              {/* Administrative Fields Group */}
              <div className="flex flex-col gap-gutter-md">
                <h3 className="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-1">
                  2. البيانات الإدارية والوظيفية والاتصال
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-type" className="font-label text-label-sm text-light-on-surface">
                      الصفة التعاقدية
                    </label>
                    <SearchableSelect
                      id="edit-fac-type"
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as 'قارّ' | 'متعاون')}
                    >
                      <option value="قارّ">قارّ</option>
                      <option value="متعاون">متعاون</option>
                    </SearchableSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-status" className="font-label text-label-sm text-light-on-surface">
                      الحالة الوظيفية
                    </label>
                    <SearchableSelect
                      id="edit-fac-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {!STATUS_OPTIONS.includes(editStatus) && (
                        <option value={editStatus}>{editStatus}</option>
                      )}
                    </SearchableSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-school" className="font-label text-label-sm text-light-on-surface">
                      المدرسة العلمية
                    </label>
                    <SearchableSelect
                      id="edit-fac-school"
                      value={editSchool}
                      onChange={(e) => setEditSchool(e.target.value)}
                    >
                      {ACADEMY_SCHOOLS.map((school) => (
                        <option key={school} value={school}>
                          {school}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-dept" className="font-label text-label-sm text-light-on-surface">
                      القسم العلمي
                    </label>
                    <input
                      id="edit-fac-dept"
                      type="text"
                      required
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-date" className="font-label text-label-sm text-light-on-surface">
                      تاريخ التعيين / المباشرة
                    </label>
                    <input
                      id="edit-fac-date"
                      type="date"
                      value={editAppointmentDate}
                      onChange={(e) => setEditAppointmentDate(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-decree" className="font-label text-label-sm text-light-on-surface">
                      رقم قرار التعيين / العقد
                    </label>
                    <input
                      id="edit-fac-decree"
                      type="text"
                      value={editDecreeNumber}
                      onChange={(e) => setEditDecreeNumber(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-email" className="font-label text-label-sm text-light-on-surface">
                      البريد الإلكتروني الأكاديمي
                    </label>
                    <input
                      id="edit-fac-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-phone" className="font-label text-label-sm text-light-on-surface">
                      رقم الهاتف
                    </label>
                    <input
                      id="edit-fac-phone"
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-admin-role" className="font-label text-label-sm text-light-on-surface">
                      التكليف الإداري القيادي
                    </label>
                    <SearchableSelect
                      id="edit-fac-admin-role"
                      value={editAdminRoleCategory}
                      onChange={(e) => {
                        const val = e.target.value as AdminRoleCategory;
                        setEditAdminRoleCategory(val);
                        if (val === 'none') {
                          setEditAdminPositionTitle('');
                          setEditAdminAssignmentDecree('');
                          setEditAdminAssignmentStartDate('');
                        }
                      }}
                    >
                      <option value="none">{ADMIN_ROLE_CATEGORY_LABELS.none}</option>
                      <option value="vice_dean_academic">{ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic}</option>
                      <option value="dept_head">{ADMIN_ROLE_CATEGORY_LABELS.dept_head}</option>
                      <option value="admin_director">{ADMIN_ROLE_CATEGORY_LABELS.admin_director}</option>
                      <option value="office_director">{ADMIN_ROLE_CATEGORY_LABELS.office_director}</option>
                      <option value="center_director">{ADMIN_ROLE_CATEGORY_LABELS.center_director}</option>
                    </SearchableSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-admin-date" className="font-label text-label-sm text-light-on-surface">
                      تاريخ مباشرة التكليف الإداري
                    </label>
                    <input
                      id="edit-fac-admin-date"
                      type="date"
                      disabled={editAdminRoleCategory === 'none'}
                      value={editAdminAssignmentStartDate}
                      onChange={(e) => setEditAdminAssignmentStartDate(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-admin-title" className="font-label text-label-sm text-light-on-surface">
                      المسمى الإداري / الجهة المكلف بها
                    </label>
                    <input
                      id="edit-fac-admin-title"
                      type="text"
                      disabled={editAdminRoleCategory === 'none'}
                      placeholder="مثال: مدير مركز البحوث والاستشارات"
                      value={editAdminPositionTitle}
                      onChange={(e) => setEditAdminPositionTitle(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="edit-fac-admin-decree" className="font-label text-label-sm text-light-on-surface">
                      قرار التكليف الإداري
                    </label>
                    <input
                      id="edit-fac-admin-decree"
                      type="text"
                      disabled={editAdminRoleCategory === 'none'}
                      placeholder="رقم القرار الإداري"
                      value={editAdminAssignmentDecree}
                      onChange={(e) => setEditAdminAssignmentDecree(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-assign" className="font-label text-label-sm text-light-on-surface">
                      التكليفات واللجان المسجلة
                    </label>
                    <input
                      id="edit-fac-assign"
                      type="text"
                      value={editAdminAssignments}
                      onChange={(e) => setEditAdminAssignments(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label htmlFor="edit-fac-notes" className="font-label text-label-sm text-light-on-surface">
                      ملاحظات إدارية وتحديثات الملف
                    </label>
                    <textarea
                      id="edit-fac-notes"
                      rows={2}
                      value={editAdminNotes}
                      onChange={(e) => setEditAdminNotes(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setEditModeOpen(false)}
                className="px-gutter-lg py-gutter-xs min-h-[42px] rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md"
              >
                إلغاء التعديل
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-xs min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>حفظ واعتماد تحديث البيانات</span>
              </button>
            </div>
          </form>
        )}

        {/* Unified Single-Page Printable Academic & Administrative Sheet */}
        <article className="print-a4-sheet bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Official Print Header (only visible when printing PDF) */}
          <header className="hidden print:flex items-center justify-between border-b-2 border-light-primary pb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <AcademyLogo sizeClass="w-12 h-12" />
              <div className="flex flex-col">
                <span className="font-headline text-title-lg text-light-primary">
                  الأكاديمية الليبية للدراسات العليا
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  إدارة شؤون أعضاء هيئة التدريس — بطاقة البيانات الأكاديمية والإدارية الموحدة
                </span>
              </div>
            </div>
            <div className="text-left font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              <div>الرقم الأكاديمي: {selectedProfile.academicId}</div>
              <div>الرقم الوظيفي: {selectedProfile.id}</div>
              <div>آخر تحديث: {selectedProfile.lastUpdatedAt}</div>
            </div>
          </header>

          {/* Profile Banner */}
          <div className="flex flex-wrap items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  {selectedProfile.name}
                </h2>
                <Badge variant={selectedProfile.typeKey === 'permanent' ? 'success' : 'warning'}>
                  {selectedProfile.type}
                </Badge>
                <Badge variant="secondary">{selectedProfile.rank}</Badge>
                {selectedProfile.adminRoleCategory !== 'none' && (
                  <Badge variant="warning">
                    {ADMIN_ROLE_CATEGORY_LABELS[selectedProfile.adminRoleCategory]}
                  </Badge>
                )}
              </div>
              {selectedProfile.adminRoleCategory !== 'none' && selectedProfile.adminPositionTitle && (
                <p className="font-label text-label-md text-light-primary">
                  التكليف الإداري القيادي: {selectedProfile.adminPositionTitle}
                  {selectedProfile.adminAssignmentDecree
                    ? ` (${selectedProfile.adminAssignmentDecree})`
                    : ''}
                </p>
              )}
              <p className="font-body text-body-md text-light-on-surface-variant">
                مدرسة {selectedProfile.school} — قسم {selectedProfile.department} · التخصص الدقيق:{' '}
                {selectedProfile.specialization}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              <div className="flex flex-col text-right">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  الرقم الأكاديمي
                </span>
                <strong className="text-light-primary">{selectedProfile.academicId}</strong>
              </div>
              <div className="flex flex-col text-right">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  الرقم الوظيفي
                </span>
                <strong className="text-light-on-surface">{selectedProfile.id}</strong>
              </div>
              <div className="flex flex-col text-right">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  آخر تحديث للبيانات
                </span>
                <strong>{selectedProfile.lastUpdatedAt}</strong>
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <section className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">الحالة الوظيفية</span>
              <span className="font-title text-title-md text-light-on-surface">{selectedProfile.status}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">{selectedProfile.decreeNumber || '—'}</span>
            </div>
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">النصاب التدريسي</span>
              <span className="font-mono text-headline-sm text-light-primary tabular-nums">{selectedProfile.teachingLoad}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">الفصل الدراسي الجاري</span>
            </div>
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">عبء الإشراف (501)</span>
              <span className="font-mono text-headline-sm text-light-on-surface tabular-nums">{selectedProfile.supervisionLoad}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                السقف: {selectedProfile.typeKey === 'permanent' ? '8 رسائل للقارّ' : '3 رسائل للمتعاون'}
              </span>
            </div>
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">اللجان والتكليفات</span>
              <span className="font-mono text-headline-sm text-success tabular-nums">{committeeCount} / 4</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">ضابط الجودة للتكليف المتزامن</span>
            </div>
          </section>

          {/* Organized Two-Section Unified View: Academic Data + Administrative Data */}
          <section className="print-avoid-break grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            {/* Section A: Academic Data */}
            <div className="border border-light-outline-variant rounded-md overflow-hidden">
              <header className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                  school
                </span>
                <h3 className="font-headline text-title-md text-light-primary">
                  أولاً: البيانات الأكاديمية والعلمية
                </h3>
              </header>
              <dl className="divide-y divide-light-outline-variant text-body-md">
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الرقم الأكاديمي</dt>
                  <dd className="col-span-2 font-mono text-light-primary tabular-nums">{selectedProfile.academicId}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الدرجة العلمية</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.rank}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">التخصص الدقيق</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.specialization}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">المؤهل العلمي</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.qualification || '—'}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الجامعة المانحة</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    {selectedProfile.graduatedFrom || '—'}{' '}
                    {selectedProfile.graduationYear ? `(${selectedProfile.graduationYear})` : ''}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الاهتمامات البحثية</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.researchInterests || '—'}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">العبء التدريسي والإشرافي</dt>
                  <dd className="col-span-2 font-mono text-light-on-surface tabular-nums">
                    {selectedProfile.teachingLoad} · الإشراف: {selectedProfile.supervisionLoad}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Section B: Administrative & Functional Data */}
            <div className="border border-light-outline-variant rounded-md overflow-hidden">
              <header className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                  work_history
                </span>
                <h3 className="font-headline text-title-md text-light-primary">
                  ثانياً: البيانات الإدارية والوظيفية والاتصال
                </h3>
              </header>
              <dl className="divide-y divide-light-outline-variant text-body-md">
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الرقم الوظيفي والصفة</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    <span className="font-mono tabular-nums">{selectedProfile.id}</span> · {selectedProfile.type}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">المدرسة والقسم</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    {selectedProfile.school} — {selectedProfile.department}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الحالة الوظيفية</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.status}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">تاريخ التعيين والقرار</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    <span className="font-mono tabular-nums">{selectedProfile.appointmentDate || '—'}</span>
                    {selectedProfile.decreeNumber ? ` · ${selectedProfile.decreeNumber}` : ''}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">البريد الأكاديمي والهاتف</dt>
                  <dd className="col-span-2 font-mono text-body-sm text-light-on-surface tabular-nums">
                    <div>{selectedProfile.email || '—'}</div>
                    <div>{selectedProfile.phone || '—'}</div>
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">التكليف الإداري القيادي</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    {selectedProfile.adminRoleCategory !== 'none' ? (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-md text-light-primary">
                          {ADMIN_ROLE_CATEGORY_LABELS[selectedProfile.adminRoleCategory]}
                        </span>
                        {selectedProfile.adminPositionTitle && (
                          <span>{selectedProfile.adminPositionTitle}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-light-on-surface-variant">
                        {ADMIN_ROLE_CATEGORY_LABELS.none}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">قرار ومباشرة التكليف</dt>
                  <dd className="col-span-2 text-light-on-surface">
                    {selectedProfile.adminRoleCategory !== 'none' ? (
                      <>
                        <span>{selectedProfile.adminAssignmentDecree || '—'}</span>
                        {selectedProfile.adminAssignmentStartDate && (
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            {' '}· من تاريخ {selectedProfile.adminAssignmentStartDate}
                          </span>
                        )}
                      </>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">التكليفات واللجان</dt>
                  <dd className="col-span-2 text-light-on-surface">{selectedProfile.adminAssignments}</dd>
                </div>
                <div className="px-gutter-md py-2.5 grid grid-cols-3 gap-gutter-sm">
                  <dt className="font-label text-label-md text-light-on-surface-variant">الملاحظات الإدارية</dt>
                  <dd className="col-span-2 text-light-on-surface-variant">{selectedProfile.adminNotes || '—'}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Supervised Graduate Students Table inside Unified Page */}
          <section className="print-avoid-break flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-md text-light-on-surface">
                ثالثاً: طلبة الدراسات العليا المرتبطون بالإشراف ({relatedStudents.length})
              </h3>
              <span className="print:hidden font-body text-body-sm text-light-on-surface-variant">
                اضغط على ملف الطالب لاستعراض سجله الشامل وكشف درجاته
              </span>
            </div>
            {relatedStudents.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-gutter-xs">
                لا توجد رسائل إشراف مسندة في السجل الحالي لهذه المدرسة.
              </p>
            ) : (
              <div className="w-full overflow-x-auto border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب الباحث
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الدرجة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        عنوان الرسالة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نسبة الإنجاز
                      </th>
                      <th scope="col" className="print:hidden px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        ملف الطالب
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {relatedStudents.map((stu) => (
                      <tr key={stu.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-light-on-surface">{stu.name}</span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">{stu.id}</span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                          {stu.degree}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                          {stu.thesisTitle}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums">
                          {stu.progress}%
                        </td>
                        <td className="print:hidden px-gutter-md py-gutter-sm">
                          <button
                            type="button"
                            onClick={() =>
                              openStudentFilePage(
                                stu.id,
                                ScreenId.FacultyAffairsPortal,
                                'overview',
                                effectiveRole,
                              )
                            }
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-primary hover:border-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                          >
                            فتح ملف الطالب
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Official Print Footer */}
          <footer className="hidden print:flex items-center justify-between pt-gutter-md border-t border-light-outline-variant text-body-sm text-light-on-surface-variant">
            <span>صادر عن المنظومة الإلكترونية لإدارة شؤون أعضاء هيئة التدريس</span>
            <span className="font-label text-light-on-surface">
              اعتماد: مدير إدارة شؤون أعضاء هيئة التدريس
            </span>
          </footer>
        </article>

        {/* Quick Administrative Actions Panel on Member Dossier (hidden in print) */}
        <section className="print:hidden grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
          {/* Status + Rank Promotion */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">
              إجراءات الحالة الوظيفية والترقية السريعة
            </h3>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="dossier-status-select" className="font-label text-label-md text-light-on-surface">
                الحالة الوظيفية الحالية
              </label>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  id="dossier-status-select"
                  value={dossierStatus}
                  onChange={(e) => setDossierStatus(e.target.value)}
                  className="flex-1 min-w-[210px]"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </SearchableSelect>
                <button
                  type="button"
                  disabled={!canOperate}
                  onClick={() => updateFacultyStatus(selectedProfile.id, dossierStatus)}
                  className="px-gutter-md py-gutter-xs min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  تحديث الحالة
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
              <label htmlFor="dossier-rank-select" className="font-label text-label-md text-light-on-surface">
                قرار الترقية الأكاديمية
              </label>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  id="dossier-rank-select"
                  value={dossierRank}
                  onChange={(e) =>
                    setDossierRank(e.target.value as FacultyMemberState['rank'])
                  }
                  className="flex-1 min-w-[210px]"
                >
                  <option value="أستاذ مساعد">أستاذ مساعد</option>
                  <option value="أستاذ مشارك">أستاذ مشارك</option>
                  <option value="أستاذ">أستاذ</option>
                </SearchableSelect>
                <button
                  type="button"
                  disabled={!canOperate || dossierRank === selectedProfile.rank}
                  onClick={() => promoteFacultyMember(selectedProfile.id, dossierRank)}
                  className="px-gutter-md py-gutter-xs min-h-[42px] rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  اعتماد الترقية
                </button>
              </div>
            </div>

            {selectedProfile.typeKey === 'collaborator' && (
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  تجديد العقد الفصلي للمتعاون للفصل القادم ({renewalTerm})
                </span>
                <button
                  type="button"
                  disabled={!canOperate}
                  onClick={() => renewCollaboratorContract(selectedProfile.id, renewalTerm)}
                  className="px-gutter-md py-gutter-xs min-h-[40px] rounded bg-success text-white hover:opacity-90 disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  تجديد العقد الفصلي
                </button>
              </div>
            )}
          </article>

          {/* School Transfer + Committee Assignment */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">
              نقل التنسيب وإسناد اللجان والتكليفات
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="dossier-school-select" className="font-label text-label-md text-light-on-surface">
                  المدرسة العلمية
                </label>
                <SearchableSelect
                  id="dossier-school-select"
                  value={dossierSchool}
                  onChange={(e) => setDossierSchool(e.target.value)}
                >
                  {ACADEMY_SCHOOLS.map((school) => (
                    <option key={school} value={school}>
                      {school}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="dossier-dept-input" className="font-label text-label-md text-light-on-surface">
                  القسم العلمي المستهدف
                </label>
                <input
                  id="dossier-dept-input"
                  type="text"
                  value={dossierDepartment}
                  onChange={(e) => setDossierDepartment(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canOperate}
                onClick={() =>
                  transferFacultySchool(selectedProfile.id, dossierSchool, dossierDepartment)
                }
                className="px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
              >
                حفظ نقل التنسيب
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
              <span className="font-label text-label-md text-light-on-surface">
                التكليفات المسجلة: <span className="font-body text-light-on-surface-variant">{selectedProfile.adminAssignments}</span>
              </span>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <SearchableSelect
                  aria-label="نوع التكليف أو اللجنة"
                  value={dossierAssignment}
                  onChange={(e) => setDossierAssignment(e.target.value)}
                  className="flex-1 min-w-[200px]"
                >
                  {ASSIGNMENT_TEMPLATES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SearchableSelect>
                <input
                  type="text"
                  placeholder="تفاصيل إضافية (اختياري)"
                  value={dossierAssignmentNote}
                  onChange={(e) => setDossierAssignmentNote(e.target.value)}
                  className="flex-1 min-w-[160px] rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-sm text-light-on-surface"
                />
                <button
                  type="button"
                  disabled={!canOperate}
                  onClick={() => {
                    const label = dossierAssignmentNote.trim()
                      ? `${dossierAssignment} (${dossierAssignmentNote.trim()})`
                      : dossierAssignment;
                    if (addFacultyAssignment(selectedProfile.id, label)) {
                      setDossierAssignmentNote('');
                    }
                  }}
                  className="px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  إسناد التكليف
                </button>
              </div>
            </div>
          </article>

          {/* Dedicated Administrative / Leadership Position Assignment Card */}
          <article className="xl:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-xs">
              <div>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  إصدار أو تحديث التكليف الإداري القيادي
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تعيين أو تعديل مهام مديري الإدارات والمكاتب والمراكز ورؤساء الأقسام العلمية ووكلاء الشؤون العلمية وتوثيق قرار التكليف وتاريخ المباشرة.
                </p>
              </div>
              <Badge variant={selectedProfile.adminRoleCategory !== 'none' ? 'warning' : 'secondary'}>
                {ADMIN_ROLE_CATEGORY_LABELS[selectedProfile.adminRoleCategory]}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm items-end">
              <div className="flex flex-col gap-1">
                <label htmlFor="dossier-admin-role" className="font-label text-label-sm text-light-on-surface">
                  فئة التكليف القيادي
                </label>
                <SearchableSelect
                  id="dossier-admin-role"
                  value={dossierAdminRoleCategory}
                  onChange={(e) => {
                    const val = e.target.value as AdminRoleCategory;
                    setDossierAdminRoleCategory(val);
                    if (val === 'none') {
                      setDossierAdminPositionTitle('');
                      setDossierAdminAssignmentDecree('');
                      setDossierAdminAssignmentStartDate('');
                    }
                  }}
                >
                  <option value="none">{ADMIN_ROLE_CATEGORY_LABELS.none}</option>
                  <option value="vice_dean_academic">{ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic}</option>
                  <option value="dept_head">{ADMIN_ROLE_CATEGORY_LABELS.dept_head}</option>
                  <option value="admin_director">{ADMIN_ROLE_CATEGORY_LABELS.admin_director}</option>
                  <option value="office_director">{ADMIN_ROLE_CATEGORY_LABELS.office_director}</option>
                  <option value="center_director">{ADMIN_ROLE_CATEGORY_LABELS.center_director}</option>
                </SearchableSelect>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="dossier-admin-title" className="font-label text-label-sm text-light-on-surface">
                  المسمى الإداري / الجهة المكلف بها
                </label>
                <input
                  id="dossier-admin-title"
                  type="text"
                  disabled={dossierAdminRoleCategory === 'none'}
                  placeholder="مثال: رئيس قسم هندسة البرمجيات"
                  value={dossierAdminPositionTitle}
                  onChange={(e) => setDossierAdminPositionTitle(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md text-light-on-surface"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="dossier-admin-decree" className="font-label text-label-sm text-light-on-surface">
                  قرار التكليف الإداري
                </label>
                <input
                  id="dossier-admin-decree"
                  type="text"
                  disabled={dossierAdminRoleCategory === 'none'}
                  placeholder="مثال: قرار تكليف 48 / 2026"
                  value={dossierAdminAssignmentDecree}
                  onChange={(e) => setDossierAdminAssignmentDecree(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md text-light-on-surface"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="dossier-admin-date" className="font-label text-label-sm text-light-on-surface">
                  تاريخ مباشرة التكليف
                </label>
                <div className="flex items-center gap-gutter-xs">
                  <input
                    id="dossier-admin-date"
                    type="date"
                    disabled={dossierAdminRoleCategory === 'none'}
                    value={dossierAdminAssignmentStartDate}
                    onChange={(e) => setDossierAdminAssignmentStartDate(e.target.value)}
                    className="flex-1 min-w-0 rounded border border-light-outline-variant bg-light-surface-container-lowest disabled:opacity-55 px-gutter-sm py-2 text-body-md font-mono text-light-on-surface"
                  />
                  <button
                    type="button"
                    disabled={!canOperate}
                    onClick={() => {
                      const nextTitle =
                        dossierAdminRoleCategory === 'none'
                          ? ''
                          : dossierAdminPositionTitle.trim() ||
                            ADMIN_ROLE_CATEGORY_LABELS[dossierAdminRoleCategory];
                      const nextDecree =
                        dossierAdminRoleCategory === 'none'
                          ? ''
                          : dossierAdminAssignmentDecree.trim();
                      const nextStartDate =
                        dossierAdminRoleCategory === 'none'
                          ? ''
                          : dossierAdminAssignmentStartDate.trim();
                      const ok = updateFacultyMemberProfile(selectedProfile.id, {
                        adminRoleCategory: dossierAdminRoleCategory,
                        adminPositionTitle: nextTitle,
                        adminAssignmentDecree: nextDecree,
                        adminAssignmentStartDate: nextStartDate,
                      });
                      if (ok) {
                        setEditAdminRoleCategory(dossierAdminRoleCategory);
                        setEditAdminPositionTitle(nextTitle);
                        setEditAdminAssignmentDecree(nextDecree);
                        setEditAdminAssignmentStartDate(nextStartDate);
                      }
                    }}
                    className="px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    حفظ التكليف القيادي
                  </button>
                </div>
              </div>
            </div>
          </article>
        </section>
      </PortalLayout>
    );
  }

  // --- Main Faculty Affairs Administration Portal ---
  return (
    <PortalLayout
      role={effectiveRole}
      title="إدارة شؤون أعضاء هيئة التدريس"
      subtitle="البوابة التنفيذية المركزية لملفات القارّين والمتعاونين، العقود الفصلية، الترقيات، التفرغ العلمي، وتوزيع الأعباء عبر المدارس العلمية"
    >
      <div className="print:hidden">
        <RoleDirectorCue
          role={PortalRole.FacultyAffairs}
          activeEpisodeLabel="إدارة الكادر الأكاديمي والملفات الوظيفية (FAC-AFF-01)"
          actions={[
            {
              id: 'register-member',
              label: 'تسجيل وتنسيب عضو جديد',
              statusText: `${facultyMembers.length} عضو مسجل حالياً`,
              onClick: () => setRegisterPageOpen(true),
            },
            {
              id: 'classification-view',
              label: 'التصنيف حسب الدرجة والقسم والمدرسة',
              statusText: 'توزيع وإحصاء فوري للكادر',
              onClick: () => {
                setActiveTab('classification');
                scrollToWorkspace();
              },
            },
            {
              id: 'export-reports-cue',
              label: 'التقارير والإحصائيات (Excel / PDF)',
              statusText: 'تقارير شاملة قابلة للطباعة والتصدير',
              onClick: () => {
                setActiveTab('reports');
                scrollToWorkspace();
              },
            },
            {
              id: 'pending-decrees',
              label: 'ملفات الترقيات والتفرغ والتقاعد',
              statusText:
                pendingDecreesCount > 0
                  ? `${pendingDecreesCount} ملفات بانتظار البت`
                  : 'جميع المعاملات معتمدة',
              urgent: pendingDecreesCount > 0,
              done: pendingDecreesCount === 0,
              onClick: () => {
                setActiveTab('decrees');
                setDecreeFilter(pendingDecreesCount > 0 ? 'pending' : 'all');
                scrollToWorkspace();
              },
            },
          ]}
        />
      </div>

      {/* Interactive Executive KPI Cards */}
      <section
        aria-label="مؤشرات كادر هيئة التدريس"
        className="print:hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('directory');
            setTypeFilter('all');
            setSchoolFilter('all');
            scrollToWorkspace();
          }}
          className="text-right h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change"
        >
          <header className="w-full flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي أعضاء هيئة التدريس
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              groups
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {facultyMembers.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            عبر {ACADEMY_SCHOOLS.length} مدارس علمية بالأكاديمية
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('directory');
            setTypeFilter('permanent');
            scrollToWorkspace();
          }}
          className="text-right h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change"
        >
          <header className="w-full flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              أعضاء هيئة التدريس القارّون
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {permanentCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            اضغط لعرض كادر القارّين والترقيات
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('contracts');
            scrollToWorkspace();
          }}
          className="text-right h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change"
        >
          <header className="w-full flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المتعاونون والعقود الفصلية
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              contract_edit
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {collaboratorCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            متابعة وتجديد العقود الفصلية
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('decrees');
            setDecreeFilter(pendingDecreesCount > 0 ? 'pending' : 'all');
            scrollToWorkspace();
          }}
          className="text-right h-full bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change"
        >
          <header className="w-full flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              معاملات الترقية والتفرغ والتقاعد
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {pendingDecreesCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            بانتظار الاعتماد التنفيذي المركزي
          </p>
        </button>
      </section>

      {/* School Distribution Strip (Clickable Filter) */}
      <section
        aria-label="توزيع الكادر على المدارس العلمية"
        className="print:hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        {schoolBreakdown.map((sb) => {
          const isSelected = schoolFilter === sb.schoolName && activeTab === 'directory';
          return (
            <button
              key={sb.schoolName}
              type="button"
              onClick={() => {
                setActiveTab('directory');
                setSchoolFilter((prev) => (prev === sb.schoolName ? 'all' : sb.schoolName));
                setDepartmentFilter('all');
                setSpecializationFilter('all');
                scrollToWorkspace();
              }}
              className={`text-right rounded-md p-gutter-md border transition-colors duration-state-change flex flex-col gap-gutter-xs ${
                isSelected
                  ? 'bg-light-primary-container/15 border-light-primary'
                  : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
              }`}
            >
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface truncate">
                  {sb.schoolName}
                </span>
                <span className="font-mono text-label-lg text-light-primary tabular-nums shrink-0">
                  {sb.total}
                </span>
              </div>
              <div className="flex items-center justify-between font-body text-body-sm text-light-on-surface-variant tabular-nums">
                <span>قارّ: {sb.permanent}</span>
                <span>متعاون: {sb.collaborators}</span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Administrative Leadership Roles Quick-Filter Strip */}
      <section
        aria-label="المكلفون بمهام إدارية قيادية"
        className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              admin_panel_settings
            </span>
            <h2 className="font-headline text-title-md text-light-on-surface">
              أعضاء هيئة التدريس المكلفون بمهام إدارية وقيادية بالأكاديمية
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('directory');
              setAdminRoleFilter((prev) => (prev === 'assigned_only' ? 'all' : 'assigned_only'));
              scrollToWorkspace();
            }}
            className={`px-gutter-sm py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
              adminRoleFilter === 'assigned_only' && activeTab === 'directory'
                ? 'bg-light-primary text-light-on-primary'
                : 'border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:border-light-primary'
            }`}
          >
            عرض جميع المكلفين قيادياً ({adminAssignedCount})
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-sm">
          {adminRoleBreakdown.map((item) => {
            const isActive = adminRoleFilter === item.category && activeTab === 'directory';
            return (
              <button
                key={item.category}
                type="button"
                onClick={() => {
                  setActiveTab('directory');
                  setAdminRoleFilter((prev) => (prev === item.category ? 'all' : item.category));
                  scrollToWorkspace();
                }}
                className={`text-right rounded border p-gutter-sm flex items-center justify-between gap-gutter-xs transition-colors duration-state-change ${
                  isActive
                    ? 'bg-light-primary-container/15 border-light-primary'
                    : 'bg-light-surface-container-low border-light-outline-variant hover:border-light-primary'
                }`}
              >
                <span className="font-label text-label-sm text-light-on-surface truncate">
                  {item.label}
                </span>
                <span className="font-mono text-label-lg text-light-primary tabular-nums shrink-0">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Workspace Tabs & Panels */}
      <section ref={workspacePanelRef} className="flex flex-col gap-gutter-md">
        <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div role="tablist" aria-label="أقسام إدارة شؤون هيئة التدريس" className="flex items-center gap-gutter-lg overflow-x-auto">
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'directory'}
              onClick={() => setActiveTab('directory')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'directory'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              السجل الموحد والبحث
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'classification'}
              onClick={() => setActiveTab('classification')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'classification'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              التصنيف والتوزيع
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'contracts'}
              onClick={() => setActiveTab('contracts')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'contracts'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              العقود الفصلية ({collaboratorCount})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'decrees'}
              onClick={() => setActiveTab('decrees')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'decrees'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الترقيات والتفرغ ({pendingDecreesCount})
            </button>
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
              الأعباء واللجان
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'reports'}
              onClick={() => setActiveTab('reports')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'reports'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              التقارير والإحصائيات (Excel / PDF)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() =>
                handleExportExcel(
                  hasActiveFilters ? filteredFaculty : facultyMembers,
                  hasActiveFilters ? 'النتائج المصفّاة' : 'جميع أعضاء هيئة التدريس',
                )
              }
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                table_view
              </span>
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdfReport}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                picture_as_pdf
              </span>
              <span>PDF</span>
            </button>
            <button
              type="button"
              disabled={!canOperate}
              onClick={() => setRegisterPageOpen(true)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span>عضو جديد</span>
            </button>
          </div>
        </div>

        {/* Tab 1: Unified Directory */}
        {activeTab === 'directory' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-sm items-end">
                <div className="flex flex-col gap-1 lg:col-span-8">
                  <label htmlFor="fac-dir-search" className="font-label text-label-sm text-light-on-surface-variant">
                    بحث سريع في أعضاء هيئة التدريس (بالاسم، الرقم الأكاديمي، الرقم الوظيفي، القسم العلمي، أو التخصص الدقيق)
                  </label>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-on-surface-variant pointer-events-none absolute right-3"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      id="fac-dir-search"
                      type="search"
                      placeholder="ابحث بالاسم أو الرقم الأكاديمي (ACA-...) أو الرقم الوظيفي أو التخصص..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-lowest pr-10 pl-9 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح نص البحث"
                        className="absolute left-2 inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1 lg:col-span-4">
                  <label htmlFor="fac-search-scope" className="font-label text-label-sm text-light-on-surface-variant">
                    نطاق المطابقة
                  </label>
                  <SearchableSelect
                    id="fac-search-scope"
                    value={searchScope}
                    onChange={(e) => setSearchScope(e.target.value as FacultySearchScope)}
                    searchPlaceholder="اختر حقل البحث..."
                  >
                    <option value="all">بحث شامل (الاسم / الرقم الأكاديمي / القسم / التكليف)</option>
                    <option value="name">بالاسم والرقم الأكاديمي / الوظيفي فقط</option>
                    <option value="department">بالقسم العلمي فقط</option>
                    <option value="specialization">بالتخصص الدقيق فقط</option>
                    <option value="adminRole">بالتكليف الإداري والمنصب القيادي</option>
                  </SearchableSelect>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-sm items-end">
                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-school-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    المدرسة العلمية
                  </label>
                  <SearchableSelect
                    id="fac-school-filter"
                    value={schoolFilter}
                    onChange={(e) => {
                      setSchoolFilter(e.target.value);
                      setDepartmentFilter('all');
                      setSpecializationFilter('all');
                    }}
                    searchPlaceholder="ابحث باسم المدرسة العلمية..."
                  >
                    <option value="all">جميع المدارس</option>
                    {ACADEMY_SCHOOLS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-dept-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    القسم العلمي
                  </label>
                  <SearchableSelect
                    id="fac-dept-filter"
                    value={departmentFilter}
                    onChange={(e) => {
                      setDepartmentFilter(e.target.value);
                      setSpecializationFilter('all');
                    }}
                    searchPlaceholder="ابحث باسم القسم العلمي..."
                  >
                    <option value="all">جميع الأقسام ({departmentOptions.length})</option>
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-spec-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    التخصص الدقيق
                  </label>
                  <SearchableSelect
                    id="fac-spec-filter"
                    value={specializationFilter}
                    onChange={(e) => setSpecializationFilter(e.target.value)}
                    searchPlaceholder="ابحث بالتخصص الدقيق..."
                  >
                    <option value="all">جميع التخصصات ({specializationOptions.length})</option>
                    {specializationOptions.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-rank-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    الدرجة العلمية
                  </label>
                  <SearchableSelect
                    id="fac-rank-filter"
                    value={rankFilter}
                    onChange={(e) => setRankFilter(e.target.value)}
                  >
                    <option value="all">جميع الدرجات</option>
                    <option value="أستاذ">أستاذ</option>
                    <option value="أستاذ مشارك">أستاذ مشارك</option>
                    <option value="أستاذ مساعد">أستاذ مساعد</option>
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-type-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    نوع الكادر
                  </label>
                  <SearchableSelect
                    id="fac-type-filter"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(e.target.value as 'all' | 'permanent' | 'collaborator')
                    }
                  >
                    <option value="all">الكل (قارّ ومتعاون)</option>
                    <option value="permanent">القارّون فقط</option>
                    <option value="collaborator">المتعاونون فقط</option>
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="fac-admin-role-filter" className="font-label text-label-sm text-light-on-surface-variant">
                    التكليف الإداري القيادي
                  </label>
                  <SearchableSelect
                    id="fac-admin-role-filter"
                    value={adminRoleFilter}
                    onChange={(e) =>
                      setAdminRoleFilter(
                        e.target.value as 'all' | 'assigned_only' | AdminRoleCategory,
                      )
                    }
                  >
                    <option value="all">جميع التكليفات الإدارية</option>
                    <option value="assigned_only">
                      المكلفون بمهام قيادية فقط ({adminAssignedCount})
                    </option>
                    <option value="vice_dean_academic">{ADMIN_ROLE_CATEGORY_LABELS.vice_dean_academic}</option>
                    <option value="dept_head">{ADMIN_ROLE_CATEGORY_LABELS.dept_head}</option>
                    <option value="admin_director">{ADMIN_ROLE_CATEGORY_LABELS.admin_director}</option>
                    <option value="office_director">{ADMIN_ROLE_CATEGORY_LABELS.office_director}</option>
                    <option value="center_director">{ADMIN_ROLE_CATEGORY_LABELS.center_director}</option>
                    <option value="none">{ADMIN_ROLE_CATEGORY_LABELS.none}</option>
                  </SearchableSelect>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <p
                  aria-live="polite"
                  className="font-body text-body-sm text-light-on-surface-variant tabular-nums"
                >
                  عرض <strong className="text-light-on-surface font-label">{filteredFaculty.length}</strong> من أصل{' '}
                  <strong className="text-light-on-surface font-label">{facultyMembers.length}</strong> عضو هيئة تدريس
                  {searchQuery.trim() ? ` · مطابق لعبارة «${searchQuery.trim()}»` : ''}
                </p>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      filter_alt_off
                    </span>
                    <span>مسح البحث والتصفية</span>
                  </button>
                )}
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      العضو والرقم الأكاديمي والوظيفي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الصفة والدرجة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المدرسة، القسم، والتخصص الدقيق
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة الوظيفية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النصاب والإشراف
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الملف الموحد والتعديل
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredFaculty.map((row) => (
                    <tr key={row.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-label text-label-lg text-light-on-surface">{row.name}</span>
                          <div className="flex flex-wrap items-center gap-gutter-xs font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            <span className="text-light-primary">{row.academicId}</span>
                            <span aria-hidden="true">·</span>
                            <span>{row.id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={row.typeKey === 'permanent' ? 'success' : 'warning'}>
                              {row.type}
                            </Badge>
                            <span className="font-body text-body-sm text-light-on-surface">
                              {row.rank}
                            </span>
                          </div>
                          {row.adminRoleCategory !== 'none' && (
                            <div className="flex flex-col gap-0.5">
                              <span className="font-label text-label-sm text-light-primary">
                                {ADMIN_ROLE_CATEGORY_LABELS[row.adminRoleCategory]}
                              </span>
                              {row.adminPositionTitle && (
                                <span className="font-body text-body-sm text-light-on-surface-variant">
                                  {row.adminPositionTitle}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">{row.school}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {row.department} · {row.specialization}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge
                          variant={
                            row.status.includes('تقاعد')
                              ? 'error'
                              : row.status.includes('تفرغ') || row.status.includes('ترقية')
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {row.status}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        <div>{row.teachingLoad}</div>
                        <div>{row.supervisionLoad}</div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => openMemberDossier(row, false)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                          >
                            <span>فتح الملف الموحد</span>
                          </button>
                          {canOperate && (
                            <button
                              type="button"
                              onClick={() => openMemberDossier(row, true)}
                              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-sm whitespace-nowrap shrink-0"
                            >
                              <span>تعديل</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredFaculty.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-gutter-md py-gutter-xl text-center">
                        <div className="flex flex-col items-center gap-gutter-sm">
                          <span className="font-body text-body-md text-light-on-surface-variant">
                            لا توجد ملفات أعضاء هيئة تدريس مطابقة لمعايير البحث والتصفية الحالية.
                          </span>
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={resetAllFilters}
                              className="px-gutter-md py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-sm"
                            >
                              إعادة عرض جميع الأعضاء ({facultyMembers.length})
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Classification by Rank, Department, or School */}
        {activeTab === 'classification' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {(
                  [
                    { key: 'rank', label: 'حسب الدرجة العلمية', icon: 'military_tech' },
                    { key: 'department', label: 'حسب القسم العلمي', icon: 'account_tree' },
                    { key: 'school', label: 'حسب المدرسة العلمية', icon: 'domain' },
                    { key: 'adminRole', label: 'حسب التكليف الإداري والقيادي', icon: 'admin_panel_settings' },
                  ] as const
                ).map((dim) => (
                  <button
                    key={dim.key}
                    type="button"
                    onClick={() => {
                      setClassificationDim(dim.key);
                      setSelectedClassKey(null);
                    }}
                    className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[40px] rounded font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                      classificationDim === dim.key
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {dim.icon}
                    </span>
                    <span>{dim.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleExportExcel(
                      activeClassGroup ? activeClassGroup.members : facultyMembers,
                      activeClassGroup ? activeClassGroup.label : 'التصنيف',
                    )
                  }
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    table_view
                  </span>
                  <span>تصدير المجموعة Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdfReport}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    picture_as_pdf
                  </span>
                  <span>التقرير الإحصائي PDF</span>
                </button>
              </div>
            </div>

            {/* Interactive Classification Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-gutter-md">
              {classificationGroups.map((grp) => {
                const isActive = activeClassGroup?.key === grp.key;
                return (
                  <button
                    key={grp.key}
                    type="button"
                    onClick={() => setSelectedClassKey(grp.key)}
                    className={`text-right rounded-md p-gutter-md border transition-colors duration-state-change flex flex-col justify-between gap-gutter-sm ${
                      isActive
                        ? 'bg-light-primary-container/15 border-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-gutter-xs">
                      <span className="font-headline text-title-md text-light-on-surface">
                        {grp.label}
                      </span>
                      <span className="font-mono text-headline-sm text-light-primary tabular-nums shrink-0">
                        {grp.total}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      <span>قارّ: {grp.permanentCount} · متعاون: {grp.collaboratorCount}</span>
                      <span className="font-mono text-light-primary">{grp.percentage}%</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Members of Selected Classification Group */}
            {activeClassGroup && (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface">
                      أعضاء تصنيف: {activeClassGroup.label}
                    </h3>
                    <Badge variant="secondary">{activeClassGroup.total} عضو</Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetAllFilters();
                      if (classificationDim === 'rank') setRankFilter(activeClassGroup.label);
                      if (classificationDim === 'department')
                        setDepartmentFilter(activeClassGroup.label);
                      if (classificationDim === 'school') setSchoolFilter(activeClassGroup.label);
                      if (classificationDim === 'adminRole') {
                        const matchedCategory = (
                          Object.entries(ADMIN_ROLE_CATEGORY_LABELS).find(
                            ([, lbl]) => lbl === activeClassGroup.label,
                          )?.[0] || 'all'
                        ) as AdminRoleCategory | 'all';
                        setAdminRoleFilter(matchedCategory);
                      }
                      setActiveTab('directory');
                    }}
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    تطبيق في السجل الموحد
                  </button>
                </div>

                <div className="w-full overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          العضو والرقم الأكاديمي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الدرجة العلمية والصفة
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          المدرسة والقسم العلمي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          التخصص الدقيق
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الإجراء
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {activeClassGroup.members.map((row) => (
                        <tr key={row.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-light-on-surface">{row.name}</span>
                              <span className="font-mono text-body-sm text-light-primary tabular-nums">
                                {row.academicId} · {row.id}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant={row.typeKey === 'permanent' ? 'success' : 'warning'}>
                                  {row.type}
                                </Badge>
                                <span className="font-body text-body-sm text-light-on-surface">{row.rank}</span>
                              </div>
                              {row.adminRoleCategory !== 'none' && (
                                <span className="font-label text-label-sm text-light-primary">
                                  {ADMIN_ROLE_CATEGORY_LABELS[row.adminRoleCategory]}
                                  {row.adminPositionTitle ? ` · ${row.adminPositionTitle}` : ''}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                            <div>{row.school}</div>
                            <div className="text-light-on-surface-variant">{row.department}</div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {row.specialization}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <button
                              type="button"
                              onClick={() => openMemberDossier(row, false)}
                              className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                            >
                              عرض وتحديث الملف
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Collaborator Contracts */}
        {activeTab === 'contracts' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface">
                  فصل التجديد المستهدف:
                </span>
                <SearchableSelect
                  aria-label="فصل تجديد العقود"
                  value={renewalTerm}
                  onChange={(e) => setRenewalTerm(e.target.value)}
                  className="min-w-[180px]"
                >
                  <option value="خريف 2026">خريف 2026</option>
                  <option value="ربيع 2027">ربيع 2027</option>
                  <option value="صيف 2027">صيف 2027</option>
                </SearchableSelect>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                الحد الأقصى للمتعاون وفق اللائحة 501: 6 ساعات تدريس و3 رسائل إشراف
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {collaboratorsList.map((col) => {
                const renewedForTarget = col.status.includes(renewalTerm);
                return (
                  <article
                    key={col.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <h3 className="font-headline text-headline-sm text-light-on-surface truncate">
                          {col.name}
                        </h3>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {col.rank} · {col.school} — {col.department}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          التخصص الدقيق: {col.specialization}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {col.id} · {col.teachingLoad} · {col.supervisionLoad}
                        </span>
                      </div>
                      <Badge variant={renewedForTarget ? 'success' : 'warning'}>
                        {col.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                      <button
                        type="button"
                        onClick={() => openMemberDossier(col)}
                        className="px-gutter-sm py-1.5 rounded border border-light-outline-variant text-light-on-surface hover:border-light-primary font-label text-label-md whitespace-nowrap shrink-0"
                      >
                        عرض الملف الكامل
                      </button>
                      <button
                        type="button"
                        disabled={!canOperate || renewedForTarget}
                        onClick={() => renewCollaboratorContract(col.id, renewalTerm)}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-55 font-label text-label-md whitespace-nowrap shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {renewedForTarget ? 'check_circle' : 'autorenew'}
                        </span>
                        <span>
                          {renewedForTarget ? `مجدّد (${renewalTerm})` : `تجديد العقد (${renewalTerm})`}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Promotions, Sabbatical, Secondment & Retirement */}
        {activeTab === 'decrees' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <div className="flex items-center gap-gutter-xs">
                {(
                  [
                    { key: 'all', label: `الكل (${decreeItems.length})` },
                    { key: 'pending', label: `بانتظار البت (${pendingDecreesCount})` },
                    { key: 'approved', label: `المعتمدة (${decreeItems.length - pendingDecreesCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setDecreeFilter(item.key)}
                    className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                      decreeFilter === item.key
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                تُراجع توصية مجلس المدرسة قبل إصدار القرار التنفيذي المركزي
              </span>
            </div>

            <div className="grid grid-cols-1 gap-gutter-md">
              {filteredDecrees.map((dec) => (
                <article
                  key={dec.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <Badge variant={dec.approved ? 'success' : 'warning'}>
                        {dec.category}
                      </Badge>
                      <span className="font-headline text-headline-sm text-light-on-surface">
                        {dec.facultyName}
                      </span>
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        ({dec.facultyId})
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {dec.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm">
                      <span className="text-light-on-surface-variant">المدرسة: {dec.school}</span>
                      <span className="text-light-outline-variant" aria-hidden="true">·</span>
                      <span className={dec.schoolRecReady ? 'text-success' : 'text-warning'}>
                        {dec.schoolRecReady
                          ? 'توصية مجلس المدرسة مرفوعة'
                          : 'بانتظار توصية مجلس المدرسة / الرفع المباشر'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-gutter-sm shrink-0">
                    {dec.approved ? (
                      <Badge variant="success">قرار تنفيذي معتمد</Badge>
                    ) : (
                      <button
                        type="button"
                        disabled={!canOperate}
                        onClick={dec.onApprove}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          verified
                        </span>
                        <span>اعتماد القرار التنفيذي</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Teaching Load & Committees */}
        {activeTab === 'workload' && (
          <div className="flex flex-col gap-gutter-md">
            <form
              onSubmit={handleQuickWorkloadAssign}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md grid grid-cols-1 md:grid-cols-4 gap-gutter-sm items-end"
            >
              <div className="flex flex-col gap-1">
                <label htmlFor="wl-member" className="font-label text-label-sm text-light-on-surface-variant">
                  عضو هيئة التدريس
                </label>
                <SearchableSelect
                  id="wl-member"
                  value={workloadFacultyId}
                  onChange={(e) => setWorkloadFacultyId(e.target.value)}
                >
                  {facultyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.id})
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="wl-template" className="font-label text-label-sm text-light-on-surface-variant">
                  التكليف أو اللجنة
                </label>
                <SearchableSelect
                  id="wl-template"
                  value={workloadTemplate}
                  onChange={(e) => setWorkloadTemplate(e.target.value)}
                >
                  {ASSIGNMENT_TEMPLATES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="wl-note" className="font-label text-label-sm text-light-on-surface-variant">
                  وصف أو مقرر (اختياري)
                </label>
                <input
                  id="wl-note"
                  type="text"
                  placeholder="مثال: خريف 2026 / SE-602"
                  value={workloadNote}
                  onChange={(e) => setWorkloadNote(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-2 text-body-md text-light-on-surface"
                />
              </div>
              <button
                type="submit"
                disabled={!canOperate}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_task
                </span>
                <span>إصدار تكليف</span>
              </button>
            </form>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      العضو
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النصاب التدريسي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      عبء الإشراف (501)
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التكليفات واللجان
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      حالة التوازن (حد 4)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredWorkloadMembers.map((row) => {
                    const count = parseCommitteeCount(row.adminAssignments);
                    return (
                      <tr key={row.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <button
                            type="button"
                            onClick={() => openMemberDossier(row)}
                            className="text-right hover:underline font-label text-label-md text-light-primary"
                          >
                            {row.name}
                          </button>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            {row.school} · {row.department} · {row.specialization} · <span className="font-mono tabular-nums">{row.id}</span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface tabular-nums">
                          {row.teachingLoad}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface tabular-nums">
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
                          <Badge variant={count >= 4 ? 'warning' : 'success'}>
                            {count} / 4 لجان
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredWorkloadMembers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                        لا توجد سجلات مطابقة لمعايير البحث والتصفية الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 6: Reports & Statistics (Excel / CSV / PDF) */}
        {activeTab === 'reports' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Report Scope & Export Controls (hidden on print) */}
            <div className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">نطاق التقرير:</span>
                <button
                  type="button"
                  onClick={() => setReportScope('all')}
                  className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                    reportScope === 'all'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  كامل الكادر ({facultyMembers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReportScope('filtered')}
                  className={`px-gutter-md py-1.5 rounded font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                    reportScope === 'filtered'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  نتائج التصفية الحالية ({filteredFaculty.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() =>
                    handleExportExcel(
                      reportMembers,
                      reportScope === 'filtered' ? 'نتائج التصفية الحالية' : 'جميع أعضاء هيئة التدريس',
                    )
                  }
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[42px] rounded bg-success text-white hover:opacity-90 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    table_view
                  </span>
                  <span>تصدير Excel (.xls)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportCsv(reportMembers)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[42px] rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    csv
                  </span>
                  <span>تصدير CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[42px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    picture_as_pdf
                  </span>
                  <span>طباعة / حفظ PDF</span>
                </button>
              </div>
            </div>

            {/* Printable A4 Statistical & Roster Report Sheet */}
            <article className="print-a4-sheet bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
              <header className="flex flex-wrap items-center justify-between gap-gutter-md border-b-2 border-light-primary pb-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <AcademyLogo sizeClass="w-12 h-12" />
                  <div className="flex flex-col">
                    <span className="font-headline text-title-lg text-light-primary">
                      الأكاديمية الليبية للدراسات العليا
                    </span>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      التقرير الإحصائي والسجل الموحد لأعضاء هيئة التدريس
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      إدارة شؤون أعضاء هيئة التدريس —{' '}
                      {reportScope === 'filtered' ? 'نطاق مخصّص وفق التصفية الحالية' : 'شامل جميع المدارس العلمية'}
                    </span>
                  </div>
                </div>
                <div className="text-left font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  <div>تاريخ الإصدار: {new Date().toISOString().slice(0, 10)}</div>
                  <div>إجمالي المشمولين: {reportStats.total}</div>
                  <div>قارّ: {reportStats.permanentCount} | متعاون: {reportStats.collaboratorCount}</div>
                </div>
              </header>

              {/* Executive Totals Row */}
              <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div className="border border-light-outline-variant rounded-md p-gutter-md bg-light-surface-container-low flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface-variant">إجمالي أعضاء هيئة التدريس</span>
                  <strong className="font-mono text-headline-md text-light-primary tabular-nums">{reportStats.total}</strong>
                </div>
                <div className="border border-light-outline-variant rounded-md p-gutter-md bg-light-surface-container-low flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface-variant">الأعضاء القارّون</span>
                  <strong className="font-mono text-headline-md text-success tabular-nums">{reportStats.permanentCount}</strong>
                </div>
                <div className="border border-light-outline-variant rounded-md p-gutter-md bg-light-surface-container-low flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface-variant">الأعضاء المتعاونون</span>
                  <strong className="font-mono text-headline-md text-light-on-surface tabular-nums">{reportStats.collaboratorCount}</strong>
                </div>
                <div className="border border-light-outline-variant rounded-md p-gutter-md bg-light-surface-container-low flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface-variant">المكلفون بمهام إدارية قيادية</span>
                  <strong className="font-mono text-headline-md text-light-primary tabular-nums">{reportStats.adminAssignedCount}</strong>
                </div>
              </div>

              {/* 4 Statistical Classification Summary Tables */}
              <section className="print-avoid-break grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
                {(
                  [
                    { title: 'أولاً: حسب الدرجة العلمية', rows: reportStats.byRank },
                    { title: 'ثانياً: حسب المدرسة العلمية', rows: reportStats.bySchool },
                    { title: 'ثالثاً: حسب القسم العلمي', rows: reportStats.byDepartment },
                    { title: 'رابعاً: حسب التكليف الإداري والقيادي', rows: reportStats.byAdminRole },
                  ] as const
                ).map((block) => (
                  <div
                    key={block.title}
                    className="border border-light-outline-variant rounded-md overflow-hidden"
                  >
                    <header className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-md py-gutter-xs font-headline text-label-lg text-light-primary">
                      {block.title}
                    </header>
                    <table className="w-full text-right border-collapse">
                      <thead className="border-b border-light-outline-variant bg-light-surface-container-lowest">
                        <tr>
                          <th scope="col" className="px-gutter-sm py-1.5 font-label text-label-sm text-light-on-surface-variant">
                            التصنيف
                          </th>
                          <th scope="col" className="px-gutter-sm py-1.5 font-label text-label-sm text-light-on-surface-variant">
                            العدد
                          </th>
                          <th scope="col" className="px-gutter-sm py-1.5 font-label text-label-sm text-light-on-surface-variant">
                            النسبة
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {block.rows.map((item) => (
                          <tr key={item.key}>
                            <td className="px-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface">
                              {item.label}
                            </td>
                            <td className="px-gutter-sm py-1.5 font-mono text-body-sm text-light-on-surface tabular-nums">
                              {item.total}
                            </td>
                            <td className="px-gutter-sm py-1.5 font-mono text-body-sm text-light-primary tabular-nums">
                              {item.percentage}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </section>

              {/* Comprehensive Roster Table */}
              <section className="flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  خامساً: كشف البيانات الأكاديمية والإدارية التفصيلي ({reportMembers.length} عضو)
                </h3>
                <div className="w-full overflow-x-auto border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant">
                          الرقم الأكاديمي / الوظيفي
                        </th>
                        <th scope="col" className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant">
                          الاسم والدرجة
                        </th>
                        <th scope="col" className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant">
                          المدرسة والقسم والتخصص
                        </th>
                        <th scope="col" className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant">
                          المؤهل والتعيين
                        </th>
                        <th scope="col" className="px-gutter-sm py-2 font-label text-label-sm text-light-on-surface-variant">
                          الحالة والتكليف القيادي والأعباء
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {reportMembers.map((m) => (
                        <tr key={m.id}>
                          <td className="px-gutter-sm py-2 font-mono text-body-sm tabular-nums">
                            <div className="text-light-primary">{m.academicId}</div>
                            <div className="text-light-on-surface-variant">{m.id}</div>
                          </td>
                          <td className="px-gutter-sm py-2">
                            <div className="font-label text-label-md text-light-on-surface">{m.name}</div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {m.rank} · {m.type}
                            </div>
                          </td>
                          <td className="px-gutter-sm py-2 font-body text-body-sm">
                            <div className="text-light-on-surface">{m.school} — {m.department}</div>
                            <div className="text-light-on-surface-variant">{m.specialization}</div>
                          </td>
                          <td className="px-gutter-sm py-2 font-body text-body-sm text-light-on-surface-variant">
                            <div>{m.qualification || '—'}</div>
                            <div className="font-mono tabular-nums">{m.appointmentDate || '—'}</div>
                          </td>
                          <td className="px-gutter-sm py-2 font-body text-body-sm">
                            <div className="text-light-on-surface">{m.status}</div>
                            {m.adminRoleCategory !== 'none' && (
                              <div className="font-label text-label-sm text-light-primary">
                                {ADMIN_ROLE_CATEGORY_LABELS[m.adminRoleCategory]}
                                {m.adminPositionTitle ? `: ${m.adminPositionTitle}` : ''}
                                {m.adminAssignmentDecree ? ` (${m.adminAssignmentDecree})` : ''}
                              </div>
                            )}
                            <div className="font-mono text-light-on-surface-variant tabular-nums">
                              {m.teachingLoad} · {m.supervisionLoad}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant text-body-sm text-light-on-surface-variant">
                <span>تم إعداد التقرير آلياً عبر منظومة شؤون أعضاء هيئة التدريس</span>
                <span className="font-label text-light-on-surface">
                  اعتماد: مدير إدارة شؤون أعضاء هيئة التدريس — الأكاديمية الليبية للدراسات العليا
                </span>
              </footer>
            </article>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
