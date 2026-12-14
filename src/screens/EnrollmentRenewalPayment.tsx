import React, { useState } from 'react';
import { Badge } from '../components/Badge';
import { PortalLayout } from '../components/PortalLayout';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { PortalRole } from '../types/portal';

interface RenewalReceiptRow {
  term: string;
  invoiceId: string;
  method: string;
  amount: string;
  status: string;
}

const INITIAL_HISTORY: RenewalReceiptRow[] = [
  {
    term: 'ربيع 2026',
    invoiceId: 'INV-2026-19204',
    method: 'بطاقة مصرفية إلكترونية',
    amount: '1,810 د.ل',
    status: 'مجدد ومُسدد',
  },
  {
    term: 'خريف 2025',
    invoiceId: 'INV-2025-88341',
    method: 'بطاقة مصرفية إلكترونية',
    amount: '1,450 د.ل',
    status: 'مجدد ومُسدد',
  },
];

export function EnrollmentRenewalPayment() {
  const { showToast, renewalStatus, tuitionPaid, completeEnrollmentRenewal } = usePortal();
  const [requestType, setRequestType] = useState<'renewal' | 'freeze'>('renewal');
  const [paymentMethod, setPaymentMethod] = useState<'epay' | 'bank' | 'grant'>('epay');
  const [history, setHistory] = useState<RenewalReceiptRow[]>(INITIAL_HISTORY);

  const submittedState = renewalStatus === 'pending' ? 'none' : renewalStatus;
  const invoiceAmount = requestType === 'renewal' ? '1,450' : '150';

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const methodLabel =
      paymentMethod === 'epay'
        ? 'بطاقة مصرفية إلكترونية'
        : paymentMethod === 'bank'
          ? 'حوالة مصرفية (رقم مرجعي)'
          : 'منحة أو تفويض جهة عمل';

    completeEnrollmentRenewal(requestType, methodLabel);

    if (requestType === 'renewal') {
      setHistory((prev) => [
        {
          term: 'خريف 2026',
          invoiceId: 'INV-2026-44109',
          method: methodLabel,
          amount: '1,450 د.ل',
          status: 'قيد مطابقة المالية',
        },
        ...prev,
      ]);
      showToast('تم تقديم طلب تجديد القيد وإرسال إشعار السداد لمكتب المالية للمطابقة.');
    } else {
      setHistory((prev) => [
        {
          term: 'خريف 2026 (إيقاف قيد)',
          invoiceId: 'INV-2026-44109-FRZ',
          method: methodLabel,
          amount: '150 د.ل',
          status: 'قيد اعتماد القسم والمالية',
        },
        ...prev,
      ]);
      showToast('تم إرسال طلب إيقاف القيد المؤقت (المادة 18) وإشعار السداد للمراجعة.');
    }
  };

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="تجديد القيد والسداد الإلكتروني"
      subtitle="تجديد القيد الفصلي، استعراض تفاصيل الرسوم، والسداد الإلكتروني المباشر وفق اللائحة 501"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">حالة القيد الحالية</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </header>
          <div>
            {submittedState === 'renewed' ? (
              <Badge variant={tuitionPaid ? 'success' : 'warning'}>
                {tuitionPaid ? 'مجدد ومفعّل — خريف 2026' : 'مقدّم — بانتظار مطابقة المالية'}
              </Badge>
            ) : submittedState === 'frozen' ? (
              <Badge variant="warning">إيقاف قيد مؤقت قيد الاعتماد</Badge>
            ) : (
              <Badge variant="warning">بانتظار التجديد — خريف 2026</Badge>
            )}
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            فترة التجديد مفتوحة حتى 2026/10/15
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الساعات المسجلة للفصل
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              menu_book
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">9</span>
          <p className="font-body text-body-sm text-light-on-surface-variant">3 مقررات دراسية معتمدة</p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">المبلغ المطلوب سداده</h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              payments
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {tuitionPaid ? '0' : invoiceAmount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {tuitionPaid
              ? 'تم التسديد واعتماد المالية للفصل الحالي'
              : submittedState !== 'none'
                ? 'تم إرسال الإشعار — بانتظار مطابقة المالية'
                : 'فاتورة خريف 2026 جاهزة للسداد'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              رصيد إيقاف القيد (المادة 18)
            </h2>
            <span className="material-symbols-outlined text-light-tertiary text-[20px]" aria-hidden="true">
              pause_circle
            </span>
          </header>
          <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
            {submittedState === 'frozen' ? '1 / 2' : '0 / 2'}
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            الحد الأقصى فصليّن طوال مدة الدراسة
          </p>
        </article>
      </section>

      {/* Main Split: Invoice & Payment */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        <div className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                تفصيل الفاتورة الإلكترونية — خريف 2026
              </h2>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                INV-2026-44109
              </span>
            </div>
            <SearchableSelect
              aria-label="نوع المعاملة"
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as 'renewal' | 'freeze')}
              searchPlaceholder="ابحث في نوع المعاملة..."
              className="min-w-[230px]"
            >
              <option value="renewal">تجديد القيد واستمرار الدراسة</option>
              <option value="freeze">طلب إيقاف قيد مؤقت (المادة 18)</option>
            </SearchableSelect>
          </div>

          <div className="border border-light-outline-variant rounded divide-y divide-light-outline-variant">
            {requestType === 'renewal' ? (
              <>
                <div className="p-gutter-md flex justify-between font-body text-body-md">
                  <span>رسم تجديد القيد الفصلي الثابت</span>
                  <span className="font-mono tabular-nums">250 د.ل</span>
                </div>
                <div className="p-gutter-md flex justify-between font-body text-body-md">
                  <span>رسوم الساعات المعتمدة (9 ساعات × 120 د.ل)</span>
                  <span className="font-mono tabular-nums">1,080 د.ل</span>
                </div>
                <div className="p-gutter-md flex justify-between font-body text-body-md">
                  <span>رسوم الخدمات الإلكترونية والمكتبة الرقمية</span>
                  <span className="font-mono tabular-nums">120 د.ل</span>
                </div>
              </>
            ) : (
              <div className="p-gutter-md flex justify-between font-body text-body-md">
                <span>رسم معاملة إيقاف القيد المؤقت وحفظ المقعد الدراسي (المادة 18)</span>
                <span className="font-mono tabular-nums">150 د.ل</span>
              </div>
            )}
            <div className="p-gutter-md bg-light-surface-container-low flex justify-between font-headline text-title-lg text-light-primary">
              <span>الإجمالي المستحق</span>
              <span className="font-mono tabular-nums">{invoiceAmount} د.ل</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleConfirm}
          className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-title-lg text-light-on-surface">وسيلة السداد الإلكتروني</h2>
          <div className="flex flex-col gap-gutter-sm">
            <label className="flex items-center gap-gutter-sm p-gutter-sm rounded border border-light-outline-variant cursor-pointer hover:bg-light-surface-container-low">
              <input
                type="radio"
                name="pay-method"
                checked={paymentMethod === 'epay'}
                onChange={() => setPaymentMethod('epay')}
              />
              <span className="font-body text-body-md">بطاقة مصرفية محلية / سداد إلكتروني فوري</span>
            </label>
            <label className="flex items-center gap-gutter-sm p-gutter-sm rounded border border-light-outline-variant cursor-pointer hover:bg-light-surface-container-low">
              <input
                type="radio"
                name="pay-method"
                checked={paymentMethod === 'bank'}
                onChange={() => setPaymentMethod('bank')}
              />
              <span className="font-body text-body-md">حوالة مصرفية موثقة برقم مرجعي</span>
            </label>
            <label className="flex items-center gap-gutter-sm p-gutter-sm rounded border border-light-outline-variant cursor-pointer hover:bg-light-surface-container-low">
              <input
                type="radio"
                name="pay-method"
                checked={paymentMethod === 'grant'}
                onChange={() => setPaymentMethod('grant')}
              />
              <span className="font-body text-body-md">تغطية منحة دراسية أو تفويض جهة عمل</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submittedState !== 'none'}
            className={`w-full px-gutter-lg py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
              submittedState !== 'none'
                ? 'bg-success-container text-on-success-container cursor-default'
                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
            }`}
          >
            {submittedState !== 'none'
              ? tuitionPaid
                ? 'تم إتمام السداد وتحديث القيد'
                : 'تم إرسال إشعار السداد لمراجعة المالية'
              : `إرسال طلب السداد والتجديد (${invoiceAmount} د.ل)`}
          </button>
        </form>
      </section>

      {/* Renewal History Table */}
      <section className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-lg text-light-on-surface">
          سجل تجديد القيد والإيصالات السابقة
        </h2>
        <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الفصل الدراسي
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  رقم الفاتورة
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  وسيلة السداد
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  المبلغ
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  الحالة
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {history.map((item) => (
                <tr key={item.invoiceId} className="hover:bg-light-surface-container-low">
                  <td className="px-gutter-md py-gutter-md font-body text-body-md">{item.term}</td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    {item.invoiceId}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    {item.method}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                    {item.amount}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <Badge variant={item.status.includes('قيد') ? 'warning' : 'success'}>
                      {item.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </PortalLayout>
  );
}
