import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import {
  WeeklyCourseScheduleGrid,
  mapOfferedCourseToWeeklyItem,
} from '../components/WeeklyCourseScheduleGrid';
import { getEffectiveInstructors, getMultiGroupCourseCodes } from '../utils/courseSchedule';
import { calculateOfficialGpa, GPA_INTEGRITY_POLICY } from '../utils/gpaCalculator';

interface ServiceOption {
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  iconColorClass: string;
  department: string;
}

const SELF_SERVICES: ServiceOption[] = [
  {
    title: 'طلب إفادة قيد',
    subtitle: 'مصدقة برمز تحقق QR',
    description: 'إصدار فوري لإفادة القيد لجهات العمل أو المنح.',
    icon: 'badge',
    iconColorClass: 'text-light-primary',
    department: 'المسجل العام',
  },
  {
    title: 'إيقاف القيد / التأجيل',
    subtitle: 'وفق المادة 18 من اللائحة',
    description: 'تقديم طلب تأجيل فصل دراسي واعتماده من القسم.',
    icon: 'pause_circle',
    iconColorClass: 'text-light-secondary',
    department: 'القسم العلمي',
  },
  {
    title: 'كشف درجات رسمي',
    subtitle: 'نسخة عربية وإنجليزية',
    description: 'طلب كشف درجات معتمد من مكتب المسجل العام.',
    icon: 'description',
    iconColorClass: 'text-light-primary',
    department: 'مكتب المسجل العام',
  },
  {
    title: 'طلب معادلة مقررات',
    subtitle: 'إحالة للجنة العلمية',
    description: 'إرفاق مفردات المقررات السابقة للنظر في معادلتها.',
    icon: 'swap_horiz',
    iconColorClass: 'text-light-tertiary',
    department: 'اللجنة العلمية',
  },
];

export function StudentDashboard() {
  const {
    navigate,
    offeredCourses,
    requests,
    addRequest,
    transcript,
    tuitionPaid,
    studentEnrollmentQueue,
    deptGradeSheets,
    libraryDeposited,
    vpDecisions,
    alumniCandidates,
    academicEngineConfig,
    openStudentFilePage,
  } = usePortal();
  const [selectedService, setSelectedService] = useState<ServiceOption | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [requestLanguage, setRequestLanguage] = useState('العربية والإنجليزية');
  const [scheduleViewMode, setScheduleViewMode] = useState<'weekly' | 'table'>('weekly');

  const registeredCourses = offeredCourses.filter((c) => c.selected);
  const weeklyScheduleItems = registeredCourses.map((course) =>
    mapOfferedCourseToWeeklyItem(course),
  );
  const multiGroupCodes = getMultiGroupCourseCodes(offeredCourses);
  const totalSelectedCredits = registeredCourses.reduce((acc, c) => acc + c.credits, 0);
  const gpaSummary = calculateOfficialGpa(transcript);
  const completedCredits = 12 + gpaSummary.countedCredits;
  const displayGpa = gpaSummary.gpa;
  const isBelowWarningGpa = Number.parseFloat(displayGpa) < academicEngineConfig.warningGpaThreshold;
  const ahmedEnrollment = studentEnrollmentQueue.find((r) => r.studentId === 'LA-2025-1042');
  const se612Sheet = deptGradeSheets.find((s) => s.code === 'SE-612');
  const ahmedAlumni = alumniCandidates.find((a) => a.studentId === 'LA-2025-1042');

  const journeyMilestones = [
    {
      step: '1. تجديد القيد والسداد',
      detail: tuitionPaid ? 'تم السداد والتجديد' : 'فاتورة INV-2026-409 معلقة',
      done: tuitionPaid,
      target: ScreenId.FinanceTuitionFees,
    },
    {
      step: '2. تنزيل المواد واعتماد القسم',
      detail:
        ahmedEnrollment?.deptStatus === 'approved'
          ? 'معتمد من رئيس القسم'
          : ahmedEnrollment?.advisorStatus === 'معتمد من المشرف'
            ? 'بانتظار اعتماد رئيس القسم'
            : 'قيد المراجعة الإرشادية',
      done: ahmedEnrollment?.deptStatus === 'approved',
      target: ScreenId.CourseRegistration,
    },
    {
      step: '3. كشوف الدرجات والنتائج',
      detail: se612Sheet?.examsOfficeApproved
        ? 'SE-612 مقفل ومعتمد نهائياً'
        : se612Sheet?.approved
          ? 'معتمد من القسم العلمي'
          : se612Sheet?.submittedByProfessor
            ? 'مرفوع من الأستاذ'
            : 'فصل دراسي نشط',
      done: Boolean(se612Sheet?.examsOfficeApproved),
      target: ScreenId.ExamsAndGrades,
    },
    {
      step: '4. الرسالة وبراءة الذمة',
      detail: ahmedAlumni?.certificateIssued
        ? 'شهادة التخرج صادرة'
        : vpDecisions['ahmed_defense'] && libraryDeposited
          ? 'أُجيزت المناقشة والإيداع'
          : ahmedAlumni?.clearanceLabel || 'المرحلة البحثية',
      done: Boolean(ahmedAlumni?.clearanceComplete || ahmedAlumni?.certificateIssued),
      target: ScreenId.ThesisAndGraduation,
    },
  ];

  const handleSubmitService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    addRequest(`${selectedService.title} (${requestLanguage})`, selectedService.department);
    setSelectedService(null);
    setRequestNote('');
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="لوحة التحكم والخدمات الذاتية"
      subtitle="مدرسة العلوم التطبيقية والهندسية — قسم هندسة البرمجيات (ماجستير)"
    >
      <RoleDirectorCue
        role={PortalRole.Student}
        activeEpisodeLabel="الحلقات 2–6: القيد، التنزيل، الامتحانات، والرسالة حتى التخرج"
        actions={[
          {
            id: 'stu_finance',
            label: 'المالية والرسوم والقيود',
            statusText: tuitionPaid ? 'خالص الذمة — تم السداد' : 'قيد مالي: INV-2026-409',
            urgent: !tuitionPaid,
            done: tuitionPaid,
            onClick: () => navigate(ScreenId.FinanceTuitionFees),
          },
          {
            id: 'stu_courses',
            label: `تنزيل المقررات (${totalSelectedCredits} س)`,
            statusText:
              ahmedEnrollment?.deptStatus === 'approved'
                ? 'معتمد من رئيس القسم'
                : 'مراجعة التنزيل والجدول',
            done: ahmedEnrollment?.deptStatus === 'approved',
            onClick: () => navigate(ScreenId.CourseRegistration),
          },
          {
            id: 'stu_501',
            label: 'الدرجات وإجراءات 501',
            statusText: se612Sheet?.examsOfficeApproved
              ? 'SE-612 مقفل ومعتمد'
              : 'الانسحاب، التظلمات، وIC',
            onClick: () => navigate(ScreenId.AcademicActionsNotifications),
          },
          {
            id: 'stu_pdf',
            label: 'الرسالة وطباعة التقارير PDF',
            statusText: ahmedAlumni?.certificateIssued ? 'شهادة التخرج صادرة' : 'كشف التقدم والوثائق',
            done: Boolean(ahmedAlumni?.certificateIssued),
            onClick: () => navigate(ScreenId.PrintingPdfViewer),
          },
        ]}
      />

      {/* Enhanced Comprehensive Student File Banner */}
      <section
        aria-label="ملف الطالب الشامل"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md"
      >
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-light-primary text-[22px]" aria-hidden="true">
              folder_shared
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              ملف الطالب الشامل — أحمد محمد السنوسي
            </h2>
            <span className="font-mono text-body-sm text-light-primary tabular-nums">
              LA-2025-1042
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            ماجستير هندسة البرمجيات · المعدل التراكمي {displayGpa} / 4.00 · المنجز {completedCredits} من 36 ساعة ·{' '}
            {tuitionPaid ? 'الذمة المالية خالصة' : 'فاتورة INV-2026-409 معلقة'} · المشرف: د. خالد المنصوري
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={() =>
              openStudentFilePage('LA-2025-1042', ScreenId.StudentDashboard, 'overview')
            }
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              person_search
            </span>
            <span>فتح الملف الشامل</span>
          </button>
          <button
            type="button"
            onClick={() =>
              openStudentFilePage('LA-2025-1042', ScreenId.StudentDashboard, 'transcript')
            }
            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
          >
            كشف الدرجات
          </button>
          <button
            type="button"
            onClick={() =>
              openStudentFilePage('LA-2025-1042', ScreenId.StudentDashboard, 'progress')
            }
            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
          >
            سجل اللائحة 501 والرسالة
          </button>
          <button
            type="button"
            onClick={() =>
              openStudentFilePage('LA-2025-1042', ScreenId.StudentDashboard, 'clearance')
            }
            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0"
          >
            براءة الذمة
          </button>
          <button
            type="button"
            onClick={() => navigate(ScreenId.SmartIdCards, PortalRole.Student)}
            className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              qr_code_2
            </span>
            <span>البطاقة الذكية (NFC / QR)</span>
          </button>
        </div>
      </section>

      {/* Academic KPIs Grid (Regulation 501) */}
      <section
        aria-label="المؤشرات الأكاديمية"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المعدل التراكمي العام
            </h2>
            <span
              className="inline-flex items-center gap-1 text-light-primary"
              title={GPA_INTEGRITY_POLICY.statementAr}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                lock
              </span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                school
              </span>
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {displayGpa}
            </span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              / 4.00
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="font-body text-body-sm text-success">
              التقدير العام: {gpaSummary.standingLabel}
            </p>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              {GPA_INTEGRITY_POLICY.shortNoteAr}
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الساعات المعتمدة المنجزة
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              hourglass_bottom
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {completedCredits}
            </span>
            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
              من 36 ساعة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            متبقي {Math.max(0, 36 - completedCredits)} ساعة (مقررات + رسالة)
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الحالة الأكاديمية (501)
            </h2>
            <span
              className={`material-symbols-outlined text-[20px] ${
                isBelowWarningGpa ? 'text-warning' : 'text-success'
              }`}
              aria-hidden="true"
            >
              {isBelowWarningGpa ? 'warning' : 'verified_user'}
            </span>
          </header>
          <div className="flex items-center gap-gutter-sm">
            <Badge variant={isBelowWarningGpa ? 'warning' : 'success'}>
              {isBelowWarningGpa
                ? `إنذار أكاديمي (1 / ${academicEngineConfig.maxAllowedWarnings})`
                : `منتظم — الحد المسموح: ${academicEngineConfig.maxAllowedWarnings} إنذارات`}
            </Badge>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            المشرف: د. خالد المنصوري
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المقررات المسجلة حالياً
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {registeredCourses.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              مقررات ({totalSelectedCredits} ساعات)
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate(ScreenId.CourseRegistration)}
            className="text-right font-label text-label-md text-light-primary hover:underline"
          >
            إدارة التسجيل والحذف والإضافة
          </button>
        </article>
      </section>

      {/* Live Regulation 501 Journey Strip */}
      <section
        aria-label="مسار الطالب عبر اللائحة 501"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-md text-light-on-surface">
            مسار التقدم الفصلي عبر بوابات اللائحة 501
          </h2>
          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
            {journeyMilestones.filter((m) => m.done).length} / {journeyMilestones.length} مراحل مكتملة
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          {journeyMilestones.map((m) => (
            <button
              key={m.step}
              type="button"
              onClick={() => navigate(m.target)}
              className={`text-right p-gutter-sm rounded border transition-colors duration-state-change flex items-start gap-gutter-xs ${
                m.done
                  ? 'bg-success-container/40 border-success/40 text-light-on-surface'
                  : 'bg-light-surface-container-low border-light-outline-variant hover:border-light-primary text-light-on-surface'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] mt-0.5 ${
                  m.done ? 'text-success' : 'text-light-primary'
                }`}
                aria-hidden="true"
              >
                {m.done ? 'check_circle' : 'pending_actions'}
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md">{m.step}</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {m.detail}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Self-Service Electronic Transactions */}
      <section aria-label="الخدمات الذاتية والمعاملات الإلكترونية" className="flex flex-col gap-gutter-md">
        <div>
          <h2 className="font-headline text-title-lg text-light-on-surface">
            الخدمات الذاتية والمعاملات الإلكترونية
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            إصدار المستندات وتقديم الطلبات الإدارية إلكترونياً دون مراجعة ورقية
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          {SELF_SERVICES.map((service) => (
            <button
              key={service.title}
              type="button"
              onClick={() => setSelectedService(service)}
              className="text-right h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
            >
              <header className="w-full flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-body text-title-md text-light-on-surface">
                    {service.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
                    {service.subtitle}
                  </p>
                </div>
                <span
                  className={`material-symbols-outlined text-[22px] ${service.iconColorClass}`}
                  aria-hidden="true"
                >
                  {service.icon}
                </span>
              </header>
              <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
                {service.description}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Two-Column Split (or Full-Width Weekly Timetable) & Electronic Requests */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Current Semester Courses */}
        <div
          className={`${
            scheduleViewMode === 'weekly' ? 'xl:col-span-12' : 'xl:col-span-7'
          } flex flex-col gap-gutter-sm`}
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              الجدول الأسبوعي للكورسات — خريف 2026
            </h2>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <div className="inline-flex items-center gap-1 p-1 bg-light-surface-container-low rounded-md border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('weekly')}
                  className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                    scheduleViewMode === 'weekly'
                      ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  الجدول الأسبوعي
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('table')}
                  className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                    scheduleViewMode === 'table'
                      ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  جدول القائمة
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate(ScreenId.CourseRegistration)}
                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
              >
                تعديل المواد
              </button>
            </div>
          </div>

          {scheduleViewMode === 'weekly' ? (
            <WeeklyCourseScheduleGrid
              items={weeklyScheduleItems}
              multiGroupCodes={multiGroupCodes}
              emptyMessage="لا توجد مقررات مسجلة لعرضها في الجدول الأسبوعي حالياً."
              onItemClick={() => navigate(ScreenId.CourseDetails, PortalRole.Student)}
            />
          ) : (
            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرمز
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المقرر الدراسي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      أستاذ المادة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الموعد والقاعة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {registeredCourses.map((course, courseIdx) => {
                    const showGroupCode = multiGroupCodes.has(course.code) && Boolean(course.groupCode);
                    const instructors = getEffectiveInstructors(course);
                    return (
                      <tr
                        key={`${course.id || course.code}-${course.groupCode || 'single'}-${courseIdx}`}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => navigate(ScreenId.CourseDetails, PortalRole.Student)}
                            className="font-mono text-light-primary hover:underline"
                          >
                            {course.code}
                          </button>
                          {showGroupCode && (
                            <span className="mr-1.5 font-mono text-label-sm font-bold text-light-secondary">
                              · {course.groupCode}
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                          <button
                            type="button"
                            onClick={() => navigate(ScreenId.CourseDetails, PortalRole.Student)}
                            className="text-right hover:text-light-primary hover:underline"
                          >
                            {course.name}
                          </button>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {instructors.length <= 1 ? (
                            <span>{instructors[0]?.instructorName || course.instructor}</span>
                          ) : (
                            <div className="flex flex-col gap-0.5">
                              {instructors.map((inst, idx) => (
                                <span key={`${course.id || course.code}-${courseIdx}-inst-${idx}`}>
                                  {inst.instructorName}{' '}
                                  <span className="font-mono text-label-sm font-semibold text-light-primary tabular-nums">
                                    ({inst.evaluationWeight}%)
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {course.schedule} • {course.room}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Electronic Requests */}
        <div
          className={`${
            scheduleViewMode === 'weekly' ? 'xl:col-span-12' : 'xl:col-span-5'
          } flex flex-col gap-gutter-sm`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              متابعة المعاملات الإلكترونية
            </h2>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
            {requests.map((req) => (
              <div
                key={req.id}
                className="p-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-title-md text-light-on-surface">{req.title}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    رقم المعاملة: <span className="font-mono tabular-nums">{req.id}</span> •{' '}
                    {req.department}
                  </span>
                </div>
                <Badge variant={req.status === 'pending' ? 'warning' : 'success'}>
                  {req.statusLabel}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Modal
        open={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService?.title || ''}
        subtitle={selectedService?.description}
      >
        <form onSubmit={handleSubmitService} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="service-lang" className="font-label text-label-md text-light-on-surface">
              لغة / صيغة المستند المطلوب
            </label>
            <SearchableSelect
              id="service-lang"
              value={requestLanguage}
              onChange={(e) => setRequestLanguage(e.target.value)}
              searchPlaceholder="ابحث عن لغة المستند..."
              className="w-full"
            >
              <option value="العربية والإنجليزية">النسخة العربية والإنجليزية الموثقة</option>
              <option value="العربية">النسخة العربية</option>
              <option value="الإنجليزية">النسخة الإنجليزية</option>
            </SearchableSelect>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="service-note" className="font-label text-label-md text-light-on-surface">
              الجهة الموجه إليها / مبررات الطلب
            </label>
            <textarea
              id="service-note"
              rows={3}
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              placeholder="اكتب الجهة المستفيدة أو أي تفاصيل إضافية..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setSelectedService(null)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              إرسال الطلب إلكترونياً
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
