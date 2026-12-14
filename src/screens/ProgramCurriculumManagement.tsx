import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole, ProgramCourse } from '../types/portal';

type ProgramTab = 'msc' | 'phd' | 'diploma';

export function ProgramCurriculumManagement() {
  const {
    programCourses,
    addProgramCourse,
    vpDecisions,
    approveVpDecision,
    userProfile,
    sessionRole,
  } = usePortal();
  const [activeTab, setActiveTab] = useState<ProgramTab>('msc');
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const activeEffectiveRole = sessionRole || userProfile?.portalRole;
  const isCoordinator = activeEffectiveRole === PortalRole.Coordinator;
  const isSchoolDean = activeEffectiveRole === PortalRole.School;
  const planRecommended = Boolean(vpDecisions['coord_curriculum_proposal']);
  const planApprovedByDept = Boolean(vpDecisions['dept_curriculum_approval']);
  const planRatifiedBySchool = Boolean(vpDecisions['school_curriculum_ratification']);

  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseType, setCourseType] = useState<ProgramCourse['type']>('إجباري');
  const [coursePrereq, setCoursePrereq] = useState('—');
  const [courseInstructor, setCourseInstructor] = useState('د. خالد المنصوري');
  const [courseStatus, setCourseStatus] = useState<ProgramCourse['status']>('مطروح');

  const normalizedDraftCode = courseCode.trim().toUpperCase();
  const normalizedDraftPrereq = coursePrereq.trim().toUpperCase();
  const hasDuplicateCode =
    normalizedDraftCode.length > 0 &&
    (Object.values(programCourses) as ProgramCourse[][])
      .flat()
      .some((c) => c.code.trim().toUpperCase() === normalizedDraftCode);
  const hasSelfPrereq =
    normalizedDraftCode.length > 0 &&
    normalizedDraftPrereq !== '—' &&
    normalizedDraftPrereq === normalizedDraftCode;

  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) return;
    const saved = addProgramCourse(activeTab, {
      code: courseCode.trim(),
      name: courseName.trim(),
      credits: courseCredits,
      type: courseType,
      prereq: coursePrereq.trim() || '—',
      instructor: courseInstructor,
      status: courseStatus,
    });
    if (!saved) return;
    setCourseCode('');
    setCourseName('');
    setCoursePrereq('—');
    setCourseModalOpen(false);
  };

  return (
    <PortalLayout
      role={
        isCoordinator
          ? PortalRole.Coordinator
          : isSchoolDean
            ? PortalRole.School
            : PortalRole.Department
      }
      title="إدارة البرامج والخطط الدراسية"
      subtitle="مدرسة العلوم التطبيقية والهندسية — هيكلة الساعات المعتمدة والمقررات"
    >
      {/* Program Selector Tabs */}
      <section className="w-full flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div
            role="tablist"
            aria-label="البرامج الدراسية المعتمدة"
            className="flex items-center gap-gutter-lg overflow-x-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'msc'}
              onClick={() => setActiveTab('msc')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'msc'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              ماجستير هندسة البرمجيات
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'phd'}
              onClick={() => setActiveTab('phd')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'phd'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              دكتوراه علوم الحاسوب
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'diploma'}
              onClick={() => setActiveTab('diploma')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                activeTab === 'diploma'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              دبلوم عالي الأمن السيبراني
            </button>
          </div>

          <button
            type="button"
            disabled={
              isCoordinator
                ? planRecommended
                : isSchoolDean
                  ? planRatifiedBySchool || !planApprovedByDept
                  : planApprovedByDept || !planRecommended
            }
            onClick={() => {
              if (isCoordinator) {
                approveVpDecision(
                  'coord_curriculum_proposal',
                  'منسق البرنامج العلمي (COORD-MSC-01)',
                  'رفع توصية تحديث خطة البرنامج العلمي إلى مجلس القسم للاعتماد',
                );
              } else if (isSchoolDean) {
                approveVpDecision(
                  'school_curriculum_ratification',
                  'أ.د. عبد السلام الفيتوري (SCH-ENG-01)',
                  'تصديق مجلس المدرسة العلمية على خطة البرنامج الدراسي وإحالتها للقيادة العليا',
                );
              } else {
                approveVpDecision(
                  'dept_curriculum_approval',
                  'د. علي الترهوني (DEPT-SE-01)',
                  'اعتماد خطة البرنامج الدراسي وإحالتها لمجلس المدرسة العلمية والقيادة',
                );
              }
            }}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              post_add
            </span>
            <span className="font-label text-label-md">
              {isCoordinator
                ? planRecommended
                  ? 'تم رفع التوصية للقسم العلمي'
                  : 'رفع توصية خطة البرنامج للقسم'
                : isSchoolDean
                  ? planRatifiedBySchool
                    ? 'تمت مصادقة مجلس المدرسة على الخطة'
                    : !planApprovedByDept
                      ? 'بانتظار اعتماد القسم العلمي أولاً'
                      : 'مصادقة مجلس المدرسة على الخطة'
                  : planApprovedByDept
                    ? 'تم اعتماد الخطة وإحالتها للمدرسة'
                    : !planRecommended
                      ? 'بانتظار توصية المنسق أولاً'
                      : 'اعتماد خطة برنامج جديدة'}
            </span>
          </button>
        </div>

        {/* Breakdown Cards */}
        {activeTab === 'msc' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                إجمالي الساعات (اللائحة 501)
              </span>
              <span className="font-mono text-headline-lg text-light-primary tabular-nums">
                36 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                الحد الأدنى للتخرج: 3.00 / 4.00
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المقررات الإجبارية
              </span>
              <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
                18 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                6 مقررات أساسية في التخصص
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المقررات الاختيارية
              </span>
              <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
                6 ساعات
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                مقرران من المسار البحثي
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                رسالة الماجستير
              </span>
              <span className="font-mono text-headline-lg text-light-secondary tabular-nums">
                12 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                إعداد ومناقشة علنية
              </span>
            </article>
          </div>
        )}

        {activeTab === 'phd' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                إجمالي الساعات (الدكتوراه)
              </span>
              <span className="font-mono text-headline-lg text-light-primary tabular-nums">
                48 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                الحد الأدنى للتخرج: 3.30 / 4.00
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المقررات المتقدمة
              </span>
              <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
                18 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                تسبق الامتحان الشامل
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                الامتحان الشامل
              </span>
              <span className="font-title text-title-lg text-light-on-surface">شرط إلزامي</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                وفق المادة 27 من اللائحة 501
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                أطروحة الدكتوراه
              </span>
              <span className="font-mono text-headline-lg text-light-secondary tabular-nums">
                30 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                تشمل نشر ورقتين علميتين
              </span>
            </article>
          </div>
        )}

        {activeTab === 'diploma' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                إجمالي الساعات (الدبلوم العالي)
              </span>
              <span className="font-mono text-headline-lg text-light-primary tabular-nums">
                24 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                فصلان دراسيان + مشروع تطبيقي
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المقررات التخصصية
              </span>
              <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
                21 ساعة
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                7 مقررات تطبيقية
              </span>
            </article>
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                المشروع التطبيقي
              </span>
              <span className="font-mono text-headline-lg text-light-secondary tabular-nums">
                3 ساعات
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                تقييم لجنة القسم العلمي
              </span>
            </article>
          </div>
        )}

        {/* Courses & Offerings Table */}
        <div className="flex flex-col gap-gutter-sm pt-gutter-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                مقررات الخطة الدراسية وتوزيع الأساتذة — خريف 2026
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
                إدارة المقررات الإجبارية والاختيارية والمتطلبات السابقة وإسناد أعضاء هيئة التدريس
              </p>
            </div>
            {!isCoordinator && (
              <button
                type="button"
                onClick={() => setCourseModalOpen(true)}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_circle
                </span>
                <span className="font-label text-label-lg">إضافة مقرر للخطة</span>
              </button>
            )}
          </div>

          <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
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
                    التصنيف
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    المتطلب السابق
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    أستاذ المادة
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                    حالة الطرح
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {programCourses[activeTab].map((course, idx) => (
                  <tr
                    key={`${course.code}-${idx}`}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {course.code}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md">
                      {course.name}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                      {course.credits}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                      {course.type}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                      {course.prereq}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm">
                      {course.instructor}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <Badge variant={course.status === 'مطروح' ? 'success' : 'warning'}>
                        {course.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title="إضافة مقرر جديد للخطة الدراسية"
        subtitle="تحديد رمز المقرر، الساعات المعتمدة، المتطلب السابق، وأستاذ المادة"
      >
        <form onSubmit={handleAddCourse} className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="course-code" className="font-label text-label-md text-light-on-surface">
                رمز المقرر
              </label>
              <input
                id="course-code"
                type="text"
                placeholder="SE-645"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                required
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-light-on-surface"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="course-credits" className="font-label text-label-md text-light-on-surface">
                الساعات المعتمدة
              </label>
              <SearchableSelect
                id="course-credits"
                value={String(courseCredits)}
                onChange={(e) => setCourseCredits(Number(e.target.value))}
                searchPlaceholder="ابحث بعدد الساعات..."
                className="w-full font-mono"
              >
                <option value="3">3 ساعات</option>
                <option value="2">2 ساعتان</option>
                <option value="4">4 ساعات</option>
              </SearchableSelect>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="course-name" className="font-label text-label-md text-light-on-surface">
              اسم المقرر الدراسي
            </label>
            <input
              id="course-name"
              type="text"
              placeholder="مثال: هندسة النظم السحابية"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              required
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="course-type" className="font-label text-label-md text-light-on-surface">
                التصنيف (اللائحة 501)
              </label>
              <SearchableSelect
                id="course-type"
                value={courseType}
                onChange={(e) => setCourseType(e.target.value as ProgramCourse['type'])}
                searchPlaceholder="ابحث في تصنيف المقرر..."
                className="w-full"
              >
                <option value="إجباري">إجباري</option>
                <option value="اختياري">اختياري</option>
                <option value="استدراكي">استدراكي</option>
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="course-prereq" className="font-label text-label-md text-light-on-surface">
                المتطلب السابق
              </label>
              <input
                id="course-prereq"
                type="text"
                placeholder="SE-612 أو —"
                value={coursePrereq}
                onChange={(e) => setCoursePrereq(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-light-on-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="course-instructor"
                className="font-label text-label-md text-light-on-surface"
              >
                أستاذ المادة المسند
              </label>
              <SearchableSelect
                id="course-instructor"
                value={courseInstructor}
                onChange={(e) => setCourseInstructor(e.target.value)}
                searchPlaceholder="ابحث باسم أستاذ المادة..."
                className="w-full"
              >
                <option value="د. خالد المنصوري">د. خالد المنصوري</option>
                <option value="أ.د. سالم الفيتوري">أ.د. سالم الفيتوري</option>
                <option value="د. نادية البرغثي">د. نادية البرغثي</option>
                <option value="د. طارق الشريف">د. طارق الشريف</option>
              </SearchableSelect>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="course-status" className="font-label text-label-md text-light-on-surface">
                حالة الطرح
              </label>
              <SearchableSelect
                id="course-status"
                value={courseStatus}
                onChange={(e) => setCourseStatus(e.target.value as ProgramCourse['status'])}
                searchPlaceholder="ابحث في حالة الطرح..."
                className="w-full"
              >
                <option value="مطروح">مطروح في خريف 2026</option>
                <option value="مؤجل للربيع">مؤجل للربيع</option>
              </SearchableSelect>
            </div>
          </div>

          {(hasDuplicateCode || hasSelfPrereq) && (
            <p className="font-body text-body-sm text-light-error bg-light-error-container/30 border border-light-error/30 rounded px-gutter-md py-gutter-sm">
              {hasDuplicateCode
                ? `تعارض رمز المقرر: الرمز (${normalizedDraftCode}) مسجل مسبقاً في الخطط الدراسية.`
                : `تعارض متطلب سابق: لا يمكن أن يكون المقرر (${normalizedDraftCode}) متطلباً سابقاً لنفسه.`}
            </p>
          )}

          <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              <span className="font-label text-label-lg">إلغاء</span>
            </button>
            <button
              type="submit"
              disabled={hasDuplicateCode || hasSelfPrereq}
              className="inline-flex items-center justify-center px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="font-label text-label-lg">حفظ واعتماد المقرر</span>
            </button>
          </footer>
        </form>
      </Modal>
    </PortalLayout>
  );
}
