import { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { GpaIntegrityNotice } from '../components/GpaIntegrityNotice';
import { PortalLayout } from '../components/PortalLayout';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ScreenId } from '../types/portal';
import {
  GPA_INTEGRITY_POLICY,
  buildTranscriptRecordKey,
  calculateOfficialGpa,
} from '../utils/gpaCalculator';

export function ExamsAndGrades() {
  const {
    transcript,
    exams,
    setPrintDocKey,
    setPrintStudentId,
    openStudentFilePage,
    navigate,
  } = usePortal();
  const [activeTab, setActiveTab] = useState<'transcript' | 'exams'>('transcript');

  const gpaSummary = useMemo(() => calculateOfficialGpa(transcript), [transcript]);
  const totalDisplayedCredits = gpaSummary.countedCredits + 12;

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="الامتحانات والنتائج والسجل الأكاديمي"
      subtitle="مدرسة العلوم التطبيقية والهندسية — قسم هندسة البرمجيات (ماجستير)"
    >
      {/* GPA & Regulation 501 Standing Summary */}
      <section
        aria-label="ملخص السجل الأكاديمي"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-xl">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="font-label text-label-md text-light-on-surface-variant">
                  المعدل التراكمي العام (GPA)
                </p>
                <span
                  className="material-symbols-outlined text-[16px] text-light-primary"
                  title={GPA_INTEGRITY_POLICY.statementAr}
                  aria-hidden="true"
                >
                  lock
                </span>
              </div>
              <p className="font-mono text-headline-lg text-light-primary tabular-nums">
                {gpaSummary.gpa}{' '}
                <span className="text-body-sm text-light-on-surface-variant">/ 4.00</span>
              </p>
            </div>
            <div>
              <p className="font-label text-label-md text-light-on-surface-variant">التقدير العام</p>
              <p className="font-title text-title-lg text-light-on-surface">
                {gpaSummary.standingLabel}
              </p>
            </div>
            <div>
              <p className="font-label text-label-md text-light-on-surface-variant">
                الساعات المحتسبة
              </p>
              <p className="font-mono text-title-lg text-light-on-surface tabular-nums">
                {totalDisplayedCredits} ساعة
              </p>
            </div>
            <div>
              <p className="font-label text-label-md text-light-on-surface-variant">
                الحد الأدنى للنجاح (501)
              </p>
              <p className="font-mono text-title-lg text-light-on-surface tabular-nums">70% (B-)</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => {
                setPrintStudentId('LA-2025-1042');
                setPrintDocKey('progress');
                navigate(ScreenId.PrintingPdfViewer);
              }}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="font-label text-label-md">تقرير التقدم الدراسي PDF</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openStudentFilePage('LA-2025-1042', ScreenId.ExamsAndGrades, 'transcript')
              }
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                folder_shared
              </span>
              <span className="font-label text-label-lg">استعراض كشف الدرجات الكامل</span>
            </button>
          </div>
        </div>

        <GpaIntegrityNotice supersededCount={gpaSummary.supersededCount} />
      </section>

      {/* Tabs: Cumulative Transcript / Final Exams Schedule */}
      <section className="w-full flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام الامتحانات والنتائج"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'transcript'}
            onClick={() => setActiveTab('transcript')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'transcript'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            السجل الأكاديمي التراكمي
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'exams'}
            onClick={() => setActiveTab('exams')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'exams'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            جدول الامتحانات النهائية
          </button>
        </div>

        {activeTab === 'transcript' ? (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الفصل
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    رمز المقرر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    اسم المقرر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الساعات
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الدرجة / التقدير
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الحالة
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {transcript.map((item, idx) => {
                  const isSuperseded = gpaSummary.supersededKeys.has(
                    buildTranscriptRecordKey(item, idx),
                  );
                  return (
                    <tr
                      key={`${item.term}-${item.code}-${idx}`}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {item.term}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                        {item.code}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {item.name}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                        {item.credits}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                        {item.score} ({item.letter})
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <Badge variant={item.score >= 70 ? 'success' : 'error'}>
                            {item.status}
                          </Badge>
                          {isSuperseded && (
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              (محاولة سابقة مستبدلة بالأحدث)
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    رمز المقرر
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المقرر الدراسي
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تاريخ الامتحان
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    التوقيت والقاعة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    رقم الجلوس
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {exams.map((exam) => (
                  <tr
                    key={exam.code}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {exam.code}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">{exam.name}</td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {exam.date}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                      {exam.timeAndRoom}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-primary tabular-nums">
                      {exam.seatNumber}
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
