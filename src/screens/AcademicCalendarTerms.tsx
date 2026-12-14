import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

export function AcademicCalendarTerms() {
  const { semesterPhases, toggleSemesterPhase, academicTerms, addAcademicTerm } = usePortal();
  const [selectedYear, setSelectedYear] = useState('2026-2027');
  const [selectedTermId, setSelectedTermId] = useState('fall26');
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [newYear, setNewYear] = useState('2027-2028');
  const [newTermLabel, setNewTermLabel] = useState('فصل الخريف 2027 (14 أسبوعاً)');

  const activeTerm = academicTerms.find((t) => t.id === selectedTermId) || academicTerms[0];

  const handleCreateTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTermLabel.trim()) return;
    addAcademicTerm(newYear, newTermLabel.trim());
    setTermModalOpen(false);
  };

  return (
    <PortalLayout
      role={PortalRole.Registrar}
      title="إدارة الأعوام الجامعية والفصول الدراسية"
      subtitle="ضبط التقويم الأكاديمي وفتح وإغلاق مراحل كل فصل دراسي وفق اللائحة 501"
      termLabel={`العام الجامعي ${selectedYear}`}
    >
      {/* Academic Year & Active Term Selector */}
      <section
        aria-label="الأعوام والفصول الجامعية"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-gutter-md"
      >
        <div className="flex flex-wrap items-center gap-gutter-md lg:gap-gutter-xl w-full lg:w-auto">
          <div className="flex flex-col gap-gutter-xs w-full sm:w-auto">
            <label htmlFor="acad-year" className="font-label text-label-md text-light-on-surface-variant">
              العام الجامعي
            </label>
            <SearchableSelect
              id="acad-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              searchPlaceholder="ابحث بالعام الجامعي..."
              className="w-full sm:min-w-[200px] font-mono"
            >
              <option value="2026-2027">2026 - 2027 (النشط)</option>
              <option value="2025-2026">2025 - 2026 (مغلق)</option>
              <option value="2024-2025">2024 - 2025 (مؤرشف)</option>
            </SearchableSelect>
          </div>

          <div className="flex flex-col gap-gutter-xs w-full sm:w-auto">
            <label htmlFor="acad-term" className="font-label text-label-md text-light-on-surface-variant">
              الفصل الدراسي
            </label>
            <SearchableSelect
              id="acad-term"
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              searchPlaceholder="ابحث بالفصل الدراسي..."
              className="w-full sm:min-w-[250px]"
            >
              {academicTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.label}
                </option>
              ))}
            </SearchableSelect>
          </div>

          <div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              حالة الفصل الحالي
            </p>
            <div className="mt-1">
              <Badge variant="success">{activeTerm.statusLabel}</Badge>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTermModalOpen(true)}
          className="w-full lg:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add_circle
          </span>
          <span className="font-label text-label-lg">استحداث عام / فصل جديد</span>
        </button>
      </section>

      {/* Semester Phases & Control Gates */}
      <section aria-label="مراحل الفصل الدراسي" className="flex flex-col gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-lg text-light-on-surface">
            مراحل الفصل الدراسي وبوابات التحكم — {activeTerm.label}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
            تفعيل أو إغلاق كل مرحلة زمنية ينعكس فوراً على صلاحيات الطلبة والأساتذة والأقسام العلمية
          </p>
        </div>

        <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  المرحلة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تاريخ البداية
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  تاريخ الإغلاق
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الحالة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  التحكم
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {semesterPhases.map((phase) => {
                const isOpen = phase.state === 'open';
                const isClosed = phase.state === 'closed';
                return (
                  <tr
                    key={phase.id}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {phase.name}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {phase.startDate}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {phase.endDate}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {isOpen ? (
                        <Badge variant="success">مفتوحة حالياً</Badge>
                      ) : isClosed ? (
                        <Badge variant="success">مكتملة ومغلقة</Badge>
                      ) : (
                        <Badge variant="warning">مجدولة</Badge>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {isOpen ? (
                        <button
                          type="button"
                          onClick={() => toggleSemesterPhase(phase.id)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">إغلاق المرحلة</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSemesterPhase(phase.id)}
                          className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
                        >
                          <span className="font-label text-label-md">
                            {isClosed ? 'إعادة فتح' : 'تفعيل الآن'}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={termModalOpen}
        onClose={() => setTermModalOpen(false)}
        title="استحداث عام جامعي / فصل دراسي جديد"
        subtitle="إضافة فصل دراسي إلى التقويم الأكاديمي للأكاديمية الليبية"
      >
        <form onSubmit={handleCreateTerm} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="new-acad-year" className="font-label text-label-md text-light-on-surface">
              العام الجامعي
            </label>
            <input
              id="new-acad-year"
              type="text"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              required
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-light-on-surface"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="new-term-label"
              className="font-label text-label-md text-light-on-surface"
            >
              مسمى الفصل الدراسي
            </label>
            <input
              id="new-term-label"
              type="text"
              value={newTermLabel}
              onChange={(e) => setNewTermLabel(e.target.value)}
              required
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setTermModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              حفظ واستحداث الفصل
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
