import { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import {
  buildScheduleEntryId,
  calculateWeightedEvaluationScore,
  getEffectiveInstructors,
} from '../utils/courseSchedule';

type DeptTab = 'enrollment' | 'students' | 'coordinators' | 'grades' | 'committees' | 'requests';

const COORDINATOR_CANDIDATES = [
  'د. طارق فرج العوامي',
  'أ.د. خالد محمد المنصوري',
  'د. نادية مصطفى البرغثي',
  'أ.د. سالم الفيتوري',
  'د. نجلاء مصطفى الترهوني',
];

export function DepartmentSchoolDashboard() {
  const {
    committeeProposals,
    approveCommitteeProposal,
    deptGradeSheets,
    approveDeptGradeSheet,
    gradeRows,
    getStudentCoTaughtScores,
    getCourseGroupStudents,
    approvedSemesterSchedule,
    coordinatorAssignments,
    assignProgramCoordinator,
    coordinatorSyllabi,
    approveSyllabusByDept,
    coordinatorEquivalencies,
    approveEquivalencyByDept,
    departmentStudentFiles,
    studentEnrollmentQueue,
    semesterPhases,
    isEnrollmentCalendarWindowOpen,
    approveStudentCourseEnrollment,
    coordinatorAlerts,
    autoNotifyCoordinators,
    notifyCoordinatorForEnrollment,
    requests,
    processElectronicRequest,
    academicActions,
    updateAcademicActionStatus,
    setPrintDocKey,
    openStudentFilePage,
    navigate,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<DeptTab>('enrollment');
  const [activeGradeSheetCode, setActiveGradeSheetCode] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentProgramFilter, setStudentProgramFilter] = useState<'all' | 'msc' | 'phd' | 'diploma'>('all');

  const registrationPhase = semesterPhases.find((p) => p.id === 2);
  const addDropPhase = semesterPhases.find((p) => p.id === 3);

  const filteredStudents = departmentStudentFiles.filter((file) => {
    const matchesProg = studentProgramFilter === 'all' || file.programKey === studentProgramFilter;
    const q = studentSearch.trim().toLowerCase();
    const matchesQuery =
      !q || file.studentName.toLowerCase().includes(q) || file.studentId.toLowerCase().includes(q);
    return matchesProg && matchesQuery;
  });

  const pendingEnrollmentCount = studentEnrollmentQueue.filter(
    (r) => r.deptStatus === 'pending',
  ).length;
  const pendingReferralsCount =
    coordinatorSyllabi.filter((s) => s.status === 'recommended').length +
    coordinatorEquivalencies.filter((e) => e.status === 'recommended').length;

  const deptRequests = requests.filter((r) =>
    ['القسم العلمي', 'مجلس القسم العلمي', 'اللجنة العلمية', 'المشرف الأكاديمي'].includes(
      r.department,
    ),
  );
  const deptAcademicActions = academicActions.filter(
    (a) => a.category === 'withdrawal' || a.category === 'freeze',
  );
  const pendingDeptInboxCount =
    deptRequests.filter((r) => r.status === 'pending').length +
    deptAcademicActions.filter((a) => a.status === 'pending').length;

  const activeGradeSheet = activeGradeSheetCode
    ? deptGradeSheets.find((s) => s.code === activeGradeSheetCode) || null
    : null;

  if (activeGradeSheet) {
    const cleanCourseCode = activeGradeSheet.code.replace(/\s*\(.+\)\s*/, '').trim();
    const matchedCoTaughtSection = approvedSemesterSchedule.find(
      (sec) => (sec.id || buildScheduleEntryId(sec.code, sec.groupCode)) === activeGradeSheet.code,
    );
    const matchedCoTaughtInstructors = matchedCoTaughtSection
      ? getEffectiveInstructors(matchedCoTaughtSection)
      : [];
    const matchedTranscriptRows = departmentStudentFiles.flatMap((file) =>
      file.transcript
        .filter((rec) => rec.code === cleanCourseCode || rec.code === activeGradeSheet.code)
        .map((rec) => ({
          studentId: file.studentId,
          studentName: file.studentName,
          programName: file.programName,
          term: rec.term,
          score: rec.score,
          letter: rec.letter,
          status: rec.status,
          hasLiveRow: true,
        })),
    );

    const liveSheetRows =
      cleanCourseCode === 'SE-612' && gradeRows.length > 0
        ? gradeRows.map((row) => {
            const total = row.coursework + row.finalExam;
            const letter =
              total >= 90 ? 'A' : total >= 85 ? 'A-' : total >= 80 ? 'B+' : total >= 70 ? 'B' : 'F';
            return {
              studentId: row.studentId,
              studentName: row.studentName,
              programName:
                departmentStudentFiles.find((f) => f.studentId === row.studentId)?.programName ||
                'هندسة البرمجيات',
              term: 'خريف 2026',
              coursework: row.coursework,
              finalExam: row.finalExam,
              score: total,
              letter,
              status: total >= 70 ? 'ناجح (اللائحة 501)' : 'راسب / إكمالي',
            };
          })
        : matchedCoTaughtSection && matchedCoTaughtInstructors.length > 1
          ? getCourseGroupStudents(matchedCoTaughtSection).map((stu, rowIdx) => {
              const secId =
                matchedCoTaughtSection.id ||
                buildScheduleEntryId(matchedCoTaughtSection.code, matchedCoTaughtSection.groupCode);
              const scores = getStudentCoTaughtScores(
                secId,
                stu.studentId,
                matchedCoTaughtInstructors.length,
                rowIdx,
              );
              const total = calculateWeightedEvaluationScore(scores, matchedCoTaughtInstructors);
              const letter =
                total >= 90 ? 'A' : total >= 85 ? 'A-' : total >= 80 ? 'B+' : total >= 70 ? 'B' : 'F';
              const coursework = Math.min(40, Math.round(total * 0.4));
              return {
                studentId: stu.studentId,
                studentName: stu.studentName,
                programName: stu.programName,
                term: 'خريف 2026',
                coursework,
                finalExam: Math.max(0, total - coursework),
                score: total,
                letter,
                status: total >= 70 ? 'تقييم مشترك ناجح (501)' : 'راسب / إكمالي',
              };
            })
          : matchedTranscriptRows.map((r) => ({
              ...r,
              coursework: Math.round(r.score * 0.4),
              finalExam: r.score - Math.round(r.score * 0.4),
            }));

    return (
      <PortalLayout
        role={PortalRole.Department}
        title={`تدقيق كشف الدرجات: ${activeGradeSheet.title}`}
        subtitle={`أستاذ المقرر: ${activeGradeSheet.instructor} — مراجعة القسم العلمي وإحالة الدراسة والامتحانات`}
      >
        <section className="flex flex-col gap-gutter-md">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <button
              type="button"
              onClick={() => setActiveGradeSheetCode(null)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
              <span>العودة إلى لوحة رئيس القسم العلمي</span>
            </button>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setPrintDocKey('transcript');
                  navigate(ScreenId.PrintingPdfViewer);
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span>تصدير كشف الدرجات PDF</span>
              </button>
              {activeGradeSheet.submittedByProfessor && !activeGradeSheet.approved && (
                <button
                  type="button"
                  onClick={() => approveDeptGradeSheet(activeGradeSheet.code)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <span>اعتماد القسم وإحالة للدراسة والامتحانات</span>
                </button>
              )}
            </div>
          </div>

          <section
            aria-label="ملخص كشف الدرجات"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-light-outline-variant"
          >
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">رمز المقرر</span>
              <span className="font-mono text-headline-sm text-light-primary">{activeGradeSheet.code}</span>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                {activeGradeSheet.instructor}
              </span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">عدد الطلبة بالكشف</span>
              <span className="font-mono text-headline-sm text-light-on-surface tabular-nums">
                {activeGradeSheet.studentCount} طالباً
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                مقيدون بنظام الفصل الحالي
              </span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">نسبة النجاح المحسوبة</span>
              <span className="font-mono text-headline-sm text-success tabular-nums">
                {activeGradeSheet.passRate}
              </span>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                الحد النظامي للاجتياز 70%
              </span>
            </div>
            <div className="p-gutter-lg flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">مسار الاعتماد</span>
              <div>
                <Badge
                  variant={
                    activeGradeSheet.examsOfficeApproved
                      ? 'success'
                      : activeGradeSheet.approved
                        ? 'secondary'
                        : 'warning'
                  }
                >
                  {activeGradeSheet.examsOfficeApproved
                    ? 'معتمد ومقفل نهائياً'
                    : activeGradeSheet.approved
                      ? 'محال للدراسة والامتحانات'
                      : 'مرفوع بانتظار اعتماد القسم'}
                </Badge>
              </div>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                حوكمة اللائحة 501
              </span>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  سجل درجات الطلبة التفصيلي
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  اضغط على «فتح ملف الطالب» للانتقال إلى السجل الأكاديمي والبحثي الكامل لأي طالب.
                </p>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                {liveSheetRows.length} سجل مرصود متطابق
              </span>
            </header>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      رقم القيد والطالب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      أعمال الفصل (40)
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الامتحان النهائي (60)
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المجموع والتقدير
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      ملف الطالب
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {liveSheetRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                        هذا الكشف معتمد إحصائياً ({activeGradeSheet.studentCount} طالباً، نسبة النجاح {activeGradeSheet.passRate}) وتُحفظ كشوفه التفصيلية في أرشيف أستاذ المادة وقسم الدراسة والامتحانات.
                      </td>
                    </tr>
                  ) : (
                    liveSheetRows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {row.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {row.studentId} · {row.programName}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {row.coursework} / 40
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-md tabular-nums">
                          {row.finalExam} / 60
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex items-center gap-gutter-sm">
                            <span className="font-mono text-body-md font-medium tabular-nums">
                              {row.score} ({row.letter})
                            </span>
                            <Badge variant={row.score >= 70 ? 'success' : 'warning'}>
                              {row.status}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <button
                            type="button"
                            onClick={() =>
                              openStudentFilePage(
                                row.studentId,
                                ScreenId.DepartmentSchoolDashboard,
                                'transcript',
                              )
                            }
                            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap shrink-0"
                          >
                            فتح ملف الطالب
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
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
      role={PortalRole.Department}
      title="لوحة رئيس القسم العلمي"
      subtitle="قسم هندسة البرمجيات (مدرسة العلوم التطبيقية والهندسية) — اعتماد قيد الطلبة، إخطار المنسقين، متابعة الملفات البحثية، ورفع الإحالات لمجلس المدرسة"
    >
      <RoleDirectorCue
        role={PortalRole.Department}
        activeEpisodeLabel="الحلقات 1 و 3 و 4 و 5: اعتماد القيد، إحالات المنسقين، كشوف الدرجات، وإجراءات 501"
        actions={[
          {
            id: 'dept_enroll',
            label: 'اعتماد قيد الطلبة',
            statusText:
              pendingEnrollmentCount > 0
                ? `${pendingEnrollmentCount} طلب قيد معلق`
                : 'جميع الطلبات معتمدة',
            urgent: pendingEnrollmentCount > 0,
            done: pendingEnrollmentCount === 0,
            onClick: () => setActiveTab('enrollment'),
          },
          {
            id: 'dept_coord',
            label: 'إحالات منسقي البرامج',
            statusText:
              pendingReferralsCount > 0
                ? `${pendingReferralsCount} توصيفات ومعادلات مرفوعة`
                : 'تم البت في كل الإحالات',
            urgent: pendingReferralsCount > 0,
            done: pendingReferralsCount === 0,
            onClick: () => setActiveTab('coordinators'),
          },
          {
            id: 'dept_grades',
            label: 'تصديق كشوف الدرجات',
            statusText: `${
              deptGradeSheets.filter((s) => s.submittedByProfessor && !s.approved).length
            } كشف بانتظار التصديق`,
            urgent: deptGradeSheets.some((s) => s.submittedByProfessor && !s.approved),
            done: deptGradeSheets.every((s) => !s.submittedByProfessor || s.approved),
            onClick: () => setActiveTab('grades'),
          },
          {
            id: 'dept_501',
            label: 'الطلبات وإجراءات 501',
            statusText:
              pendingDeptInboxCount > 0
                ? `${pendingDeptInboxCount} معاملات واردة للقسم`
                : 'صندوق المعاملات منجز',
            urgent: pendingDeptInboxCount > 0,
            done: pendingDeptInboxCount === 0,
            onClick: () => setActiveTab('requests'),
          },
        ]}
      />

      {/* Interactive Scientific Department KPIs */}
      <section
        aria-label="مؤشرات القسم العلمي"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          aria-pressed={activeTab === 'coordinators'}
          onClick={() => setActiveTab('coordinators')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'coordinators'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              البرامج ومنسقوها
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              school
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {coordinatorAssignments.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              برامج بمنسقين مكلفين
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            {pendingReferralsCount} إحالة من المنسقين بانتظار الاعتماد
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'enrollment'}
          onClick={() => setActiveTab('enrollment')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'enrollment'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              قيد الطلبة والجدول الفصلي
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              event_available
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {pendingEnrollmentCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              طلبات قيد معلقة
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            {isEnrollmentCalendarWindowOpen
              ? 'النافذة الأكاديمية مفتوحة للاعتماد'
              : 'النافذة الأكاديمية مغلقة حالياً'}
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'students'}
          onClick={() => setActiveTab('students')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'students'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              ملفات الطلبة والبحث
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              folder_shared
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {departmentStudentFiles.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              ملفاً دراسياً وبحثياً
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            {departmentStudentFiles.filter((f) => f.researchProgress >= 80).length} باحثين في المرحلة النهائية
          </p>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'grades'}
          onClick={() => setActiveTab('grades')}
          className={`text-right h-full rounded-md border p-gutter-lg flex flex-col justify-between gap-gutter-sm transition-colors duration-state-change ${
            activeTab === 'grades'
              ? 'border-light-primary bg-light-primary/5'
              : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
          }`}
        >
          <header className="w-full flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              كشوف الدرجات المرفوعة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              grading
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {deptGradeSheets.filter((s) => s.submittedByProfessor && !s.approved).length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              بانتظار اعتماد القسم (من {deptGradeSheets.filter((s) => s.submittedByProfessor).length} مرفوعاً)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            تُحال لقسم الدراسة والامتحانات بعد اعتماد القسم
          </p>
        </button>
      </section>

      {/* Workspace Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام لوحة رئيس القسم العلمي"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          {[
            { id: 'enrollment' as const, label: 'اعتماد قيد المواد والجدول الفصلي' },
            { id: 'students' as const, label: 'ملفات الطلبة وكشوف الدرجات والبحث' },
            { id: 'coordinators' as const, label: 'منسقو البرامج والإحالات' },
            { id: 'grades' as const, label: 'اعتماد كشوف الدرجات' },
            { id: 'committees' as const, label: 'مقترحات الرسائل واللجان' },
            {
              id: 'requests' as const,
              label:
                pendingDeptInboxCount > 0
                  ? `الطلبات وإجراءات 501 الواردة (${pendingDeptInboxCount})`
                  : 'الطلبات وإجراءات 501 الواردة',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === tab.id
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Course Enrollment Approval Governed by Semester Schedule & Academic Calendar */}
        {activeTab === 'enrollment' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    المواعيد الأكاديمية المعتمدة لقيد المواد — فصل الخريف 2026
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    يُشترط لاعتماد قيد أي طالب انفتاح مرحلة التسجيل أو الإضافة والحذف في التقويم الأكاديمي وخلو الجدول من التعارضات
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Badge variant={isEnrollmentCalendarWindowOpen ? 'success' : 'error'}>
                    {isEnrollmentCalendarWindowOpen
                      ? 'نافذة الاعتماد مفتوحة ضمن المواعيد'
                      : 'نافذة الاعتماد مغلقة (خارج المواعيد)'}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => navigate(ScreenId.DepartmentCourseEnrollment)}
                    className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
                  >
                    <span className="font-label text-label-md">واجهة الاعتماد الكاملة وتقارير التسجيل</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {registrationPhase && (
                  <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                    <div>
                      <span className="font-body text-body-md text-light-on-surface block">
                        {registrationPhase.name}
                      </span>
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        من {registrationPhase.startDate} إلى {registrationPhase.endDate}
                      </span>
                    </div>
                    <Badge variant={registrationPhase.state === 'open' ? 'success' : 'warning'}>
                      {registrationPhase.state === 'open'
                        ? 'مفتوحة'
                        : registrationPhase.state === 'closed'
                          ? 'مغلقة'
                          : 'مجدولة'}
                    </Badge>
                  </div>
                )}
                {addDropPhase && (
                  <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                    <div>
                      <span className="font-body text-body-md text-light-on-surface block">
                        {addDropPhase.name}
                      </span>
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        من {addDropPhase.startDate} إلى {addDropPhase.endDate}
                      </span>
                    </div>
                    <Badge variant={addDropPhase.state === 'open' ? 'success' : 'warning'}>
                      {addDropPhase.state === 'open'
                        ? 'مفتوحة'
                        : addDropPhase.state === 'closed'
                          ? 'مغلقة'
                          : 'مجدولة'}
                    </Badge>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  إخطار منسقي البرامج عند الاعتماد أو الرفض:{' '}
                  <strong className={autoNotifyCoordinators ? 'text-success' : 'text-warning'}>
                    {autoNotifyCoordinators ? 'تلقائي ومفعّل' : 'يدوي'}
                  </strong>{' '}
                  · التنبيهات المرسلة: {coordinatorAlerts.length} (
                  {coordinatorAlerts.filter((a) => !a.acknowledged).length} بانتظار الاطلاع)
                </span>
                <button
                  type="button"
                  onClick={() => navigate(ScreenId.DepartmentCourseEnrollment)}
                  className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0"
                >
                  إدارة التنبيهات وتقارير التسجيل
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-md">
              {studentEnrollmentQueue.map((req) => {
                const totalCredits = req.courses.reduce((acc, c) => acc + c.credits, 0);
                const canApprove =
                  isEnrollmentCalendarWindowOpen &&
                  !req.hasScheduleConflict &&
                  req.deptStatus !== 'approved';
                return (
                  <article
                    key={req.studentId}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
                      <div>
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <h3 className="font-title text-title-lg text-light-on-surface">
                            {req.studentName}
                          </h3>
                          <span className="font-mono text-mono-md text-light-primary tabular-nums">
                            {req.studentId}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {req.programName} • المعدل التراكمي {req.gpa} • إجمالي الساعات: {totalCredits} ساعة •{' '}
                          {req.advisorStatus}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <Badge variant={req.hasScheduleConflict ? 'error' : 'success'}>
                          {req.conflictNote}
                        </Badge>
                        <Badge
                          variant={
                            req.deptStatus === 'approved'
                              ? 'success'
                              : req.deptStatus === 'returned'
                                ? 'error'
                                : 'warning'
                          }
                        >
                          {req.deptStatus === 'approved'
                            ? 'معتمد من القسم'
                            : req.deptStatus === 'returned'
                              ? 'مُرجع للطالب'
                              : 'بانتظار اعتماد القسم'}
                        </Badge>
                      </div>
                    </header>

                    {/* Scheduled Courses Table */}
                    <div className="w-full overflow-x-auto bg-light-surface-container-low border border-light-outline-variant rounded">
                      <table className="w-full text-right border-collapse">
                        <thead>
                          <tr className="border-b border-light-outline-variant">
                            <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              المقرر
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              الساعات
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              الموعد في الجدول الفصلي
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              القاعة
                            </th>
                            <th scope="col" className="px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              الأستاذ
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {req.courses.map((course, idx) => (
                            <tr key={`${course.code}-${course.groupCode || 'single'}-${idx}`}>
                              <td className="px-gutter-md py-gutter-xs font-body text-body-sm">
                                <span className="font-mono text-light-primary">{course.code}</span> —{' '}
                                {course.name}
                              </td>
                              <td className="px-gutter-md py-gutter-xs font-mono text-body-sm tabular-nums">
                                {course.credits}
                              </td>
                              <td className="px-gutter-md py-gutter-xs font-body text-body-sm">
                                {course.schedule}
                              </td>
                              <td className="px-gutter-md py-gutter-xs font-body text-body-sm">
                                {course.room}
                              </td>
                              <td className="px-gutter-md py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                                {course.instructor}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {!isEnrollmentCalendarWindowOpen
                          ? 'التسجيل مغلق حالياً في التقويم الأكاديمي — يرجى فتح المرحلة من إدارة التقويم للاعتماد'
                          : 'النصاب والجدول الفصلي مطابقان لضوابط اللائحة 501 (6 – 12 ساعة)'}
                      </span>
                      {req.deptStatus !== 'pending' ? (
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => notifyCoordinatorForEnrollment(req.studentId)}
                            className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
                          >
                            <span className="font-label text-label-md">إرسال تنبيه لمنسق البرنامج</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            disabled={!canApprove}
                            onClick={() => approveStudentCourseEnrollment(req.studentId, 'approved')}
                            className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <span className="font-label text-label-md">
                              اعتماد القيد وفق الجدول والمواعيد
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => approveStudentCourseEnrollment(req.studentId, 'returned')}
                            className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                          >
                            <span className="font-label text-label-md">رفض / إرجاع للمراجعة</span>
                          </button>
                        </div>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 2: Student Files, Transcripts & Research Progress */}
        {activeTab === 'students' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="ابحث باسم الطالب أو الرقم الجامعي..."
                  aria-label="بحث في ملفات الطلبة"
                  className="w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
                />
                <SearchableSelect
                  aria-label="تصفية حسب البرنامج العلمي"
                  value={studentProgramFilter}
                  onChange={(e) =>
                    setStudentProgramFilter(e.target.value as 'all' | 'msc' | 'phd' | 'diploma')
                  }
                  searchPlaceholder="ابحث في البرامج العلمية..."
                  className="min-w-[200px]"
                >
                  <option value="all">جميع برامج القسم</option>
                  <option value="msc">ماجستير هندسة البرمجيات</option>
                  <option value="phd">دكتوراه علوم الحاسوب</option>
                  <option value="diploma">دبلوم عالي الأمن السيبراني</option>
                </SearchableSelect>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                عرض {filteredStudents.length} من أصل {departmentStudentFiles.length} ملفات طلبة
              </span>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطالب والرقم الجامعي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      البرنامج والحالة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الساعات والمعدل
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      إنجاز المرحلة البحثية
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الملف وكشف الدرجات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredStudents.map((student) => (
                    <tr
                      key={student.studentId}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {student.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {student.studentId}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-sm text-light-on-surface">
                            {student.programName}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {student.academicStatus}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums">
                        <div className="flex flex-col">
                          <span>
                            {student.completedCredits} / {student.requiredCredits} ساعة
                          </span>
                          <span className="text-light-primary">المعدل: {student.gpa}</span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md min-w-[220px]">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-body-sm">
                            <span className="font-body text-light-on-surface-variant">
                              {student.researchStage}
                            </span>
                            <span className="font-mono text-light-primary tabular-nums">
                              {student.researchProgress}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                            <div
                              className="h-full bg-light-primary transition-all"
                              style={{ width: `${student.researchProgress}%` }}
                            />
                          </div>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            المشرف: {student.supervisorName} • الاستلال: {student.plagiarismRate}%
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <button
                          type="button"
                          onClick={() =>
                            openStudentFilePage(
                              student.studentId,
                              ScreenId.DepartmentSchoolDashboard,
                              'overview',
                            )
                          }
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">فتح ملف الطالب الكامل</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Program Coordinators Reporting to Head of Department + Referrals */}
        {activeTab === 'coordinators' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Coordinator Delegation Cards */}
            <div className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  منسقو البرامج العلمية التابعون للقسم
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تكليف منسقي البرامج الأكاديمية (ماجستير / دكتوراه / دبلوم عالي) ومتابعة إحالاتهم للقسم
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                {coordinatorAssignments.map((assign) => (
                  <article
                    key={assign.programKey}
                    className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-mono text-label-sm text-light-primary">
                          {assign.coordinatorId}
                        </span>
                        <Badge variant="success">مكلّف رسمياً</Badge>
                      </div>
                      <h3 className="font-title text-title-md text-light-on-surface">
                        {assign.programName}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {assign.studentCount} طالباً • {assign.activeCourses} مقرراً بالخطة
                      </p>
                    </div>
                    <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                      <label
                        htmlFor={`coord-${assign.programKey}`}
                        className="font-label text-label-sm text-light-on-surface-variant"
                      >
                        المنسق المكلّف للبرنامج:
                      </label>
                      <SearchableSelect
                        id={`coord-${assign.programKey}`}
                        value={assign.coordinatorName}
                        onChange={(e) => assignProgramCoordinator(assign.programKey, e.target.value)}
                        searchPlaceholder="ابحث باسم المنسق..."
                        className="w-full"
                      >
                        {COORDINATOR_CANDIDATES.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </SearchableSelect>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Syllabus Referrals from Coordinators */}
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                توصيات توصيف المقررات المحالة من منسقي البرامج
              </h2>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المقرر والبرنامج
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        منسق المقرر
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة الإحالة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        قرار رئيس القسم
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {coordinatorSyllabi.map((item, idx) => (
                      <tr key={`${item.code}-${idx}`} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md block">{item.title}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {item.programName} • تحديث {item.updatedAt}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                          {item.courseCoordinator}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge
                            variant={
                              item.status === 'approved'
                                ? 'success'
                                : item.status === 'recommended'
                                  ? 'secondary'
                                  : 'warning'
                            }
                          >
                            {item.status === 'approved'
                              ? 'معتمد من رئيس القسم'
                              : item.status === 'recommended'
                                ? 'مُحال من المنسق للاعتماد'
                                : 'قيد المراجعة عند المنسق'}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {item.status === 'approved' ? (
                            <span className="font-body text-body-sm text-success">تم الاعتماد</span>
                          ) : item.status === 'recommended' ? (
                            <button
                              type="button"
                              onClick={() => approveSyllabusByDept(item.code)}
                              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
                            >
                              اعتماد التوصيف نهائياً
                            </button>
                          ) : (
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              بانتظار توصية المنسق
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Equivalency & Advising Referrals from Coordinators */}
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                معادلة المواد والخطط الفردية المحالة من منسقي البرامج
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {coordinatorEquivalencies.map((eq) => (
                  <article
                    key={eq.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-gutter-sm mb-1">
                        <h3 className="font-title text-title-md text-light-on-surface">
                          {eq.studentName}
                        </h3>
                        <Badge
                          variant={
                            eq.status === 'approved'
                              ? 'success'
                              : eq.status === 'recommended'
                                ? 'secondary'
                                : 'warning'
                          }
                        >
                          {eq.status === 'approved'
                            ? 'معتمد من القسم'
                            : eq.status === 'recommended'
                              ? 'مُحال بتوصية المنسق'
                              : 'لدى منسق البرنامج'}
                        </Badge>
                      </div>
                      <span className="font-mono text-body-sm text-light-primary block mb-2">
                        {eq.studentId} • {eq.transferSource}
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {eq.details}
                      </p>
                    </div>
                    <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end">
                      {eq.status === 'approved' ? (
                        <span className="font-body text-body-sm text-success">
                          صادر قرار الاعتماد من القسم
                        </span>
                      ) : eq.status === 'recommended' ? (
                        <button
                          type="button"
                          onClick={() => approveEquivalencyByDept(eq.id)}
                          className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
                        >
                          اعتماد المعادلة وإصدار القرار
                        </button>
                      ) : (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          بانتظار توصية منسق البرنامج
                        </span>
                      )}
                    </footer>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Grade Sheets Pending Department Approval */}
        {activeTab === 'grades' && (
          <section aria-label="كشوف الدرجات المرفوعة للاعتماد" className="flex flex-col gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                كشوف الدرجات المرفوعة من الأساتذة
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                يُعتمد الكشف المرفوع من أستاذ المقرر عبر مجلس القسم العلمي أولاً، ثم يُحال لقسم الدراسة والامتحانات للاعتماد والقفل النهائي
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
              {deptGradeSheets.map((sheet, idx) => {
                const statusBadge = sheet.examsOfficeApproved
                  ? { variant: 'success' as const, label: 'معتمد نهائياً (الدراسة والامتحانات)' }
                  : sheet.approved
                    ? { variant: 'secondary' as const, label: 'معتمد من القسم • بانتظار الدراسة والامتحانات' }
                    : sheet.submittedByProfessor
                      ? { variant: 'warning' as const, label: 'مرفوع — بانتظار اعتماد القسم' }
                      : { variant: 'warning' as const, label: 'بانتظار رفع الأستاذ' };

                return (
                  <article
                    key={`${sheet.code}-${idx}`}
                    className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div>
                        <h3 className="font-title text-title-lg text-light-on-surface">
                          {sheet.title}
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          أستاذ المادة: {sheet.instructor} • {sheet.studentCount} طالباً • نسبة النجاح{' '}
                          {sheet.passRate}
                        </p>
                      </div>
                      <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                    </header>
                    <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                      {!sheet.submittedByProfessor ? (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          لم يرفع أستاذ المقرر كشف الدرجات بعد
                        </span>
                      ) : !sheet.approved ? (
                        <button
                          type="button"
                          onClick={() => approveDeptGradeSheet(sheet.code)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                        >
                          <span className="font-label text-label-lg">
                            اعتماد القسم وإحالة للدراسة والامتحانات
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveGradeSheetCode(sheet.code)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <span className="font-label text-label-lg">
                            {sheet.examsOfficeApproved ? 'استعراض الكشف المعتمد' : 'استعراض وتدقيق الكشف'}
                          </span>
                        </button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Tab 5: Committee & Thesis Proposals Table */}
        {activeTab === 'committees' && (
          <section aria-label="اعتماد مقترحات الرسائل ولجان المناقشة" className="flex flex-col gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                اعتماد مقترحات الرسائل العلمية ولجان المناقشة
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                مراجعة قرارات القسم العلمي وإحالتها لاعتماد عميد المدرسة والدراسات العليا
              </p>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطالب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      نوع الطلب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المشرف واللجنة المقترحة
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
                  {committeeProposals.map((prop) => (
                    <tr
                      key={prop.id}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {prop.studentName}
                          </span>
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            {prop.studentId}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {prop.requestType}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {prop.committeeDetails}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={prop.approved ? 'success' : 'warning'}>{prop.statusLabel}</Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {prop.approved ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            تم إصدار القرار
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => approveCommitteeProposal(prop.id)}
                            className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                          >
                            <span className="font-label text-label-md">{prop.actionLabel}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 6: Incoming Student Requests & Regulation 501 Actions */}
        {activeTab === 'requests' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Incoming Requests */}
            <section aria-label="الطلبات الإلكترونية الواردة للقسم" className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  الطلبات الإلكترونية المحالة للقسم واللجنة العلمية
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  مراجعة الطلبات المقدمة من الطلبة (إيقاف القيد، معادلة المقررات، ومقترحات تعديل العنوان) والبت فيها مباشرة
                </p>
              </div>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المرجع
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        نوع الطلب
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الجهة المحال إليها
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الحالة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        قرار القسم
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {deptRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                          {req.id}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                          {req.title}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {req.department}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={req.status === 'pending' ? 'warning' : 'success'}>
                            {req.statusLabel}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {req.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() =>
                                processElectronicRequest(
                                  req.id,
                                  'approved',
                                  'معتمد من القسم العلمي',
                                  'د. علي الترهوني (DEPT-SE-01)',
                                )
                              }
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                            >
                              <span className="font-label text-label-md">اعتماد وإصدار الموافقة</span>
                            </button>
                          ) : (
                            <span className="font-body text-body-sm text-success">تمت المعالجة والاعتماد</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Incoming Regulation 501 Academic Actions */}
            <section aria-label="إجراءات اللائحة 501 المحالة لمجلس القسم" className="flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  طلبات الانسحاب وتأجيل القيد (المادة 18 — اللائحة 501)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  البت في معاملات الانسحاب الجزئي وإيقاف القيد المؤقت الواردة من بوابة الطالب وإشعار الطالب فوراً
                </p>
              </div>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        رقم المعاملة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        بيان الإجراء والملاحظات
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        التاريخ
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الحالة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        قرار مجلس القسم
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {deptAcademicActions.map((act) => (
                      <tr key={act.id} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                          {act.id}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {act.title}
                          </span>
                          {act.notes && (
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {act.notes}
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums text-light-on-surface-variant">
                          {act.date}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge
                            variant={
                              act.status === 'approved'
                                ? 'success'
                                : act.status === 'rejected'
                                  ? 'error'
                                  : act.status === 'under_review'
                                    ? 'secondary'
                                    : 'warning'
                            }
                          >
                            {act.statusLabel}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          {act.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateAcademicActionStatus(
                                  act.id,
                                  'under_review',
                                  'توصية القسم — محال للدراسة والامتحانات',
                                  {
                                    actorLabel: 'د. علي الترهوني (DEPT-SE-01)',
                                    notifyStudent: true,
                                  },
                                )
                              }
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                            >
                              <span className="font-label text-label-md">توصية وإحالة للدراسة والامتحانات (501)</span>
                            </button>
                          ) : act.status === 'under_review' ? (
                            <span className="font-body text-body-sm text-light-secondary">محال للدراسة والامتحانات للبت النهائي</span>
                          ) : act.status === 'rejected' ? (
                            <span className="font-body text-body-sm text-light-error">مرفوض وفق اللائحة</span>
                          ) : (
                            <span className="font-body text-body-sm text-success">معتمد إلكترونياً</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
