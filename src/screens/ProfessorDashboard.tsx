import { useState } from 'react';
import { Badge } from '../components/Badge';
import { GpaIntegrityNotice } from '../components/GpaIntegrityNotice';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { usePortal } from '../context/PortalContext';
import { scoreToLetterGrade } from '../data/lifecycleGovernance';
import { PortalRole, ScreenId } from '../types/portal';
import {
  buildScheduleEntryId,
  calculateWeightedEvaluationScore,
  getEffectiveInstructors,
  getMultiGroupCourseCodes,
} from '../utils/courseSchedule';

function getGradeSummary(total: number) {
  if (total >= 70) {
    return { passed: true, label: `${scoreToLetterGrade(total)} — ناجح` };
  }
  return { passed: false, label: 'أقل من 70% — راسب' };
}

const SE605_ROSTER = [
  { id: 'LA-2025-1042', name: 'أحمد محمد السنوسي', track: 'ماجستير', topic: 'تأمين الخدمات المصغرة', status: 'مقترح معتمد' },
  { id: 'LA-2025-1108', name: 'فاطمة علي الزروق', track: 'ماجستير', topic: 'التعلم الآلي والتعثر الأكاديمي', status: 'مقترح معتمد' },
  { id: 'LA-2026-0412', name: 'مصعب عادل الهنقاري', track: 'ماجستير', topic: 'معادلة مقرر مناهج البحث', status: 'قيد المراجعة' },
];

const CO_TAUGHT_ROSTER = [
  { studentId: 'LA-2025-1042', studentName: 'أحمد محمد السنوسي' },
  { studentId: 'LA-2025-1108', studentName: 'فاطمة علي الزروق' },
  { studentId: 'LA-2026-0412', studentName: 'مصعب عادل الهنقاري' },
];

export function ProfessorDashboard() {
  const {
    navigate,
    professorApprovals,
    handleProfessorApproval,
    gradeRows,
    updateGradeRow,
    gradesSubmittedToDept,
    submitGradesToDepartment,
    submittedCoTaughtKeys,
    getStudentCoTaughtScores,
    updateCoTaughtGradeScore,
    submitCoTaughtGradeSheet,
    getCourseGroupStudents,
    getStudentSectionAttendanceEligibility,
    deptGradeSheets,
    supervisedStudents,
    recommendStudentForDefense,
    supervisionReports,
    addSupervisionReport,
    thesisTitle,
    thesisProgress,
    departmentStudentFiles,
    openStudentFilePage,
    approvedSemesterSchedule,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<'approvals' | 'grading' | 'supervision'>('approvals');
  const [se605PageOpen, setSe605PageOpen] = useState(false);
  const [selectedGradingKey, setSelectedGradingKey] = useState<string>('SE-612::G1');

  const multiGroupCodes = getMultiGroupCourseCodes(approvedSemesterSchedule);
  const coTaughtSections = approvedSemesterSchedule.filter(
    (entry) => getEffectiveInstructors(entry).length > 1,
  );
  const se612Section = approvedSemesterSchedule.find(
    (entry) => entry.code === 'SE-612' && (entry.groupCode === 'G1' || !entry.groupCode),
  );
  const se612SectionId = se612Section
    ? se612Section.id || buildScheduleEntryId(se612Section.code, se612Section.groupCode)
    : 'SE-612::G1';
  const activeCoTaughtSection =
    coTaughtSections.find(
      (entry) => (entry.id || buildScheduleEntryId(entry.code, entry.groupCode)) === selectedGradingKey,
    ) || null;
  const activeCoTaughtId = activeCoTaughtSection
    ? activeCoTaughtSection.id ||
      buildScheduleEntryId(activeCoTaughtSection.code, activeCoTaughtSection.groupCode)
    : '';
  const activeCoTaughtInstructors = activeCoTaughtSection
    ? getEffectiveInstructors(activeCoTaughtSection)
    : [];
  const activeCoTaughtSheet = activeCoTaughtId
    ? deptGradeSheets.find((s) => s.code === activeCoTaughtId)
    : undefined;
  const isActiveCoTaughtSubmitted = activeCoTaughtId
    ? Boolean(submittedCoTaughtKeys[activeCoTaughtId] || activeCoTaughtSheet?.submittedByProfessor)
    : false;
  const activeCoTaughtRoster = activeCoTaughtSection
    ? (() => {
        const dynamic = getCourseGroupStudents(activeCoTaughtSection);
        return dynamic.length > 0
          ? dynamic.map((s) => ({ studentId: s.studentId, studentName: s.studentName }))
          : CO_TAUGHT_ROSTER;
      })()
    : CO_TAUGHT_ROSTER;

  const handleSubmitCoTaughtSheet = () => {
    if (!activeCoTaughtSection) return;
    submitCoTaughtGradeSheet(activeCoTaughtSection, activeCoTaughtRoster);
  };

  const se612Sheet = deptGradeSheets.find((s) => s.code === 'SE-612');
  const isSheetSubmitted = gradesSubmittedToDept || Boolean(se612Sheet?.submittedByProfessor);
  const pendingApprovalCount = professorApprovals.filter((a) => a.status === 'pending').length;
  const ahmedSupervised = supervisedStudents.find((s) => s.id === 'LA-2025-1042');
  const fatimaSupervised = supervisedStudents.find((s) => s.id === 'LA-2025-1108');
  const hasFallReportApproved = supervisionReports.length >= 3 || thesisProgress >= 80;
  const pendingTasksCount =
    (isSheetSubmitted ? 0 : 1) +
    (hasFallReportApproved ? 0 : 1) +
    (fatimaSupervised?.recommendedForDefense ? 0 : 1);

  if (se605PageOpen) {
    return (
      <PortalLayout
        role={PortalRole.Professor}
        title="قائمة الطلبة والمسار البحثي — SE-605 منهجية البحث العلمي"
        subtitle="فصل الخريف 2026 • الأربعاء 15:00 — قاعة 102 • قسم هندسة البرمجيات"
      >
        <section className="flex flex-col gap-gutter-md">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <button
              type="button"
              onClick={() => setSe605PageOpen(false)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
              <span>العودة إلى لوحة الأستاذ والاعتماد الأكاديمي</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSe605PageOpen(false);
                setActiveTab('grading');
              }}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              الانتقال إلى كشوف الدرجات
            </button>
          </div>

          <section
            aria-label="إحصائيات المقرر"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-light-outline-variant"
          >
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">رمز المقرر</span>
              <span className="font-mono text-headline-sm text-light-primary">SE-605</span>
              <span className="font-body text-body-xs text-light-on-surface-variant">إجباري — 3 وحدات</span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">الجدول والقاعة</span>
              <span className="font-title text-title-md text-light-on-surface">الأربعاء 15:00</span>
              <span className="font-body text-body-xs text-light-on-surface-variant">قاعة 102 — المبنى الرئيسي</span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">المسجلون بالكشف</span>
              <span className="font-mono text-headline-sm text-light-on-surface tabular-nums">
                {SE605_ROSTER.length} باحثين نشطين
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">من إجمالي 12 مقيداً بالشعبة</span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">المقترحات المعتمدة</span>
              <span className="font-mono text-headline-sm text-success tabular-nums">
                {SE605_ROSTER.filter((r) => r.status === 'مقترح معتمد').length} / {SE605_ROSTER.length}
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">متوافق مع اللائحة 501</span>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                الطلبة المسجلون ومقترحات البحث الفصلية
              </h2>
            </header>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم الجامعي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطالب والدرجة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      موضوع البحث الفصلي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      ملف الطالب
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {SE605_ROSTER.map((item) => {
                    const hasMasterFile = departmentStudentFiles.some(
                      (f) => f.studentId === item.id,
                    );
                    return (
                      <tr key={item.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md text-light-primary tabular-nums">
                          {item.id}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {item.name}
                          </span>
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {item.track}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {item.topic}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={item.status === 'مقترح معتمد' ? 'success' : 'warning'}>
                            {item.status}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {hasMasterFile ? (
                            <button
                              type="button"
                              onClick={() =>
                                openStudentFilePage(item.id, ScreenId.ProfessorDashboard, 'progress')
                              }
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap shrink-0"
                            >
                              فتح ملف الطالب
                            </button>
                          ) : (
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              قيد استكمال الملف
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      role={PortalRole.Professor}
      title="لوحة الأستاذ والاعتماد الأكاديمي"
      subtitle="مدرسة العلوم التطبيقية والهندسية — قسم هندسة البرمجيات"
    >
      <RoleDirectorCue
        role={PortalRole.Professor}
        activeEpisodeLabel="الحلقتان 3 و 4: الاعتماد الإرشادي ورصد درجات المقررات"
        actions={[
          {
            id: 'prof_approvals',
            label: 'اعتماد تسجيل الطلبة',
            statusText:
              pendingApprovalCount > 0
                ? `${pendingApprovalCount} طلبات بانتظار المراجعة`
                : 'كافة الطلبات مراجعة',
            urgent: pendingApprovalCount > 0,
            done: pendingApprovalCount === 0,
            onClick: () => setActiveTab('approvals'),
          },
          {
            id: 'prof_grading',
            label: 'كشف درجات SE-612',
            statusText: isSheetSubmitted ? 'مرفوع ومقفل لدى القسم' : 'بانتظار الرصد والرفع للقسم',
            urgent: !isSheetSubmitted,
            done: isSheetSubmitted,
            onClick: () => setActiveTab('grading'),
          },
          {
            id: 'prof_supervision',
            label: 'تقارير الإشراف والرسائل',
            statusText: hasFallReportApproved ? 'تقارير الفصل موثقة' : 'تحديث متابعة الباحثين',
            done: hasFallReportApproved,
            onClick: () => setActiveTab('supervision'),
          },
          {
            id: 'prof_attendance',
            label: 'رصد الحضور بالمجموعات',
            statusText: 'كشف الطلبة حسب الشعب',
            onClick: () => navigate(ScreenId.AttendanceTracking),
          },
          {
            id: 'prof_workload',
            label: 'العبء والتكليفات الفصلية',
            statusText: 'الجدول وساعات التدريس',
            onClick: () => navigate(ScreenId.FacultyAssignmentsWorkload),
          },
        ]}
      />

      {/* Professor KPIs */}
      <section
        aria-label="مؤشرات العبء الأكاديمي"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المقررات المسندة
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {2 + coTaughtSections.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مقررات وشعب ({coTaughtSections.length} تقييم مشترك)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            فصل الخريف 2026 — ماجستير وتدريب مشترك
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات اعتماد التسجيل
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              how_to_reg
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {pendingApprovalCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">طلبات معلقة</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            تتطلب موافقة المشرف الأكاديمي
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الطلبة تحت الإشراف
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              supervisor_account
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {supervisedStudents.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">باحثين نشطين</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            الحد الأقصى وفق اللائحة: 8 طلبة
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              تقارير التقدم والدرجات
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              assignment_turned_in
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {pendingTasksCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مهام بانتظار التنفيذ
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('grading')}
            className="text-right font-label text-label-md text-light-primary hover:underline"
          >
            الانتقال لرصد الدرجات والإشراف
          </button>
        </article>
      </section>

      {/* Unified Tabbed Professor Workspace */}
      <section className="w-full flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام بوابة الأستاذ"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'approvals'}
            onClick={() => setActiveTab('approvals')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'approvals'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            الاعتماد والمقررات المسندة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'grading'}
            onClick={() => setActiveTab('grading')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'grading'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            رصد درجات المقررات والتقييم المشترك
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'supervision'}
            onClick={() => setActiveTab('supervision')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'supervision'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            متابعة رسائل الإشراف العلمي
          </button>
        </div>

        {/* Panel 1: Approvals & Assigned Courses */}
        {activeTab === 'approvals' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  طلبات اعتماد التسجيل الفصلي (الإرشاد الأكاديمي)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  مراجعة الساعات المسجلة واستيفاء المتطلبات السابقة وفق المادة 12 من اللائحة 501
                </p>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرقم الجامعي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        اسم الطالب
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الساعات المختارة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المعدل التراكمي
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
                    {professorApprovals.map((row) => (
                      <tr
                        key={row.studentId}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                          {row.studentId}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                          {row.studentName}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                          {row.creditsInfo}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                          {row.gpa}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {row.status === 'approved' ? (
                            <Badge variant="success">معتمد</Badge>
                          ) : row.status === 'returned' ? (
                            <Badge variant="error">مُرجع للطالب</Badge>
                          ) : (
                            <Badge variant="warning">بانتظار الاعتماد</Badge>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {row.status === 'pending' ? (
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() => handleProfessorApproval(row.studentId, 'approved')}
                                className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                              >
                                <span className="font-label text-label-md">اعتماد</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleProfessorApproval(row.studentId, 'returned')}
                                className="inline-flex items-center justify-center px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                              >
                                <span className="font-label text-label-md">إرجاع</span>
                              </button>
                            </div>
                          ) : (
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {row.status === 'approved' ? 'تم الإرسال للقسم' : 'تمت إعادة الطلب'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Assigned Courses Grid */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  المقررات الدراسية والشعب المسندة — خريف 2026
                </h2>
                <span className="font-body text-body-xs text-light-on-surface-variant">
                  تظهر رموز المجموعات للمقررات متعددة الشعب، مع نسب التقييم للمقررات المشتركة
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
                <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-title text-title-lg text-light-on-surface">
                        SE-612
                        {multiGroupCodes.has('SE-612') && se612Section?.groupCode
                          ? ` (${se612Section.groupCode})`
                          : ''}
                        : هندسة المتطلبات المتقدمة
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {se612Section?.scheduleLabel || 'الأحد 16:00'} · {se612Section?.room || 'قاعة 204'} · {se612Section?.baseEnrolled ?? 16} طالباً مسجلاً
                      </p>
                    </div>
                    <Badge variant="success">نشط</Badge>
                  </header>
                  <p className="font-body text-body-md text-light-on-surface-variant text-balance">
                    رصد درجات أعمال الفصل (40%) والامتحان النهائي (60%) وتسليم الكشف للقسم العلمي.
                  </p>
                  <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGradingKey(se612SectionId);
                        setActiveTab('grading');
                      }}
                      className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                    >
                      <span className="font-label text-label-lg">إدارة الدرجات والحضور</span>
                    </button>
                  </footer>
                </article>

                <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-title text-title-lg text-light-on-surface">
                        SE-605: منهجية البحث العلمي
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        الأربعاء 15:00 · قاعة 102 · 12 طالباً مسجلاً
                      </p>
                    </div>
                    <Badge variant="success">نشط</Badge>
                  </header>
                  <p className="font-body text-body-md text-light-on-surface-variant text-balance">
                    تقييم مقترحات البحث الأولية وأوراق العمل الفصلية لطلبة الماجستير.
                  </p>
                  <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => setSe605PageOpen(true)}
                      className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <span className="font-label text-label-lg">استعراض قائمة الطلبة الكاملة</span>
                    </button>
                  </footer>
                </article>

                {coTaughtSections.map((section, secIdx) => {
                  const sectionId =
                    section.id || buildScheduleEntryId(section.code, section.groupCode);
                  const instructors = getEffectiveInstructors(section);
                  const showGroup = multiGroupCodes.has(section.code) && Boolean(section.groupCode);
                  return (
                    <article
                      key={`${sectionId}-${secIdx}`}
                      className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                    >
                      <header className="flex items-start justify-between gap-gutter-sm">
                        <div>
                          <h3 className="font-title text-title-lg text-light-on-surface">
                            {section.code}
                            {showGroup ? ` (${section.groupCode})` : ''}: {section.name}
                          </h3>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {section.scheduleLabel} · {section.room} · {section.baseEnrolled} طالباً مسجلاً
                          </p>
                        </div>
                        <Badge variant="secondary">تقييم مشترك ({instructors.length})</Badge>
                      </header>
                      <div className="flex flex-col gap-1">
                        {instructors.map((inst, instIdx) => (
                          <p
                            key={`${sectionId}-${secIdx}-${inst.instructorName}-${instIdx}`}
                            className="font-body text-body-sm text-light-on-surface-variant flex items-center justify-between gap-gutter-sm"
                          >
                            <span>
                              {inst.instructorName}
                              {inst.roleLabel ? ` — ${inst.roleLabel}` : ''}
                            </span>
                            <span className="font-mono text-mono-sm text-light-primary tabular-nums whitespace-nowrap shrink-0">
                              {inst.evaluationWeight}%
                            </span>
                          </p>
                        ))}
                      </div>
                      <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGradingKey(sectionId);
                            setActiveTab('grading');
                          }}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
                        >
                          <span className="font-label text-label-lg">رصد التقييم المشترك</span>
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Panel 2: Course Grading */}
        {activeTab === 'grading' && (
          <div className="flex flex-col gap-gutter-md">
            {/* Section selector between standard SE-612 and co-taught sections */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant ml-gutter-xs">
                اختر المقرر / المجموعة للرصد:
              </span>
              <button
                type="button"
                onClick={() => setSelectedGradingKey(se612SectionId)}
                className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                  !activeCoTaughtSection
                    ? 'border-light-primary bg-light-primary text-light-on-primary'
                    : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                SE-612{multiGroupCodes.has('SE-612') && se612Section?.groupCode ? ` · ${se612Section.groupCode}` : ''} (قياسي 40/60)
              </button>
              {coTaughtSections.map((section, secIdx) => {
                const sectionId =
                  section.id || buildScheduleEntryId(section.code, section.groupCode);
                const showGroup = multiGroupCodes.has(section.code) && Boolean(section.groupCode);
                const isSelected = activeCoTaughtId === sectionId;
                return (
                  <button
                    key={`${sectionId}-${secIdx}`}
                    type="button"
                    onClick={() => setSelectedGradingKey(sectionId)}
                    className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      isSelected
                        ? 'border-light-primary bg-light-primary text-light-on-primary'
                        : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    {section.code}
                    {showGroup ? ` · ${section.groupCode}` : ''} ({getEffectiveInstructors(section).length} أساتذة)
                  </button>
                );
              })}
            </div>

            {!activeCoTaughtSection ? (
              <>
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        كشف رصد الدرجات — SE-612
                        {multiGroupCodes.has('SE-612') && se612Section?.groupCode
                          ? ` (${se612Section.groupCode})`
                          : ''}{' '}
                        هندسة المتطلبات المتقدمة
                      </h2>
                      {se612Sheet?.examsOfficeApproved ? (
                        <Badge variant="success">معتمد نهائياً ومقفل (الدراسة والامتحانات)</Badge>
                      ) : se612Sheet?.approved ? (
                        <Badge variant="secondary">معتمد من القسم • بانتظار الدراسة والامتحانات</Badge>
                      ) : isSheetSubmitted ? (
                        <Badge variant="warning">مرفوع • بانتظار اعتماد القسم العلمي</Badge>
                      ) : (
                        <Badge variant="warning">مسودة رصد — لم يُرفع بعد</Badge>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      توزيع الدرجات وفق اللائحة 501: أعمال الفصل 40% + الامتحان النهائي 60% (يُعتمد من القسم العلمي ثم قسم الدراسة والامتحانات)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSheetSubmitted}
                    onClick={submitGradesToDepartment}
                    className={`inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                      isSheetSubmitted
                        ? 'bg-success text-on-success cursor-default'
                        : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    }`}
                  >
                    <span className="font-label text-label-lg">
                      {se612Sheet?.examsOfficeApproved
                        ? 'معتمد نهائياً ومقفل ✓'
                        : se612Sheet?.approved
                          ? 'أُحيل لقسم الدراسة والامتحانات ✓'
                          : isSheetSubmitted
                            ? 'تم الرفع للقسم العلمي ✓'
                            : 'اعتماد وإرسال للقسم العلمي'}
                    </span>
                  </button>
                </div>

                <GpaIntegrityNotice variant="compact" />

                <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الرقم الجامعي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          اسم الطالب
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          أهلية الحضور (501)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          أعمال الفصل (40)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الامتحان النهائي (60)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          المجموع (100)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          التقدير والنتيجة
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {gradeRows.map((row) => {
                        const attEligibility = getStudentSectionAttendanceEligibility(
                          se612SectionId,
                          row.studentId,
                        );
                        const effectiveFinal = attEligibility.examEligible ? row.finalExam : 0;
                        const total = row.coursework + effectiveFinal;
                        const summary = attEligibility.examEligible
                          ? getGradeSummary(total)
                          : { passed: false, label: 'محروم من النهائي (الغياب)' };
                        return (
                          <tr
                            key={row.studentId}
                            className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                          >
                            <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                              {row.studentId}
                            </td>
                            <td className="px-gutter-md py-gutter-md font-body text-body-md">
                              {row.studentName}
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <Badge
                                variant={
                                  attEligibility.status === 'barred'
                                    ? 'error'
                                    : attEligibility.status === 'warning'
                                      ? 'warning'
                                      : 'success'
                                }
                              >
                                {attEligibility.labelAr}
                              </Badge>
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                disabled={isSheetSubmitted}
                                value={row.coursework}
                                onChange={(e) =>
                                  updateGradeRow(row.studentId, 'coursework', Number(e.target.value))
                                }
                                aria-label={`أعمال الفصل ${row.studentName}`}
                                className="w-20 rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-center tabular-nums focus:border-light-primary focus:ring-light-primary disabled:opacity-60"
                              />
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <input
                                type="number"
                                min={0}
                                max={60}
                                disabled={isSheetSubmitted || !attEligibility.examEligible}
                                value={effectiveFinal}
                                onChange={(e) =>
                                  updateGradeRow(row.studentId, 'finalExam', Number(e.target.value))
                                }
                                aria-label={`الامتحان النهائي ${row.studentName}`}
                                className="w-20 rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-center tabular-nums focus:border-light-primary focus:ring-light-primary disabled:opacity-60"
                              />
                            </td>
                            <td
                              className={`px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums ${
                                summary.passed ? 'text-light-primary' : 'text-light-error'
                              }`}
                            >
                              {total}
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <Badge variant={summary.passed ? 'success' : 'error'}>
                                {summary.label}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        كشف التقييم المشترك — {activeCoTaughtSection.code}
                        {multiGroupCodes.has(activeCoTaughtSection.code) &&
                        activeCoTaughtSection.groupCode
                          ? ` (${activeCoTaughtSection.groupCode})`
                          : ''}{' '}
                        {activeCoTaughtSection.name}
                      </h2>
                      <Badge variant={isActiveCoTaughtSubmitted ? 'success' : 'secondary'}>
                        {isActiveCoTaughtSubmitted
                          ? 'مرفوع ومعتمد للقسم ✓'
                          : 'تقييم نسبي متعدد الأساتذة (100%)'}
                      </Badge>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {activeCoTaughtInstructors
                        .map(
                          (inst) =>
                            `${inst.instructorName}${inst.roleLabel ? ` (${inst.roleLabel})` : ''}: ${inst.evaluationWeight}%`,
                        )
                        .join(' · ')}{' '}
                      — {activeCoTaughtSection.scheduleLabel} · {activeCoTaughtSection.room}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isActiveCoTaughtSubmitted}
                    onClick={handleSubmitCoTaughtSheet}
                    className={`inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                      isActiveCoTaughtSubmitted
                        ? 'bg-success text-on-success cursor-default'
                        : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    }`}
                  >
                    <span className="font-label text-label-lg">
                      {isActiveCoTaughtSubmitted
                        ? 'تم اعتماد النتيجة الموزونة ✓'
                        : 'اعتماد النتيجة الموزونة وإرسالها للقسم'}
                    </span>
                  </button>
                </div>

                <GpaIntegrityNotice variant="compact" />

                <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الرقم الجامعي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          اسم الطالب
                        </th>
                        {activeCoTaughtInstructors.map((inst, instIdx) => (
                          <th
                            key={`${activeCoTaughtId}-${inst.instructorName}-${instIdx}`}
                            scope="col"
                            className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant"
                          >
                            <span className="block">{inst.instructorName}</span>
                            <span className="font-body text-body-xs text-light-primary tabular-nums">
                              {inst.roleLabel ? `${inst.roleLabel} · ` : ''}
                              وزن {inst.evaluationWeight}% (من 100)
                            </span>
                          </th>
                        ))}
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الموزون النهائي (100)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          التقدير والنتيجة
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {activeCoTaughtRoster.map((student, rowIdx) => {
                        const attEligibility = getStudentSectionAttendanceEligibility(
                          activeCoTaughtId,
                          student.studentId,
                        );
                        const scores = getStudentCoTaughtScores(
                          activeCoTaughtId,
                          student.studentId,
                          activeCoTaughtInstructors.length,
                          rowIdx,
                        );
                        const weightedTotal = calculateWeightedEvaluationScore(
                          scores,
                          activeCoTaughtInstructors,
                        );
                        const summary = attEligibility.examEligible
                          ? getGradeSummary(weightedTotal)
                          : { passed: false, label: 'محروم من الاعتماد (الغياب)' };
                        return (
                          <tr
                            key={`${activeCoTaughtId}::${student.studentId}`}
                            className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                          >
                            <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                              {student.studentId}
                            </td>
                            <td className="px-gutter-md py-gutter-md font-body text-body-md">
                              <span className="block">{student.studentName}</span>
                              {!attEligibility.examEligible && (
                                <span className="font-label text-label-sm text-light-error">
                                  {attEligibility.labelAr}
                                </span>
                              )}
                            </td>
                            {activeCoTaughtInstructors.map((inst, instIdx) => (
                              <td key={`${student.studentId}-${inst.instructorName}-${instIdx}`} className="px-gutter-md py-gutter-md">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  disabled={isActiveCoTaughtSubmitted || !attEligibility.examEligible}
                                  value={scores[instIdx] ?? 0}
                                  onChange={(e) =>
                                    updateCoTaughtGradeScore(
                                      activeCoTaughtSection,
                                      student.studentId,
                                      student.studentName,
                                      instIdx,
                                      activeCoTaughtInstructors.length,
                                      rowIdx,
                                      Number(e.target.value),
                                    )
                                  }
                                  aria-label={`تقييم ${inst.instructorName} للطالب ${student.studentName}`}
                                  className="w-20 rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-center tabular-nums focus:border-light-primary focus:ring-light-primary disabled:opacity-60"
                                />
                              </td>
                            ))}
                            <td
                              className={`px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums ${
                                summary.passed ? 'text-light-primary' : 'text-light-error'
                              }`}
                            >
                              {weightedTotal}
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <Badge variant={summary.passed ? 'success' : 'error'}>
                                {summary.label}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Panel 3: Thesis Supervision */}
        {activeTab === 'supervision' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    أحمد محمد السنوسي (LA-2025-1042)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    مرحلة الإشراف والتقارير • نسبة الإنجاز {ahmedSupervised?.progress || thesisProgress}% ({supervisionReports.length} تقارير)
                  </p>
                </div>
                <Badge variant={hasFallReportApproved ? 'success' : 'warning'}>
                  {hasFallReportApproved ? 'تقرير فصلي معتمد' : 'بانتظار اعتماد التقرير 3'}
                </Badge>
              </header>
              <p className="font-body text-body-md text-light-on-surface text-balance">
                "{thesisTitle}"
              </p>
              <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.ThesisSupervisionStages)}
                  className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <span className="font-label text-label-lg">فتح سجل مراحل الرسالة</span>
                </button>
                {!hasFallReportApproved && (
                  <button
                    type="button"
                    onClick={() =>
                      addSupervisionReport(
                        'التقرير الفصلي الثالث (نتائج الاختبار والتحقق)',
                        90,
                        'معتمد من المشرف العلمي الرئيسي وجاهز لإجراءات المناقشة.',
                      )
                    }
                    className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                  >
                    <span className="font-label text-label-lg">اعتماد التقرير الفصلي (90%)</span>
                  </button>
                )}
              </footer>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    فاطمة علي الزروق (LA-2025-1108)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    مرحلة المسودة النهائية • نسبة الإنجاز {fatimaSupervised?.progress || 95}%
                  </p>
                </div>
                <Badge variant="success">
                  {fatimaSupervised?.recommendedForDefense ? 'أُجيزت وأُحيلت اللجنة' : 'جاهزة للمناقشة'}
                </Badge>
              </header>
              <p className="font-body text-body-md text-light-on-surface text-balance">
                "تحليل أداء خوارزميات التعلم الآلي في التنبؤ بالتعثر الأكاديمي لطلبة الدراسات العليا"
              </p>
              <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                {fatimaSupervised?.recommendedForDefense ? (
                  <span className="font-body text-body-sm text-success">
                    تمت التوصية وإحالة لجنة المناقشة للقسم العلمي
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => recommendStudentForDefense('LA-2025-1108')}
                    className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                  >
                    <span className="font-label text-label-lg">التوصية بتشكيل لجنة مناقشة</span>
                  </button>
                )}
              </footer>
            </article>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
