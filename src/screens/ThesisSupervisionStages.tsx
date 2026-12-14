import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

export function ThesisSupervisionStages() {
  const {
    supervisionTrack,
    setSupervisionTrack,
    supervisionReports,
    addSupervisionReport,
    thesisProgress,
    libraryDeposited,
    supervisedStudents,
    recommendStudentForDefense,
  } = usePortal();

  const ahmedSupervised = supervisedStudents.find((s) => s.id === 'LA-2025-1042');
  const abdulrahmanSupervised = supervisedStudents.find((s) => s.id === 'LA-2023-0398');

  const [reportTitle, setReportTitle] = useState('التقرير الفصلي الثالث (النتائج والاختبار)');
  const [reportProgress, setReportProgress] = useState(90);
  const [reportNotes, setReportNotes] = useState(
    'التزام منتظم بالخطة البحثية وجاهز للمراجعة النهائية.'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim()) return;
    addSupervisionReport(reportTitle.trim(), Number(reportProgress), reportNotes.trim());
  };

  return (
    <PortalLayout
      role={PortalRole.Supervisor}
      title="الإشراف ومراحل رسالة الماجستير والدكتوراه"
      subtitle="متابعة المسار البحثي، التقارير الدورية، الامتحان الشامل، ولجان المناقشة وفق اللائحة 501"
    >
      {/* Degree Track Tabs: MSc Thesis vs PhD Dissertation */}
      <section className="w-full flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="مسارات البحث العلمي"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={supervisionTrack === 'msc'}
            onClick={() => setSupervisionTrack('msc')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              supervisionTrack === 'msc'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            مسار الماجستير (الرسالة العلمية)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={supervisionTrack === 'phd'}
            onClick={() => setSupervisionTrack('phd')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              supervisionTrack === 'phd'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            مسار الدكتوراه (الشامل والأطروحة)
          </button>
        </div>

        {/* Panel 1: MSc Thesis Lifecycle */}
        {supervisionTrack === 'msc' ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  مراحل رسالة الماجستير — أحمد محمد السنوسي (LA-2025-1042)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  المشرف الرئيسي: د. خالد المنصوري • نسبة الإنجاز الكلية: {thesisProgress}% • الإيداع بالمكتبة:{' '}
                  {libraryDeposited ? 'مُودعة إلكترونياً' : 'بانتظار الإيداع'}
                </p>
              </div>
              <Badge variant={ahmedSupervised?.recommendedForDefense ? 'success' : 'secondary'}>
                {ahmedSupervised?.recommendedForDefense ? 'مُجازة للمناقشة' : 'ضمن المدة النظامية'}
              </Badge>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter-sm">
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">1. المقررات التمهيدية</span>
                <span className="font-body text-body-sm">مكتمل (24 ساعة)</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">2. مقترح البحث</span>
                <span className="font-body text-body-sm">معتمد (السيمينار)</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">3. تعيين المشرف</span>
                <span className="font-body text-body-sm">قرار رقم 419</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-light-secondary-container text-light-on-secondary-container border border-light-secondary flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">4. تقارير الإشراف</span>
                <span className="font-body text-body-sm">
                  التقرير {supervisionReports.length + 1} (نشط)
                </span>
              </li>
              <li className="p-gutter-sm rounded-md bg-light-surface-container-low text-light-on-surface-variant flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">5. لجنة المناقشة</span>
                <span className="font-body text-body-sm">تشكيل 3 أعضاء</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-light-surface-container-low text-light-on-surface-variant flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">6. المناقشة والإيداع</span>
                <span className="font-body text-body-sm">المستودع الرقمي</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  مراحل أطروحة الدكتوراه — عبد الرحمن سالم البرعصي (LA-2023-0398)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  المشرف الرئيسي: أ.د. سالم الفيتوري • اجتاز الامتحان الشامل (المادة 27)
                </p>
              </div>
              <Badge variant="success">مرشح للمناقشة</Badge>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter-sm">
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">1. المقررات المتقدمة</span>
                <span className="font-body text-body-sm">مكتمل (18 ساعة)</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">2. الامتحان الشامل</span>
                <span className="font-body text-body-sm">ناجح (تحريري + شفوي)</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">3. خطة الأطروحة</span>
                <span className="font-body text-body-sm">معتمدة من المدرسة</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-success-container text-on-success-container flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">4. النشر العلمي</span>
                <span className="font-body text-body-sm">ورقتان محكمتان</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-light-secondary-container text-light-on-secondary-container border border-light-secondary flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">5. لجنة الممتحنين</span>
                <span className="font-body text-body-sm">5 أعضاء (خارجيان)</span>
              </li>
              <li className="p-gutter-sm rounded-md bg-light-surface-container-low text-light-on-surface-variant flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">6. المناقشة ومنح الدرجة</span>
                <span className="font-body text-body-sm">قرار مجلس الأكاديمية</span>
              </li>
            </ol>
          </div>
        )}
      </section>

      {/* Periodic Supervision Reports & Supervisor Evaluation */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        <div className="xl:col-span-7 flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-title-lg text-light-on-surface">
            سجل تقارير الإشراف والمتابعة الدورية
          </h2>
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    التقرير
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    التاريخ
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الإنجاز
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    قرار المشرف
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {supervisionReports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">{rep.title}</td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {rep.date}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {rep.progress}%
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant="success">{rep.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <article className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header>
            <h2 className="font-headline text-title-lg text-light-on-surface">
              تقييم وتوصية المشرف العلمي
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              ترفع مباشرة لمجلس القسم العلمي
            </p>
          </header>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="report-title" className="font-label text-label-md text-light-on-surface">
                عنوان التقرير الدوري
              </label>
              <input
                id="report-title"
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                required
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="report-progress"
                className="font-label text-label-md text-light-on-surface"
              >
                نسبة الإنجاز المحدثة (%)
              </label>
              <input
                id="report-progress"
                type="number"
                min={0}
                max={100}
                value={reportProgress}
                onChange={(e) => setReportProgress(Number(e.target.value))}
                required
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-light-on-surface tabular-nums focus:border-light-primary focus:ring-light-primary"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="report-notes" className="font-label text-label-md text-light-on-surface">
                ملاحظات المشرف
              </label>
              <textarea
                id="report-notes"
                rows={2}
                value={reportNotes}
                onChange={(e) => setReportNotes(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
            >
              <span className="font-label text-label-lg">اعتماد التقرير وإحالته للقسم</span>
            </button>
          </form>

          {supervisionTrack === 'msc' && thesisProgress >= 90 && (
            <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              {ahmedSupervised?.recommendedForDefense ? (
                <Badge variant="success">تمت إجازة الرسالة وإحالة لجنة المناقشة للقسم</Badge>
              ) : (
                <button
                  type="button"
                  onClick={() => recommendStudentForDefense('LA-2025-1042')}
                  className="w-full inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded border border-light-primary text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <span className="font-label text-label-lg">إجازة رسالة الباحث (LA-2025-1042) للمناقشة</span>
                </button>
              )}
            </div>
          )}

          {supervisionTrack === 'phd' && (
            <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              {abdulrahmanSupervised?.recommendedForDefense ? (
                <Badge variant="success">تمت التوصية بلجنة الممتحنين للدكتوراه</Badge>
              ) : (
                <button
                  type="button"
                  onClick={() => recommendStudentForDefense('LA-2023-0398')}
                  className="w-full inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded border border-light-primary text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <span className="font-label text-label-lg">التوصية بتشكيل لجنة ممتحني الدكتوراه</span>
                </button>
              )}
            </div>
          )}
        </article>
      </section>
    </PortalLayout>
  );
}
