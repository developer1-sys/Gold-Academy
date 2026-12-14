import { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { usePortal } from '../context/PortalContext';
import { INITIAL_GRADUATE_STUDENT_FILES } from '../data/initialData';
import { PortalRole, ScreenId } from '../types/portal';
import { evaluateGraduateDocumentEligibility } from '../utils/graduationEligibility';

export function RegistrarAlumniPortal() {
  const {
    navigate,
    alumniCandidates,
    issueAlumniCertificate,
    admissions,
    issueAdmissionUniversityId,
    requests,
    processElectronicRequest,
    openStudentFilePage,
    departmentStudentFiles,
    financeAccounts,
    studentLifecycleCards,
    deptGradeSheets,
    academicEngineConfig,
    invoices,
    tuitionPaid,
    libraryDeposited,
    transcript,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<'alumni' | 'admissions' | 'requests'>('alumni');

  const mergedStudentFiles = [
    ...departmentStudentFiles,
    ...INITIAL_GRADUATE_STUDENT_FILES.filter(
      (g) => !departmentStudentFiles.some((d) => d.studentId === g.studentId),
    ),
  ];

  const getCandidateEligibility = (studentId: string) => {
    const file = mergedStudentFiles.find((f) => f.studentId === studentId);
    const alumniRecord = alumniCandidates.find((a) => a.studentId === studentId);
    const financeAccount = financeAccounts.find((a) => a.studentId === studentId);
    const lifecycleCard = studentLifecycleCards.find((c) => c.studentId === studentId);
    return evaluateGraduateDocumentEligibility({
      studentId,
      studentFile: file,
      alumniRecord,
      financeAccount,
      lifecycleCard,
      deptGradeSheets,
      engineConfig: academicEngineConfig,
      isPrimaryStudent: studentId === 'LA-2025-1042',
      primaryInvoices: invoices,
      primaryTuitionPaid: tuitionPaid,
      primaryLibraryDeposited: libraryDeposited,
      primaryTranscript: transcript,
    });
  };

  const pendingAdmissionsCount = admissions.filter((a) => !a.assignedUniversityId).length;
  const registrarRequests = requests.filter((r) => r.department.includes('المسجل'));
  const pendingRegistrarReqCount = registrarRequests.filter((r) => r.status === 'pending').length;

  return (
    <PortalLayout
      role={PortalRole.Registrar}
      title="بوابة المسجل العام وشؤون الخريجين"
      subtitle="إصدار الأرقام الجامعية، التوثيق الإلكتروني للشهادات، واعتماد براءة الذمة النهائية"
    >
      {/* Role Director Cue */}
      <RoleDirectorCue
        role={PortalRole.Registrar}
        activeEpisodeLabel="الحلقات 1 و 2 و 6: التقويم، القبول وإصدار البطاقة الذكية، واعتماد التخرج"
        actions={[
          {
            id: 'reg_admissions',
            label: 'إصدار الأرقام الجامعية',
            statusText:
              pendingAdmissionsCount > 0
                ? `${pendingAdmissionsCount} ملفات بانتظار القيد`
                : 'جميع المقبولين مقيدون',
            urgent: pendingAdmissionsCount > 0,
            done: pendingAdmissionsCount === 0,
            onClick: () => setActiveTab('admissions'),
          },
          {
            id: 'reg_calendar',
            label: 'التقويم الأكاديمي والنوافذ',
            statusText: 'فتح وإغلاق مراحل التسجيل والامتحانات',
            onClick: () => navigate(ScreenId.AcademicCalendarTerms),
          },
          {
            id: 'reg_smart_cards',
            label: 'البطاقات الذكية والتحقق (QR)',
            statusText: 'ربط البطاقات بسجلات الطلبة والتدريس',
            onClick: () => navigate(ScreenId.SmartIdCards),
          },
          {
            id: 'reg_alumni_qr',
            label: 'إصدار شهادات التخرج (QR)',
            statusText: `${alumniCandidates.filter((c) => !c.certificateIssued && getCandidateEligibility(c.studentId).eligible).length} جاهز للإصدار`,
            onClick: () => setActiveTab('alumni'),
          },
        ]}
      />

      {/* Registrar & Alumni KPIs */}
      <section
        aria-label="مؤشرات التسجيل والخريجين"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              ملفات القبول الجديدة
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              person_add
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {pendingAdmissionsCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              طلب تنسيب (من أصل {admissions.length})
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            {pendingAdmissionsCount > 0 ? 'جاهزة لإصدار الرقم الجامعي' : 'تم إصدار القيد لجميع الملفات'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">مرشحو التخرج</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              school
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {alumniCandidates.filter((c) => c.clearanceComplete).length} / {alumniCandidates.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">خريجين</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            أتموا المناقشة وبراءة الذمة
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              طلبات الإفادات الموثقة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              qr_code_2
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {registrarRequests.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              معاملة ({pendingRegistrarReqCount} قيد المراجعة)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            تصدر بختم رقمي ورمز تحقق
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي الخريجين الموثقين
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              workspace_premium
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {142 + alumniCandidates.filter((c) => c.certificateIssued).length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              خريجاً (2026)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            ماجستير ودكتوراه في جميع المدارس
          </p>
        </article>
      </section>

      {/* Tabs: Alumni Graduation & Clearance / New Admissions */}
      <section className="w-full flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div
            role="tablist"
            aria-label="أقسام المسجل العام والخريجين"
            className="flex items-center gap-gutter-lg overflow-x-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'alumni'}
              onClick={() => setActiveTab('alumni')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'alumni'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              اعتماد الخريجين وإصدار الشهادات
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'admissions'}
              onClick={() => setActiveTab('admissions')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'admissions'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              القبول والتنسيب وإصدار القيد
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'requests'}
              onClick={() => setActiveTab('requests')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'requests'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {pendingRegistrarReqCount > 0
                ? `معاملات الطلبة والإفادات (${pendingRegistrarReqCount})`
                : 'معاملات الطلبة والإفادات'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => navigate(ScreenId.AcademicCalendarTerms)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              التقويم الأكاديمي
            </button>
            <button
              type="button"
              onClick={() => navigate(ScreenId.TranscriptProgressAlumni)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              كشف الدرجات والتقدم
            </button>
            <button
              type="button"
              onClick={() => navigate(ScreenId.PrintingPdfViewer)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              مركز الطباعة PDF
            </button>
            <button
              type="button"
              onClick={() => navigate(ScreenId.SmartIdCards)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              البطاقات الذكية (QR)
            </button>
            <button
              type="button"
              onClick={() => navigate(ScreenId.AlumniManagement)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              التحقق وإدارة الخريجين
            </button>
          </div>
        </div>

        {/* Panel 1: Alumni Graduation */}
        {activeTab === 'alumni' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الرقم الجامعي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الخريج والبرنامج
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المعدل التراكمي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    براءة الذمة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإجراء
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {alumniCandidates.map((cand) => {
                  const elig = getCandidateEligibility(cand.studentId);
                  return (
                    <tr
                      key={cand.studentId}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {cand.studentId}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {cand.name}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {cand.program}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                        {cand.gpa}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={elig.eligible ? 'success' : 'warning'}>
                          {elig.eligible
                            ? `مستوفٍ (5/5) · ${cand.clearanceLabel}`
                            : `${elig.passedCount}/5 شروط · ${cand.clearanceLabel}`}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {elig.eligible ? (
                          cand.certificateIssued ? (
                            <button
                              type="button"
                              onClick={() =>
                                openStudentFilePage(
                                  cand.studentId,
                                  ScreenId.RegistrarAlumniPortal,
                                  'certificate',
                                )
                              }
                              className="font-mono text-body-sm text-success hover:underline"
                            >
                              تم الإصدار • {cand.qrCode} (عرض وطباعة)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => issueAlumniCertificate(cand.studentId)}
                              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                qr_code_2
                              </span>
                              <span className="font-label text-label-md">إصدار الشهادة الموثقة</span>
                            </button>
                          )
                        ) : (
                          <span className="font-body text-body-xs text-light-error block">
                            مقفل: {elig.blockingReasonsAr[0] || 'بانتظار استيفاء شروط التخرج والسداد'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Panel 2: Admissions */}
        {activeTab === 'admissions' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الرقم الوطني
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المتقدم
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المدرسة والبرنامج
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    استيفاء شروط 501
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإجراء
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {admissions.map((app) => (
                  <tr
                    key={app.nationalId}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {app.nationalId}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">{app.name}</td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                      {app.program}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant="success">{app.eligibilityLabel}</Badge>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {app.assignedUniversityId ? (
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <span className="font-mono text-body-sm text-success tabular-nums">
                            رقم القيد: {app.assignedUniversityId}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate(ScreenId.SmartIdCards)}
                            className="font-label text-label-sm text-light-primary hover:underline"
                          >
                            عرض البطاقة الذكية
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => issueAdmissionUniversityId(app.nationalId)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">إصدار قيد ورقم جامعي</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Panel 3: Electronic Requests & Certificates */}
        {activeTab === 'requests' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    رقم المعاملة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإفادة / الكشف المطلوب
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الجهة المختصة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الحالة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    إجراء المسجل العام
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {registrarRequests.map((req) => (
                  <tr
                    key={req.id}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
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
                              'ready',
                              'جاهزة للتحميل ومصدّقة بـ QR',
                              'أ. مروان القماطي (REG-ADMIN-02)',
                            )
                          }
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">إصدار واعتماد بختم المسجل</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(ScreenId.PrintingPdfViewer)}
                          className="font-label text-label-md text-light-primary hover:underline"
                        >
                          معاينة وطباعة الوثيقة
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PortalLayout>
  );
}
