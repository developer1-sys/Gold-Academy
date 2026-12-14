import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import {
  RBAC_GATES,
  SYSTEM_PLAYERS,
  auditRbacMatrixConflicts,
  checkRbacGateConflict,
} from '../data/lifecycleGovernance';
import { PortalRole, ScreenId } from '../types/portal';

const ROLE_LABELS: Record<PortalRole, string> = {
  [PortalRole.Student]: 'طالب دراسات عليا',
  [PortalRole.Professor]: 'أستاذ مقرر ومرشد',
  [PortalRole.Supervisor]: 'مشرف علمي معتمد',
  [PortalRole.Coordinator]: 'منسق برنامج علمي',
  [PortalRole.Department]: 'رئيس قسم علمي',
  [PortalRole.School]: 'عميد / مجلس المدرسة',
  [PortalRole.Registrar]: 'مكتب المسجل العام',
  [PortalRole.StudyExams]: 'الدراسة والامتحانات',
  [PortalRole.Finance]: 'مكتب الشؤون المالية',
  [PortalRole.FacultyAffairs]: 'إدارة شؤون هيئة التدريس',
  [PortalRole.QualityAssurance]: 'مكتب الجودة وتقييم الأداء',
  [PortalRole.Leadership]: 'القيادة العليا والشؤون العلمية',
  [PortalRole.Admin]: 'إدارة النظم والدعم',
};

export function UsersPermissionsAudit() {
  const {
    auditEntries,
    systemUsers,
    addSystemUser,
    toggleSystemUserActive,
    updateSystemUserRole,
    rbacMatrix,
    toggleRbacGate,
    resetRbacMatrix,
    saveRbacMatrix,
    navigate,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'audit'>('users');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PortalRole>('all');

  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState('all');

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserDept, setNewUserDept] = useState('مكتب المسجل العام');
  const [newUserRole, setNewUserRole] = useState<PortalRole>(PortalRole.Registrar);

  const filteredUsers = systemUsers.filter((u) => {
    const matchesSearch =
      userSearch.trim() === '' ||
      u.name.includes(userSearch.trim()) ||
      u.id.toLowerCase().includes(userSearch.trim().toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.trim().toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const filteredAudit = auditEntries.filter((l) => {
    const matchesSearch =
      auditSearch.trim() === '' ||
      l.actor.includes(auditSearch.trim()) ||
      l.detail.includes(auditSearch.trim());
    const matchesType = auditTypeFilter === 'all' || l.type === auditTypeFilter;
    return matchesSearch && matchesType;
  });

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim()) return;
    const created = addSystemUser({
      name: newUserName.trim(),
      email: newUserEmail.trim() || `user-${systemUsers.length + 1}@academy.edu.ly`,
      role: newUserRole,
      department: newUserDept.trim() || ROLE_LABELS[newUserRole],
    });
    if (created) {
      setAddUserOpen(false);
      setNewUserName('');
      setNewUserEmail('');
    }
  };

  return (
    <PortalLayout
      role={PortalRole.Admin}
      title="إدارة المستخدمين والصلاحيات وسجل التدقيق"
      subtitle="التحكم السحابي في حسابات البوابة الموحدة، تخصيص مصفوفة الصلاحيات (RBAC)، ومراقبة سجل الحركات غير القابل للتعديل"
    >
      <RoleDirectorCue
        role={PortalRole.Admin}
        activeEpisodeLabel={`الحلقة 1: تهيئة المسرح، توزيع الأدوار (${SYSTEM_PLAYERS.length} أدوار)، وضبط حواجز RBAC`}
        actions={[
          {
            id: 'adm_users',
            label: 'إدارة حسابات اللاعبين',
            statusText: `${systemUsers.filter((u) => u.active).length}/${systemUsers.length} حساب نشط بالجدول`,
            onClick: () => setActiveTab('users'),
          },
          {
            id: 'adm_rbac',
            label: `مصفوفة الحواجز (${SYSTEM_PLAYERS.length} أدوار)`,
            statusText: `${RBAC_GATES.length} بوابات تحكم تنفيذية`,
            onClick: () => setActiveTab('roles'),
          },
          {
            id: 'adm_audit',
            label: 'سجل الحركات والتدقيق',
            statusText: `${auditEntries.length} حركة موثقة زمنياً`,
            onClick: () => setActiveTab('audit'),
          },
          {
            id: 'adm_lifecycle',
            label: 'المحرك الأكاديمي ودورة الحياة',
            statusText: 'تعديل العتبات والإنذارات المسموح بها والشروط الإضافية',
            onClick: () => navigate(ScreenId.SystemLifecycleGovernance),
          },
        ]}
      />

      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">الحسابات النشطة</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              manage_accounts
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {systemUsers.filter((u) => u.active).length} / {systemUsers.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            الحسابات الإدارية والأكاديمية المفعّلة
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">الأدوار والصلاحيات</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {SYSTEM_PLAYERS.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">أدوار وظيفية مفصولة بالكامل</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">حركات التدقيق الموثقة</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              history
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {auditEntries.length}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">سجل غير قابل للتعديل أو الحذف</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">بوابات الحماية</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              security
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">{RBAC_GATES.length}</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">بوابة تحكم تنفيذية سحابية</p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام إدارة المستخدمين والتدقيق"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'users'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            إدارة المستخدمين
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'roles'}
            onClick={() => setActiveTab('roles')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'roles'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            مصفوفة الصلاحيات (RBAC)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'audit'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            سجل الحركات والتدقيق (Audit Log)
          </button>
        </div>

        {/* Panel 1: Users */}
        {activeTab === 'users' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-gutter-md">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-sm w-full sm:w-auto">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو المعرّف أو البريد..."
                  aria-label="بحث في حسابات المستخدمين"
                  className="w-full sm:w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
                <SearchableSelect
                  aria-label="تصفية حسب الدور"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | PortalRole)}
                  searchPlaceholder="ابحث في الأدوار الوظيفية..."
                  className="w-full sm:w-auto sm:min-w-[210px]"
                >
                  <option value="all">جميع الأدوار ({SYSTEM_PLAYERS.length})</option>
                  {SYSTEM_PLAYERS.map((p) => (
                    <option key={p.role} value={p.role}>
                      {ROLE_LABELS[p.role]}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <button
                type="button"
                onClick={() => setAddUserOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  person_add
                </span>
                <span className="font-label text-label-lg">إضافة مستخدم</span>
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المعرّف
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المستخدم والبريد
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الدور الوظيفي المعيّن
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      آخر دخول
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
                  {filteredUsers.map((u) => {
                    const activeAdminCount = systemUsers.filter(
                      (x) => x.active && x.role === PortalRole.Admin,
                    ).length;
                    const isProtectedAdmin =
                      u.id === 'SYS-ADM-01' ||
                      (u.role === PortalRole.Admin && u.active && activeAdminCount <= 1);
                    return (
                    <tr key={u.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {u.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">{u.name}</span>
                          <span className="font-mono text-body-sm text-light-on-surface-variant">
                            {u.email}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <SearchableSelect
                          aria-label={`الدور الوظيفي للحساب ${u.name}`}
                          value={u.role}
                          disabled={isProtectedAdmin}
                          onChange={(e) => updateSystemUserRole(u.id, e.target.value as PortalRole)}
                          searchPlaceholder="تغيير الدور..."
                          className="min-w-[190px]"
                        >
                          {SYSTEM_PLAYERS.map((p) => (
                            <option key={p.role} value={p.role}>
                              {ROLE_LABELS[p.role]}
                            </option>
                          ))}
                        </SearchableSelect>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        {u.lastLogin}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={u.active ? 'success' : 'error'}>
                          {u.active ? 'نشط' : 'موقوف مؤقتاً'}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <button
                          type="button"
                          disabled={isProtectedAdmin && u.active}
                          title={
                            isProtectedAdmin && u.active
                              ? 'حساب مدير النظم الأساسي محمي ضد التعطيل التلقائي'
                              : undefined
                          }
                          onClick={() => toggleSystemUserActive(u.id)}
                          className="font-label text-label-md text-light-primary hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
                        >
                          {u.active ? 'إيقاف مؤقت' : 'إعادة تفعيل'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Role Permissions Matrix */}
        {activeTab === 'roles' && (() => {
          const sodViolations = auditRbacMatrixConflicts(rbacMatrix);
          return (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-1">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  مصفوفة الصلاحيات التنفيذية الموحدة لـ {SYSTEM_PLAYERS.length} أدوار عبر بوابات اللائحة 501 (متزامنة وسحابية).
                </p>
                <div className="flex items-center gap-gutter-xs">
                  <Badge variant={sodViolations.length === 0 ? 'success' : 'error'}>
                    {sodViolations.length === 0
                      ? 'فحص فصل المهام (SoD): 0 تعارضات'
                      : `تنبيه SoD: ${sodViolations.length} تعارض صلاحيات`}
                  </Badge>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.SystemLifecycleGovernance)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                >
                  عرض دورة الحياة الكاملة
                </button>
                <button
                  type="button"
                  onClick={resetRbacMatrix}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                >
                  استعادة الافتراضي
                </button>
                <button
                  type="button"
                  onClick={() => void saveRbacMatrix()}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap"
                >
                  حفظ واعتماد المصفوفة سحابياً
                </button>
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      البوابة التنفيذية / الحلقة
                    </th>
                    {SYSTEM_PLAYERS.map((player) => (
                      <th
                        key={player.role}
                        scope="col"
                        className="px-gutter-sm py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-center whitespace-nowrap"
                      >
                        <span className="block">{player.actorCode}</span>
                        <span className="font-body text-body-sm text-light-on-surface">
                          {ROLE_LABELS[player.role]}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {RBAC_GATES.map((gate) => (
                    <tr key={gate.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface block">
                          {gate.label}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          الحلقة {gate.actNumber} · {gate.regulationRef}
                        </span>
                      </td>
                      {SYSTEM_PLAYERS.map((player) => {
                        const isLockedAdmin = player.role === PortalRole.Admin;
                        const isAdminOnlyGate = gate.id === 'rbac_audit_admin';
                        const checked = Boolean(rbacMatrix[player.role]?.[gate.id]);
                        const sodConflict = !checked
                          ? checkRbacGateConflict(rbacMatrix, player.role, gate.id, true)
                          : { conflict: false };
                        const isBlocked = isLockedAdmin || isAdminOnlyGate || sodConflict.conflict;
                        return (
                          <td key={player.role} className="px-gutter-sm py-gutter-sm text-center">
                            <input
                              type="checkbox"
                              aria-label={`${gate.label} - ${player.actorCode}`}
                              checked={checked}
                              disabled={isBlocked}
                              title={
                                isLockedAdmin
                                  ? 'مدير النظم مقيد بحوكمة النظام والرقابة وفق مبدأ الفصل بين المهام (SoD)'
                                  : isAdminOnlyGate
                                    ? 'بوابة الحوكمة والتدقيق محصورة بإدارة النظم'
                                    : sodConflict.conflict
                                      ? sodConflict.reason
                                      : undefined
                              }
                              onChange={() => toggleRbacGate(player.role, gate.id)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          );
        })()}

        {/* Panel 3: Audit Log */}
        {activeTab === 'audit' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-sm">
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="ابحث في سجل الحركات..."
                aria-label="بحث في سجل التدقيق"
                className="w-full sm:w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
              />
              <SearchableSelect
                aria-label="نوع الحركة"
                value={auditTypeFilter}
                onChange={(e) => setAuditTypeFilter(e.target.value)}
                searchPlaceholder="ابحث في نوع الحركة..."
                className="w-full sm:w-auto sm:min-w-[170px]"
              >
                <option value="all">جميع الحركات</option>
                <option value="اعتماد">اعتماد</option>
                <option value="تعديل">تعديل</option>
                <option value="صلاحية">صلاحية</option>
              </SearchableSelect>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التاريخ والوقت
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المنفّذ
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      النوع
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التفاصيل
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums whitespace-nowrap">
                        {entry.timestamp}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                        {entry.actor}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge
                          variant={
                            entry.type === 'اعتماد'
                              ? 'success'
                              : entry.type === 'صلاحية'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {entry.type}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface">
                        {entry.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Add User Modal */}
      <Modal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        title="إضافة مستخدم جديد للمنظومة"
      >
        <form onSubmit={handleAddUser} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="new-user-name" className="font-label text-label-md">
              الاسم الكامل
            </label>
            <input
              id="new-user-name"
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="مثال: أ. حنان علي الفيتوري"
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="new-user-email" className="font-label text-label-md">
              البريد الجامعي
            </label>
            <input
              id="new-user-email"
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="user@academy.edu.ly"
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="new-user-dept" className="font-label text-label-md">
              الإدارة / القسم العلمي
            </label>
            <input
              id="new-user-dept"
              type="text"
              value={newUserDept}
              onChange={(e) => setNewUserDept(e.target.value)}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="new-user-role" className="font-label text-label-md">
              الدور الوظيفي
            </label>
            <SearchableSelect
              id="new-user-role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as PortalRole)}
              searchPlaceholder="ابحث عن الدور الوظيفي..."
              className="w-full"
            >
              {SYSTEM_PLAYERS.map((p) => (
                <option key={p.role} value={p.role}>
                  {ROLE_LABELS[p.role]}
                </option>
              ))}
            </SearchableSelect>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setAddUserOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              إنشاء الحساب
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
