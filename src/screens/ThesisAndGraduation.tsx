import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

export function ThesisAndGraduation() {
  const {
    thesisTitle,
    updateThesisTitle,
    thesisProgress,
    uploadThesisDraft,
    libraryDeposited,
    tuitionPaid,
    supervisedStudents,
    vpDecisions,
    alumniCandidates,
  } = usePortal();

  const [editTitleOpen, setEditTitleOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(thesisTitle);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [chapterName, setChapterName] = useState('مسودة الفصل الثالث — تصميم البنية الأمنية');

  const ahmedSup = supervisedStudents.find((s) => s.id === 'LA-2025-1042');
  const ahmedAlumni = alumniCandidates.find((a) => a.studentId === 'LA-2025-1042');
  const defenseApproved = Boolean(vpDecisions['ahmed_defense']);
  const supDone = Boolean(ahmedSup?.recommendedForDefense) || thesisProgress >= 90;

  const handleSaveTitle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    updateThesisTitle(draftTitle.trim());
    setEditTitleOpen(false);
  };

  const handleUploadDraft = (e: React.FormEvent) => {
    e.preventDefault();
    uploadThesisDraft(chapterName.trim() || 'مسودة الفصل الثالث');
    setUploadOpen(false);
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="متابعة الرسالة العلمية والتخرج"
      subtitle="مدرسة العلوم التطبيقية والهندسية — قسم هندسة البرمجيات (ماجستير)"
    >
      {/* Thesis Lifecycle Stepper (Regulation 501) */}
      <section
        aria-label="مراحل إعداد الرسالة العلمية"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
      >
        <h2 className="font-headline text-title-lg text-light-on-surface">
          مسار الرسالة العلمية وفق اللائحة 501
        </h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
          <li className="flex items-center gap-gutter-sm p-gutter-sm rounded-md bg-success-container text-on-success-container">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              check_circle
            </span>
            <div>
              <p className="font-label text-label-md">1. المقررات التمهيدية</p>
              <p className="font-body text-body-sm">مكتمل (24 ساعة)</p>
            </div>
          </li>
          <li className="flex items-center gap-gutter-sm p-gutter-sm rounded-md bg-success-container text-on-success-container">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              check_circle
            </span>
            <div>
              <p className="font-label text-label-md">2. اعتماد المقترح</p>
              <p className="font-body text-body-sm">معتمد من القسم والمدرسة</p>
            </div>
          </li>
          <li
            className={`flex items-center gap-gutter-sm p-gutter-sm rounded-md ${
              supDone
                ? 'bg-success-container text-on-success-container'
                : 'bg-light-secondary-container text-light-on-secondary-container border border-light-secondary'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {supDone ? 'check_circle' : 'pending'}
            </span>
            <div>
              <p className="font-label text-label-md">3. الإشراف والتقارير</p>
              <p className="font-body text-body-sm">
                {ahmedSup?.recommendedForDefense ? 'أجيزت للمناقشة' : `نسبة الإنجاز (${thesisProgress}%)`}
              </p>
            </div>
          </li>
          <li
            className={`flex items-center gap-gutter-sm p-gutter-sm rounded-md ${
              defenseApproved
                ? 'bg-success-container text-on-success-container'
                : ahmedSup?.recommendedForDefense
                  ? 'bg-light-secondary-container text-light-on-secondary-container border border-light-secondary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {defenseApproved ? 'check_circle' : 'groups'}
            </span>
            <div>
              <p className="font-label text-label-md">4. لجنة المناقشة</p>
              <p className="font-body text-body-sm">
                {defenseApproved
                  ? 'معتمدة ومنعقدة رسمياً'
                  : ahmedSup?.recommendedForDefense
                    ? 'قيد اعتماد الدراسات العليا'
                    : 'بانتظار إجازة المشرف'}
              </p>
            </div>
          </li>
          <li
            className={`flex items-center gap-gutter-sm p-gutter-sm rounded-md ${
              ahmedAlumni?.certificateIssued
                ? 'bg-success-container text-on-success-container'
                : ahmedAlumni?.clearanceComplete
                  ? 'bg-light-secondary-container text-light-on-secondary-container border border-light-secondary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {ahmedAlumni?.certificateIssued ? 'check_circle' : 'school'}
            </span>
            <div>
              <p className="font-label text-label-md">5. براءة الذمة والتخرج</p>
              <p className="font-body text-body-sm">
                {ahmedAlumni?.certificateIssued
                  ? `صدرت الشهادة (${ahmedAlumni.qrCode})`
                  : ahmedAlumni?.clearanceLabel || 'إصدار الشهادة والخريجين'}
              </p>
            </div>
          </li>
        </ol>
      </section>

      {/* Thesis Details & Supervisor Progress */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        <article className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-start justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                بيانات رسالة الماجستير المعتمدة
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                رقم قرار الاعتماد: <span className="font-mono tabular-nums">ACAD-2026-419</span>
              </p>
            </div>
            <Badge variant="success">
              {defenseApproved ? 'مُجازة للمناقشة' : 'قيد الإعداد'}
            </Badge>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            <p className="font-body text-title-md text-light-primary">"{thesisTitle}"</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm">
              <div>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  المشرف العلمي الرئيسي
                </span>
                <p className="font-body text-body-md text-light-on-surface">د. خالد محمد المنصوري</p>
              </div>
              <div>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  القسم العلمي والمدرسة
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  هندسة البرمجيات — العلوم التطبيقية
                </p>
              </div>
              <div>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  تاريخ تسجيل العنوان
                </span>
                <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  2026-03-15
                </p>
              </div>
              <div>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  الحد الأقصى للمناقشة (501)
                </span>
                <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  2028-03-15
                </p>
              </div>
            </div>
          </div>

          <footer className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                setDraftTitle(thesisTitle);
                setEditTitleOpen(true);
              }}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              <span className="font-label text-label-lg">طلب تعديل العنوان</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                upload_file
              </span>
              <span className="font-label text-label-lg">رفع مسودة الفصل الثالث</span>
            </button>
          </footer>
        </article>

        {/* Electronic Clearance & Alumni Readiness */}
        <article className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                براءة الذمة الإلكترونية والخريجين
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                تُفعل تلقائياً عند استيفاء الشروط الأربعة
              </p>
            </div>
            <span className="material-symbols-outlined text-light-secondary text-[22px]" aria-hidden="true">
              fact_check
            </span>
          </header>

          <div className="divide-y divide-light-outline-variant">
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface">
                المكتبة المركزية والمستودع الرقمي
              </span>
              <Badge variant={libraryDeposited ? 'success' : 'warning'}>
                {libraryDeposited ? 'تم الإيداع' : 'بانتظار الإيداع'}
              </Badge>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface">
                الشؤون المالية والرسوم الدراسية
              </span>
              <Badge variant={tuitionPaid ? 'success' : 'warning'}>
                {tuitionPaid ? 'خالص بالكامل' : 'مستحق السداد'}
              </Badge>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface">
                القسم العلمي والدراسات العليا (المناقشة)
              </span>
              <Badge variant={defenseApproved ? 'success' : 'warning'}>
                {defenseApproved ? 'مُجازة ومنتهية' : 'بعد المناقشة'}
              </Badge>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface">
                مكتب الخريجين والتوثيق
              </span>
              <Badge variant={ahmedAlumni?.certificateIssued ? 'success' : 'warning'}>
                {ahmedAlumni?.certificateIssued
                  ? `صادرة (${ahmedAlumni.qrCode})`
                  : ahmedAlumni?.clearanceLabel || 'معلق'}
              </Badge>
            </div>
          </div>
        </article>
      </section>

      <Modal
        open={editTitleOpen}
        onClose={() => setEditTitleOpen(false)}
        title="طلب تعديل عنوان الرسالة العلمية"
        subtitle="يُحال الطلب إلى المشرف العلمي ومجلس القسم لاعتماده"
      >
        <form onSubmit={handleSaveTitle} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="thesis-title-input" className="font-label text-label-md text-light-on-surface">
              العنوان المقترح المعدّل
            </label>
            <textarea
              id="thesis-title-input"
              rows={3}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              required
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setEditTitleOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              تقديم طلب التعديل
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="رفع مسودة الفصل الثالث للفحص والمراجعة"
        subtitle="يُرفق الملف بصيغة PDF ويُمرر عبر نظام كشف الاقتباس العلمي"
      >
        <form onSubmit={handleUploadDraft} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="chapter-name-input" className="font-label text-label-md text-light-on-surface">
              عنوان المسودة المرفوعة
            </label>
            <input
              id="chapter-name-input"
              type="text"
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              required
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              اعتماد الرفع وإرسال للمشرف
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
