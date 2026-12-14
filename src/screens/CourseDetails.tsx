import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

interface AssignmentItem {
  id: string;
  title: string;
  dueDate: string;
  score: string;
  status: 'pending' | 'submitted' | 'graded';
  statusLabel: string;
  feedback?: string;
}

const INITIAL_ASSIGNMENTS: AssignmentItem[] = [
  {
    id: 'ASG-1',
    title: 'إعداد وثيقة متطلبات النظام (SRS)',
    dueDate: '2026/12/15',
    score: '10 درجات',
    status: 'pending',
    statusLabel: 'مطلوب التسليم',
  },
  {
    id: 'ASG-2',
    title: 'نقد ورقة علمية في استخلاص المتطلبات',
    dueDate: '2026/11/28',
    score: '9 / 10',
    status: 'graded',
    statusLabel: 'تم التقييم',
    feedback: 'تحليل ممتاز للمنهجية المقترحة مع استيفاء مراجع IEEE الحديثة.',
  },
  {
    id: 'ASG-3',
    title: 'تحليل أصحاب المصلحة ومصفوفة التتبع',
    dueDate: '2026/11/10',
    score: '5 / 5',
    status: 'submitted',
    statusLabel: 'مكتمل',
  },
];

export function CourseDetails() {
  const { showToast, submitAcademicAction } = usePortal();
  const [activeTab, setActiveTab] = useState<'syllabus' | 'announcements' | 'assignments'>('syllabus');
  const [assignments, setAssignments] = useState<AssignmentItem[]>(INITIAL_ASSIGNMENTS);
  const [uploadTarget, setUploadTarget] = useState<AssignmentItem | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<AssignmentItem | null>(null);
  const [submissionNote, setSubmissionNote] = useState('');
  const [submissionFile, setSubmissionFile] = useState('SRS_Draft_LA-2025-1042.pdf');

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    setAssignments((prev) =>
      prev.map((a) =>
        a.id === uploadTarget.id
          ? { ...a, status: 'submitted', statusLabel: 'تم التسليم' }
          : a,
      ),
    );
    submitAcademicAction({
      category: 'assignment',
      title: `تسليم واجب SE-602: ${uploadTarget.title}`,
      attachmentName: submissionFile,
      notes: submissionNote,
      status: 'submitted',
      statusLabel: 'تم التسليم',
    });
    showToast(`تم رفع وتسليم (${uploadTarget.title}) بنجاح للمقرر SE-602.`);
    setUploadTarget(null);
    setSubmissionNote('');
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="هندسة المتطلبات المتقدمة (SE-602)"
      subtitle="مدرسة العلوم التطبيقية والهندسية — أستاذ المادة: أ.د. خالد المنصوري • قاعة 204 (الأحد 16:00)"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">رمز المقرر والساعات</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">SE-602</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">3 ساعات معتمدة — إجباري</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">أستاذ المقرر</h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              person
            </span>
          </header>
          <span className="font-headline text-title-lg text-light-on-surface">أ.د. خالد المنصوري</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            الساعات المكتبية: الثلاثاء 12:00–14:00
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">إعلانات المقرر</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              campaign
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">3</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">إعلانات حديثة من الأستاذ</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">الواجبات والمهام</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              assignment_turned_in
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">4</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {assignments.filter((a) => a.status === 'pending').length} واجب بانتظار التسليم
          </p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام المقرر الدراسي"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'syllabus'}
            onClick={() => setActiveTab('syllabus')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'syllabus'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            توصيف المقرر والخطة
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'announcements'}
            onClick={() => setActiveTab('announcements')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'announcements'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            إعلانات المقرر (3)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'assignments'}
            onClick={() => setActiveTab('assignments')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'assignments'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            الواجبات والتسليمات (4)
          </button>
        </div>

        {/* Panel 1: Syllabus */}
        {activeTab === 'syllabus' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  أهداف وتوصيف المقرر
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  يتناول المقرر المنهجيات المتقدمة لاستخلاص المتطلبات، نمذجة النظم المعقدة، توثيق المواصفات
                  القياسية (IEEE 29148)، التحقق والمصادقة، وإدارة التغيير في المشاريع البرمجية الكبرى.
                </p>
              </article>
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  توزيع الدرجات وفق اللائحة 501
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm font-body text-body-sm">
                  <div className="p-gutter-sm bg-light-surface-container-low rounded">
                    الامتحان النصفي: <strong className="font-mono">25%</strong>
                  </div>
                  <div className="p-gutter-sm bg-light-surface-container-low rounded">
                    الواجبات والمشروع: <strong className="font-mono">15%</strong>
                  </div>
                  <div className="p-gutter-sm bg-light-surface-container-low rounded">
                    الامتحان النهائي: <strong className="font-mono">60%</strong>
                  </div>
                  <div className="p-gutter-sm bg-success-container text-on-success-container rounded">
                    الحد الأدنى للنجاح: <strong className="font-mono">65%</strong>
                  </div>
                </div>
              </article>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الأسابيع
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المحور العلمي
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">1–4</td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      استخلاص المتطلبات وتحليل أصحاب المصلحة
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant="success">مكتمل</Badge>
                    </td>
                  </tr>
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">5–8</td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      كتابة مواصفات المتطلبات القياسية (SRS) ونمذجة SysML
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant="warning">قيد التدريس</Badge>
                    </td>
                  </tr>
                  <tr>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">9–14</td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      مقاييس الجودة والتحقق وإدارة تتبع المتطلبات
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant="secondary">قادم</Badge>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Announcements */}
        {activeTab === 'announcements' && (
          <div className="flex flex-col gap-gutter-sm">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  موعد تسليم مسودة وثيقة متطلبات النظام (SRS)
                </h3>
                <Badge variant="warning">هام</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                يُرجى رفع المسودة بصيغة PDF عبر بوابة الواجبات قبل 15 ديسمبر الساعة 23:59 مع تضمين
                مصفوفة التتبع الكاملة.
              </p>
              <span className="font-mono text-label-sm text-light-on-surface-variant">منذ يومين</span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  توفير الأوراق البحثية لمحور النمذجة الشكلية
                </h3>
                <Badge variant="secondary">مادة علمية</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تمت إضافة 3 أوراق علمية محكمة في مجلد المراجع الأسبوعية للقراءة قبل المحاضرة القادمة.
              </p>
              <span className="font-mono text-label-sm text-light-on-surface-variant">منذ 5 أيام</span>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  نشر نتائج الامتحان النصفي وموعد المراجعة المكتبية
                </h3>
                <Badge variant="success">تقييم</Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                يمكن للطلبة مراجعة أوراق الإجابة خلال الساعات المكتبية يوم الثلاثاء في مكتب 312.
              </p>
              <span className="font-mono text-label-sm text-light-on-surface-variant">منذ أسبوع</span>
            </article>
          </div>
        )}

        {/* Panel 3: Assignments */}
        {activeTab === 'assignments' && (
          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الواجب / المهمة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    تاريخ الاستحقاق
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    الدرجة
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
                {assignments.map((item) => (
                  <tr key={item.id} className="hover:bg-light-surface-container-low">
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {item.title}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {item.dueDate}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {item.score}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant={item.status === 'pending' ? 'warning' : 'success'}>
                        {item.statusLabel}
                      </Badge>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {item.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => setUploadTarget(item)}
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
                        >
                          رفع التسليم
                        </button>
                      ) : item.feedback ? (
                        <button
                          type="button"
                          onClick={() => setFeedbackTarget(item)}
                          className="font-label text-label-md text-light-primary hover:underline"
                        >
                          عرض الملاحظات
                        </button>
                      ) : (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          مؤرشف ومعتمد
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Upload Assignment Modal */}
      <Modal
        open={Boolean(uploadTarget)}
        onClose={() => setUploadTarget(null)}
        title="رفع وتسليم واجب المقرر"
        subtitle={uploadTarget?.title}
      >
        <form onSubmit={handleUploadSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="assignment-file-picker" className="font-label text-label-md">
              اختيار ملف التسليم (PDF / DOCX)
            </label>
            <input
              id="assignment-file-picker"
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) setSubmissionFile(picked.name);
              }}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
            <span className="font-mono text-body-sm text-light-primary">
              الملف المحدد: {submissionFile}
            </span>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="assignment-note" className="font-label text-label-md">
              ملاحظات لأستاذ المادة
            </label>
            <textarea
              id="assignment-note"
              rows={3}
              value={submissionNote}
              onChange={(e) => setSubmissionNote(e.target.value)}
              placeholder="أي ملاحظات مرفقة بالتسليم..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setUploadTarget(null)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              إرسال التسليم
            </button>
          </div>
        </form>
      </Modal>

      {/* Feedback Modal */}
      <Modal
        open={Boolean(feedbackTarget)}
        onClose={() => setFeedbackTarget(null)}
        title="ملاحظات أستاذ المقرر على التسليم"
        subtitle={feedbackTarget?.title}
      >
        {feedbackTarget && (
          <div className="flex flex-col gap-gutter-md">
            <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant">
              <span className="font-mono text-title-md text-success block mb-1">
                الدرجة المستحقة: {feedbackTarget.score}
              </span>
              <p className="font-body text-body-md text-light-on-surface">{feedbackTarget.feedback}</p>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackTarget(null)}
              className="w-full px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              إغلاق
            </button>
          </div>
        )}
      </Modal>
    </PortalLayout>
  );
}
