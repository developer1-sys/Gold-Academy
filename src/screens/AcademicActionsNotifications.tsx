import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { AcademicActionState, AcademicActionSubType, PortalRole } from '../types/portal';
import { calculateOfficialGpa, GPA_INTEGRITY_POLICY } from '../utils/gpaCalculator';

const PARTIAL_COURSE_OPTIONS = [
  { code: 'SE-612', label: 'SE-612 — هندسة المتطلبات المتقدمة' },
  { code: 'SE-624', label: 'SE-624 — معمارية النظم الموزعة' },
  { code: 'SE-630', label: 'SE-630 — أمن البرمجيات والتدقيق' },
  { code: 'SE-642', label: 'SE-642 — إدارة مشاريع البرمجيات الرشيقة' },
];

function getStatusBadgeVariant(
  status: AcademicActionState['status'],
): 'success' | 'warning' | 'error' | 'secondary' {
  if (status === 'approved' || status === 'submitted') return 'success';
  if (status === 'rejected') return 'error';
  if (status === 'under_review') return 'secondary';
  return 'warning';
}

export function AcademicActionsNotifications() {
  const {
    academicActions,
    submitAcademicAction,
    studentInboxMessages,
    markStudentMessageRead,
    markAllStudentMessagesRead,
    transcript,
    academicEngineConfig,
    showToast,
  } = usePortal();
  const gpaSummary = calculateOfficialGpa(transcript);
  const numericGpa = Number.parseFloat(gpaSummary.gpa) || 0;
  const isBelowWarningGpa = numericGpa > 0 && numericGpa < academicEngineConfig.warningGpaThreshold;
  const [activeTab, setActiveTab] = useState<'warnings' | 'withdrawal' | 'freeze' | 'messages'>(
    'warnings',
  );

  const studentActions = academicActions.filter(
    (a) => !a.studentId || a.studentId === 'LA-2025-1042',
  );
  const se504IcAction = studentActions.find(
    (a) => a.category === 'ic_exam' && (a.courseCode === 'SE-504' || a.title.includes('SE-504')),
  );

  const [wdrModalOpen, setWdrModalOpen] = useState(false);
  const [wdrType, setWdrType] = useState('انسحاب جزئي من مقرر');
  const [wdrCourseCode, setWdrCourseCode] = useState('SE-624');
  const [wdrReason, setWdrReason] = useState('');

  const [frzModalOpen, setFrzModalOpen] = useState(false);
  const [frzType, setFrzType] = useState('طلب إيقاف قيد مؤقت (المادة 18)');
  const [frzReason, setFrzReason] = useState('');

  const withdrawals = studentActions.filter((a) => a.category === 'withdrawal');
  const freezes = studentActions.filter((a) => a.category === 'freeze');
  const studentMessages = studentInboxMessages.filter(
    (m) => !m.studentId || m.studentId === 'LA-2025-1042',
  );
  const unreadCount = studentMessages.filter((m) => m.unread).length;
  const totalTxCount = withdrawals.length + freezes.length;

  const handleSubmitWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    const isPartial = wdrType === 'انسحاب جزئي من مقرر';
    const subType: AcademicActionSubType = isPartial
      ? 'partial_withdrawal'
      : wdrType === 'طلب سحب ملف نهائي'
        ? 'file_withdrawal'
        : 'total_withdrawal';
    const fullTitle = isPartial ? `${wdrType} (${wdrCourseCode})` : wdrType;

    const created = submitAcademicAction({
      category: 'withdrawal',
      subType,
      studentId: 'LA-2025-1042',
      studentName: 'أحمد محمد السنوسي',
      programName: 'ماجستير هندسة البرمجيات',
      courseCode: isPartial ? wdrCourseCode : 'ALL',
      title: fullTitle,
      notes: wdrReason.trim(),
      status: 'pending',
      statusLabel: 'قيد مراجعة الدراسة والامتحانات',
    });
    if (!created) return;
    setWdrModalOpen(false);
    setWdrReason('');
    showToast(`تم تسجيل المعاملة ${created.id} (${fullTitle}) وإحالتها لمكتب الدراسة والامتحانات.`);
  };

  const handleSubmitFreeze = (e: React.FormEvent) => {
    e.preventDefault();
    const created = submitAcademicAction({
      category: 'freeze',
      subType: 'freeze',
      studentId: 'LA-2025-1042',
      studentName: 'أحمد محمد السنوسي',
      programName: 'ماجستير هندسة البرمجيات',
      title: frzType,
      notes: frzReason.trim(),
      status: 'pending',
      statusLabel: 'قيد اعتماد مجلس القسم',
    });
    if (!created) return;
    setFrzModalOpen(false);
    setFrzReason('');
    showToast(`تم إرسال الطلب ${created.id} وفق المادة 18 من اللائحة 501.`);
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="الإجراءات الأكاديمية والتنبيهات (اللائحة 501)"
      subtitle="متابعة الإنذارات وامتحان غير المكمل، طلبات الانسحاب وسحب الملف، إيقاف القيد وتجديده، وصندوق الرسائل"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">الوضع الأكاديمي</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </header>
          <Badge variant={isBelowWarningGpa ? 'warning' : 'success'}>
            {isBelowWarningGpa ? 'إنذار أكاديمي نشط' : 'قيد ساري — منتظم'}
          </Badge>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {isBelowWarningGpa
              ? `1 من أصل ${academicEngineConfig.maxAllowedWarnings} إنذارات مسموح بها`
              : `لا توجد إنذارات (الحد المسموح به: ${academicEngineConfig.maxAllowedWarnings})`}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">امتحان غير المكمل</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              pending_actions
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">1</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">مقرر تكميلي مسجل</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">المعاملات المسجلة</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              assignment
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">
            {totalTxCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            طلبات انسحاب وإيقاف قيد
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">التنبيهات غير المقروءة</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              notifications_active
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {unreadCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">إشعارات ورسائل رسمية</p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="الإجراءات الأكاديمية والتنبيهات"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'warnings'}
            onClick={() => setActiveTab('warnings')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'warnings'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            الإنذارات وامتحان غير المكمل
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'withdrawal'}
            onClick={() => setActiveTab('withdrawal')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'withdrawal'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            الانسحاب الكلي والجزئي وسحب الملف
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'freeze'}
            onClick={() => setActiveTab('freeze')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'freeze'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            تجديد القيد وإيقاف القيد
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'messages'}
            onClick={() => setActiveTab('messages')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'messages'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            التنبيهات والرسائل ({unreadCount})
          </button>
        </div>

        {/* Panel 1: Warnings & IC Exams */}
        {activeTab === 'warnings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                مقررات غير المكمل (IC) والتكميلية
              </h3>
              <div className="divide-y divide-light-outline-variant">
                <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">SE-504 — تصميم النظم الموثوقة</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      تقدير غير مكتمل (IC) بعذر طبي مقبول
                    </p>
                  </div>
                  {se504IcAction ? (
                    <Badge variant={getStatusBadgeVariant(se504IcAction.status)}>
                      {se504IcAction.statusLabel}
                    </Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        submitAcademicAction({
                          category: 'ic_exam',
                          subType: 'incomplete_ic',
                          studentId: 'LA-2025-1042',
                          studentName: 'أحمد محمد السنوسي',
                          programName: 'ماجستير هندسة البرمجيات',
                          courseCode: 'SE-504',
                          title: 'طلب دخول امتحان غير المكمل (IC) لمقرر SE-504',
                          status: 'pending',
                          statusLabel: 'قيد المراجعة',
                        });
                        showToast('تم تسجيل طلب دخول امتحان غير المكمل لمقرر SE-504 وإحالته للدراسة والامتحانات.');
                      }}
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                    >
                      طلب امتحان تكميلي
                    </button>
                  )}
                </div>
                <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                  <div>
                    <p className="font-body text-title-md">RM-500 — مناهج البحث (استدراكي)</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      تم الاجتياز بنجاح (84%)
                    </p>
                  </div>
                  <Badge variant="success">مكتمل</Badge>
                </div>
              </div>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-title-lg text-light-on-surface">
                سجل الإنذارات الأكاديمية (المادة 24 — اللائحة 501)
              </h3>
              <div
                className={`p-gutter-md rounded ${
                  isBelowWarningGpa
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                <span className="font-headline text-title-md block">
                  {isBelowWarningGpa
                    ? 'تنبيه أكاديمي — المعدل دون عتبة الإنذار المعتمدة'
                    : 'سجل نظيف وخالٍ من الإنذارات'}
                </span>
                <p className="font-body text-body-sm mt-1">
                  معدلك التراكمي الحالي (<span className="font-mono tabular-nums">{gpaSummary.gpa}</span>){' '}
                  {isBelowWarningGpa ? 'أقل من' : 'أعلى من'} الحد الأدنى المعتمد للبقاء الأكاديمي (
                  <span className="font-mono tabular-nums">
                    {academicEngineConfig.warningGpaThreshold.toFixed(2)}
                  </span>
                  ). الحد الأقصى للإنذارات المسموح بها في المحرك الأكاديمي:{' '}
                  <span className="font-mono tabular-nums">{academicEngineConfig.maxAllowedWarnings}</span>.
                </p>
                <p className="font-body text-label-sm mt-1 opacity-90">
                  {GPA_INTEGRITY_POLICY.shortNoteAr}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Panel 2: Withdrawal */}
        {activeTab === 'withdrawal' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex justify-between items-center">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تقديم طلبات الانسحاب الجزئي أو الكلي أو سحب الملف وفق المواعيد المحددة في التقويم.
              </p>
              <button
                type="button"
                onClick={() => setWdrModalOpen(true)}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                طلب انسحاب أو سحب ملف
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رقم المعاملة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نوع الطلب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التاريخ
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {w.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-body text-body-md block">{w.title}</span>
                        {w.decisionNote && (
                          <span className="font-body text-body-sm text-light-on-surface-variant block mt-1">
                            ملاحظات المكتب: {w.decisionNote}
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                        {w.date}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={getStatusBadgeVariant(w.status)}>{w.statusLabel}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 3: Freeze & Renewal */}
        {activeTab === 'freeze' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex justify-between items-center">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تسمح المادة 18 بإيقاف القيد لفصلين دراسيين كحد أقصى بموافقة مجلس القسم العلمي.
              </p>
              <button
                type="button"
                onClick={() => setFrzModalOpen(true)}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                طلب إيقاف قيد (المادة 18)
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رقم المعاملة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الإجراء
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      التاريخ
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {freezes.map((f) => (
                    <tr key={f.id}>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {f.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md">{f.title}</td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                        {f.date}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={f.status === 'approved' ? 'success' : 'warning'}>
                          {f.statusLabel}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 4: Messages */}
        {activeTab === 'messages' && (
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  markAllStudentMessagesRead();
                  showToast('تم تحديد جميع التنبيهات والرسائل كمقروءة.');
                }}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                تحديد الكل كمقروء
              </button>
            </div>
            {studentMessages.map((m) => (
              <article
                key={m.id}
                onClick={() => {
                  if (m.unread) markStudentMessageRead(m.id);
                }}
                className={`bg-light-surface-container-lowest border rounded-md p-gutter-lg flex flex-col gap-gutter-xs cursor-pointer transition-colors duration-state-change ${
                  m.unread ? 'border-light-primary' : 'border-light-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-light-primary">{m.sender}</span>
                  <div className="flex items-center gap-gutter-sm">
                    <span className="font-mono text-body-sm text-light-on-surface-variant">{m.time}</span>
                    {m.unread && <Badge variant="warning">جديد</Badge>}
                  </div>
                </div>
                <h3 className="font-headline text-title-md text-light-on-surface">{m.title}</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">{m.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Withdrawal Modal */}
      <Modal
        open={wdrModalOpen}
        onClose={() => setWdrModalOpen(false)}
        title="تقديم طلب انسحاب أو سحب ملف"
      >
        <form onSubmit={handleSubmitWithdrawal} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="wdr-type" className="font-label text-label-md">
              نوع الإجراء
            </label>
            <SearchableSelect
              id="wdr-type"
              value={wdrType}
              onChange={(e) => setWdrType(e.target.value)}
              searchPlaceholder="ابحث في نوع الإجراء..."
              className="w-full"
            >
              <option value="انسحاب جزئي من مقرر">انسحاب جزئي من مقرر</option>
              <option value="انسحاب كلي من الفصل الدراسي">انسحاب كلي من الفصل الدراسي</option>
              <option value="طلب سحب ملف نهائي">طلب سحب ملف نهائي</option>
            </SearchableSelect>
          </div>
          {wdrType === 'انسحاب جزئي من مقرر' && (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="wdr-course" className="font-label text-label-md">
                المقرر المطلوب الانسحاب منه
              </label>
              <SearchableSelect
                id="wdr-course"
                value={wdrCourseCode}
                onChange={(e) => setWdrCourseCode(e.target.value)}
                searchPlaceholder="ابحث برمز أو اسم المقرر..."
                className="w-full"
              >
                {PARTIAL_COURSE_OPTIONS.map((course) => (
                  <option key={course.code} value={course.code}>
                    {course.label}
                  </option>
                ))}
              </SearchableSelect>
            </div>
          )}
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="wdr-reason" className="font-label text-label-md">
              مبررات الطلب
            </label>
            <textarea
              id="wdr-reason"
              rows={3}
              required
              value={wdrReason}
              onChange={(e) => setWdrReason(e.target.value)}
              placeholder="اكتب الأسباب والمرفقات الداعمة..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setWdrModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              إرسال الطلب
            </button>
          </div>
        </form>
      </Modal>

      {/* Freeze Modal */}
      <Modal
        open={frzModalOpen}
        onClose={() => setFrzModalOpen(false)}
        title="طلب إيقاف قيد مؤقت (المادة 18)"
      >
        <form onSubmit={handleSubmitFreeze} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="frz-type" className="font-label text-label-md">
              الفصل المطلوب إيقاف القيد فيه
            </label>
            <SearchableSelect
              id="frz-type"
              value={frzType}
              onChange={(e) => setFrzType(e.target.value)}
              searchPlaceholder="ابحث عن الفصل الدراسي..."
              className="w-full"
            >
              <option value="طلب إيقاف قيد مؤقت (المادة 18)">إيقاف قيد — خريف 2026</option>
              <option value="طلب إيقاف قيد مؤقت — ربيع 2027">إيقاف قيد — ربيع 2027</option>
            </SearchableSelect>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="frz-reason" className="font-label text-label-md">
              السبب والمبرر الرسمي
            </label>
            <textarea
              id="frz-reason"
              rows={3}
              required
              value={frzReason}
              onChange={(e) => setFrzReason(e.target.value)}
              placeholder="مثال: ظروف عمل أو مهمة رسمية موثقة..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setFrzModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              تقديم الطلب
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
