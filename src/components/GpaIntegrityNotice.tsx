import { GPA_INTEGRITY_POLICY } from '../utils/gpaCalculator';

interface GpaIntegrityNoticeProps {
  variant?: 'banner' | 'compact';
  lang?: 'ar' | 'en';
  supersededCount?: number;
  className?: string;
}

export function GpaIntegrityNotice({
  variant = 'banner',
  lang = 'ar',
  supersededCount = 0,
  className = '',
}: GpaIntegrityNoticeProps) {
  if (variant === 'compact') {
    return (
      <div
        role="note"
        aria-label={lang === 'en' ? 'Official GPA Calculation Policy' : GPA_INTEGRITY_POLICY.titleAr}
        className={`flex items-start gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-2 ${className}`}
      >
        <span
          className="material-symbols-outlined text-[16px] text-light-primary shrink-0 mt-0.5"
          aria-hidden="true"
        >
          lock
        </span>
        <p className="font-body text-label-sm text-light-on-surface leading-relaxed">
          {lang === 'en' ? GPA_INTEGRITY_POLICY.statementEn : GPA_INTEGRITY_POLICY.statementAr}
        </p>
      </div>
    );
  }

  return (
    <section
      role="note"
      aria-label={lang === 'en' ? 'Official GPA Calculation & Tamper Protection' : GPA_INTEGRITY_POLICY.titleAr}
      className={`bg-light-surface-container-low border border-light-outline-variant border-r-4 border-r-light-primary rounded-md p-gutter-md flex items-start gap-gutter-sm ${className}`}
    >
      <span
        className="material-symbols-outlined text-[22px] text-light-primary shrink-0 mt-0.5"
        aria-hidden="true"
      >
        verified_user
      </span>
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <h3 className="font-label text-label-lg text-light-primary">
            {lang === 'en'
              ? 'Official Automated GPA Calculation & System Protection'
              : GPA_INTEGRITY_POLICY.titleAr}
          </h3>
          <span className="font-label text-label-sm text-success inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              lock
            </span>
            {lang === 'en' ? 'Read-Only · System-Computed' : GPA_INTEGRITY_POLICY.badgeAr}
          </span>
        </div>
        <p className="font-body text-body-md text-light-on-surface leading-relaxed">
          {lang === 'en' ? GPA_INTEGRITY_POLICY.statementEn : GPA_INTEGRITY_POLICY.statementAr}
        </p>
        {lang === 'ar' && (
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {GPA_INTEGRITY_POLICY.detailAr}
            {supersededCount > 0
              ? ` (تم استبعاد ${supersededCount} محاولة سابقة مستبدلة تلقائياً لصالح آخر درجة معتمدة في المقرر).`
              : ''}
          </p>
        )}
      </div>
    </section>
  );
}
