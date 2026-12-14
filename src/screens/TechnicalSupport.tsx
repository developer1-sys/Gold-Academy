import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

export function TechnicalSupport() {
  const { supportTickets, createSupportTicket, closeSupportTicket } = usePortal();
  const [activeTab, setActiveTab] = useState<'tickets' | 'systems' | 'kb'>('tickets');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>('all');

  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketRequester, setTicketRequester] = useState('');
  const [ticketPriority, setTicketPriority] = useState<'عالية' | 'متوسطة'>('متوسطة');

  const filteredTickets = supportTickets.filter((t) => {
    const matchesSearch =
      searchQuery.trim() === '' ||
      t.subject.includes(searchQuery.trim()) ||
      t.id.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCloseTicket = (id: string) => {
    closeSupportTicket(id);
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim()) return;
    createSupportTicket(ticketSubject.trim(), ticketRequester.trim(), ticketPriority);
    setNewTicketOpen(false);
    setTicketSubject('');
    setTicketRequester('');
  };

  const openCount = supportTickets.filter((t) => t.status === 'open').length;
  const closedCount = supportTickets.filter((t) => t.status === 'closed').length;

  return (
    <PortalLayout
      role={PortalRole.Admin}
      title="مركز الدعم الفني ومتابعة المنظومة"
      subtitle="معالجة تذاكر الدعم الفني للطلبة وهيئة التدريس، مراقبة جاهزية الأنظمة الرقمية، ودليل الحلول السريعة"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">تذاكر مفتوحة</h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              support_agent
            </span>
          </header>
          <span className="font-mono text-headline-lg text-warning tabular-nums">
            {16 + openCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">قيد المتابعة التقنية</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              تذاكر مغلقة اليوم
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              task_alt
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">
            {26 + closedCount}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">تمت معالجتها بنجاح</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">متوسط زمن الاستجابة</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              timer
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-primary tabular-nums">14 دقيقة</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">ضمن اتفاقية مستوى الخدمة</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">جاهزية المنظومة</h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              dns
            </span>
          </header>
          <span className="font-mono text-headline-lg text-success tabular-nums">99.9%</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">جميع الخدمات تعمل بكفاءة</p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="أقسام الدعم الفني"
          className="flex items-center gap-gutter-lg border-b border-light-outline-variant overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'tickets'}
            onClick={() => setActiveTab('tickets')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'tickets'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            تذاكر الدعم الفني
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'systems'}
            onClick={() => setActiveTab('systems')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'systems'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            حالة الأنظمة والخدمات
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'kb'}
            onClick={() => setActiveTab('kb')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              activeTab === 'kb'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            دليل الحلول السريعة
          </button>
        </div>

        {/* Panel 1: Tickets */}
        {activeTab === 'tickets' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث برقم التذكرة أو العنوان..."
                  aria-label="بحث في التذاكر"
                  className="w-64 rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                />
                <SearchableSelect
                  aria-label="تصفية حسب حالة التذكرة"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'closed')}
                  searchPlaceholder="ابحث في حالات التذكرة..."
                  className="min-w-[180px]"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="open">مفتوحة / قيد المعالجة</option>
                  <option value="closed">مغلقة ومحلولة</option>
                </SearchableSelect>
              </div>
              <button
                type="button"
                onClick={() => setNewTicketOpen(true)}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
              >
                فتح تذكرة دعم
              </button>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الموضوع ومقدم الطلب
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الأولوية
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
                  {filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                        {t.id}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-body text-body-md block">{t.subject}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {t.requester}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={t.priority === 'عالية' ? 'error' : 'secondary'}>
                          {t.priority}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <Badge variant={t.status === 'closed' ? 'success' : 'warning'}>
                          {t.statusLabel}
                        </Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        {t.status === 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleCloseTicket(t.id)}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                          >
                            إغلاق وحل
                          </button>
                        ) : (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            مُؤرشفة
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel 2: Systems */}
        {activeTab === 'systems' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {[
              { name: 'بوابة التسجيل والدراسة الموحدة', note: 'استجابة 42 مللي ثانية • متصل' },
              { name: 'خدمة التحقق الإلكتروني والختم الرقمي (QR)', note: 'تعمل بكفاءة 100% • 0 أخطاء' },
              { name: 'بوابة السداد المالي والإيصالات', note: 'ربط مباشر مع المصارف • آمن' },
              { name: 'مركز الطباعة وإصدار ملفات PDF', note: 'طابور الطباعة نشط ومستقر' },
            ].map((sys) => (
              <article
                key={sys.name}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md"
              >
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">{sys.name}</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{sys.note}</p>
                </div>
                <Badge variant="success">مستقر</Badge>
              </article>
            ))}
          </div>
        )}

        {/* Panel 3: Knowledge Base */}
        {activeTab === 'kb' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-headline text-title-lg">استعادة الوصول والمصادقة الثنائية (OTP)</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                خطوات التحقق من البريد الجامعي وتحديث رقم الهاتف المرتبط بخدمة الدخول الموحد دون
                الحاجة للحضور الشخصي.
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-headline text-title-lg">إصدار الإفادات والتحقق الرقمي للخريجين</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                دليل التحقق من الرمز المرجعي VER عبر بوابة المسجل العام ومعالجة أخطاء تطابق الرقم
                الجامعي.
              </p>
            </article>
          </div>
        )}
      </section>

      <Modal
        open={newTicketOpen}
        onClose={() => setNewTicketOpen(false)}
        title="فتح تذكرة دعم فني جديدة"
      >
        <form onSubmit={handleCreateTicket} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="tck-subject" className="font-label text-label-md">
              عنوان المشكلة أو الطلب
            </label>
            <input
              id="tck-subject"
              type="text"
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="مثال: تعذر تحميل كشف الدرجات بصيغة PDF"
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="tck-requester" className="font-label text-label-md">
              الجهة أو صاحب الطلب
            </label>
            <input
              id="tck-requester"
              type="text"
              value={ticketRequester}
              onChange={(e) => setTicketRequester(e.target.value)}
              placeholder="الاسم والرقم الجامعي/الوظيفي"
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="tck-priority" className="font-label text-label-md">
              الأولوية
            </label>
            <SearchableSelect
              id="tck-priority"
              value={ticketPriority}
              onChange={(e) => setTicketPriority(e.target.value as 'عالية' | 'متوسطة')}
              searchPlaceholder="اختر الأولوية..."
              className="w-full"
            >
              <option value="متوسطة">متوسطة</option>
              <option value="عالية">عالية</option>
            </SearchableSelect>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setNewTicketOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              إرسال التذكرة
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
