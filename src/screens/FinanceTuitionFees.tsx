import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { buildSafeCsvContent } from '../utils/csv';
import {
  FinancialHold,
  FinancialLedgerEntry,
  InvoiceItem,
  PortalRole,
  ScreenId,
} from '../types/portal';

type FinanceTab = 'invoices' | 'ledger' | 'receipts' | 'schedule';

export function FinanceTuitionFees() {
  const {
    invoices,
    feeCatalog,
    tuitionPaid,
    renewalStatus,
    offeredCourses,
    payCurrentInvoice,
    requestFinancialDeferment,
    setPrintDocKey,
    setSelectedReceiptId,
    navigate,
    showToast,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<FinanceTab>('invoices');
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [receiptSearch, setReceiptSearch] = useState('');

  const [payMethod, setPayMethod] = useState('خدمة سداد / تداول (الدفع الفوري)');
  const [bankReference, setBankReference] = useState('');
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string>('INV-2026-409');
  const [receiptModalInvoice, setReceiptModalInvoice] = useState<InvoiceItem | null>(null);

  // Installment / Deferment Request Modal
  const [deferModalOpen, setDeferModalOpen] = useState(false);
  const [installmentPlan, setInstallmentPlan] = useState('دفعتان شهريتان (50% + 50%)');
  const [deferReason, setDeferReason] = useState('');

  // Tuition Calculator State
  const [calcDegree, setCalcDegree] = useState<'msc' | 'phd' | 'diploma'>('msc');
  const [calcCredits, setCalcCredits] = useState<number>(9);
  const [calcIncludeServices, setCalcIncludeServices] = useState(true);

  const selectedCredits = useMemo(
    () => offeredCourses.filter((c) => c.selected).reduce((sum, c) => sum + c.credits, 0),
    [offeredCourses],
  );

  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'unpaid' || i.status === 'pending_transfer'),
    [invoices],
  );

  const pendingTransferInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'pending_transfer'),
    [invoices],
  );

  const paidInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'paid'),
    [invoices],
  );

  const activeTargetInvoice = useMemo(
    () => unpaidInvoices[0] ?? invoices[0],
    [unpaidInvoices, invoices],
  );

  const balanceDue = useMemo(
    () => unpaidInvoices.reduce((sum, i) => sum + i.amount, 0),
    [unpaidInvoices],
  );

  const totalPaidAmount = useMemo(
    () => paidInvoices.reduce((sum, i) => sum + i.amount, 0),
    [paidInvoices],
  );

  const financialHolds: FinancialHold[] = useMemo(() => {
    const hasOpenBalance = balanceDue > 0 || !tuitionPaid;
    return [
      {
        id: 'HLD-1',
        code: 'HLD-REG-2026',
        title: 'قيد تجديد القيد وتثبيت تنزيل المقررات',
        category: 'تجديد قيد',
        impact: 'يلزم سداد فاتورة الفصل الحالي لاعتماد الجدول النهائي عند المسجل العام',
        amountRequired: balanceDue,
        active: hasOpenBalance && renewalStatus === 'pending',
        clearedAt: !hasOpenBalance ? '2026-12-04' : undefined,
        relatedInvoiceId: activeTargetInvoice?.id || 'INV-2026-409',
      },
      {
        id: 'HLD-2',
        code: 'HLD-EXM-2026',
        title: 'قيد إصدار بطاقة الامتحانات وكشف الدرجات الفصلي',
        category: 'رسوم دراسية',
        impact: 'يُمنع تحميل بطاقة الجلوس النهائية وكشف الدرجات في حال وجود متأخرات',
        amountRequired: balanceDue,
        active: hasOpenBalance,
        clearedAt: !hasOpenBalance ? '2026-12-04' : undefined,
        relatedInvoiceId: activeTargetInvoice?.id || 'INV-2026-409',
      },
      {
        id: 'HLD-3',
        code: 'HLD-GRD-501',
        title: 'قيد براءة الذمة المالية للتخرج والإفادات الرسمية',
        category: 'براءة ذمة',
        impact: 'شرط أساسي لإصدار إفادة التخرج وشهادة الماجستير الموثقة بـ QR',
        amountRequired: balanceDue,
        active: hasOpenBalance,
        clearedAt: !hasOpenBalance ? '2026-12-04' : undefined,
        relatedInvoiceId: activeTargetInvoice?.id || 'INV-2026-409',
      },
    ];
  }, [balanceDue, tuitionPaid, renewalStatus, activeTargetInvoice?.id]);

  const activeHoldsCount = financialHolds.filter((h) => h.active).length;

  // Accounting double-entry journal derived chronologically from invoices
  const ledgerEntries: FinancialLedgerEntry[] = useMemo(() => {
    const rawEvents: Array<{
      id: string;
      date: string;
      term: string;
      referenceCode: string;
      entryType: 'debit' | 'credit';
      categoryLabel: string;
      description: string;
      debit: number;
      credit: number;
      sortOrder: number;
    }> = [];

    const chronological = [...invoices].reverse();
    chronological.forEach((inv, idx) => {
      const issued = inv.issuedDate || '2026-10-01';
      rawEvents.push({
        id: `JE-${inv.id.replace('INV-', '')}-D`,
        date: issued,
        term: inv.term || 'الخريف 2026',
        referenceCode: inv.id,
        entryType: 'debit',
        categoryLabel: 'استحقاق رسوم دراسية',
        description: `قيد استحقاق: ${inv.description}`,
        debit: inv.amount,
        credit: 0,
        sortOrder: idx * 2,
      });

      if (inv.status === 'paid') {
        rawEvents.push({
          id: `JE-${inv.id.replace('INV-', '')}-C`,
          date: inv.paidDate || '2026-12-04',
          term: inv.term || 'الخريف 2026',
          referenceCode: inv.receiptId || `RCP-${inv.id.replace('INV-', '')}`,
          entryType: 'credit',
          categoryLabel: 'سداد وتحصيل إلكتروني',
          description: `تحصيل عبر ${inv.paymentMethod || 'سداد إلكتروني'}${
            inv.referenceNumber ? ` — مرجع ${inv.referenceNumber}` : ''
          }`,
          debit: 0,
          credit: inv.amount,
          sortOrder: idx * 2 + 1,
        });
      }
    });

    rawEvents.sort((a, b) => a.sortOrder - b.sortOrder);

    let running = 0;
    const computed: FinancialLedgerEntry[] = rawEvents.map((ev) => {
      running += ev.debit - ev.credit;
      return {
        id: ev.id,
        date: ev.date,
        term: ev.term,
        referenceCode: ev.referenceCode,
        entryType: ev.entryType,
        categoryLabel: ev.categoryLabel,
        description: ev.description,
        debit: ev.debit,
        credit: ev.credit,
        runningBalance: running,
      };
    });

    return computed.reverse();
  }, [invoices]);

  const totalDebit = useMemo(
    () => ledgerEntries.reduce((sum, e) => sum + e.debit, 0),
    [ledgerEntries],
  );
  const totalCredit = useMemo(
    () => ledgerEntries.reduce((sum, e) => sum + e.credit, 0),
    [ledgerEntries],
  );

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceFilter !== 'all' && inv.status !== invoiceFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q) ||
        (inv.receiptId || '').toLowerCase().includes(q) ||
        (inv.term || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, invoiceFilter, searchQuery]);

  const filteredLedgerEntries = useMemo(() => {
    return ledgerEntries.filter((entry) => {
      if (ledgerFilter !== 'all' && entry.entryType !== ledgerFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.referenceCode.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      );
    });
  }, [ledgerEntries, ledgerFilter, searchQuery]);

  const filteredReceipts = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return paidInvoices.filter((inv) => {
      if (!q) return true;
      return (
        (inv.receiptId || '').toLowerCase().includes(q) ||
        inv.id.toLowerCase().includes(q) ||
        (inv.referenceNumber || '').toLowerCase().includes(q) ||
        (inv.paymentMethod || '').toLowerCase().includes(q)
      );
    });
  }, [paidInvoices, receiptSearch]);

  const requiresReferenceInput =
    payMethod.includes('حوالة') || payMethod.includes('تفويض');

  const handlePayNow = () => {
    if (!activeTargetInvoice || activeTargetInvoice.status === 'paid') return;
    if (requiresReferenceInput && bankReference.trim().length < 4) {
      showToast('يرجى إدخال رقم المرجع المصرفي أو رقم التفويض المالي (4 خانات فأكثر)');
      return;
    }
    payCurrentInvoice(payMethod, {
      invoiceId: activeTargetInvoice.id,
      referenceNumber: bankReference.trim() || undefined,
    });
    setBankReference('');
  };

  const handleOpenPdfReceipt = (inv: InvoiceItem) => {
    const receiptCode = inv.receiptId || 'RCP-2026-4090';
    setSelectedReceiptId(receiptCode);
    setPrintDocKey('receipt');
    showToast(`تم تجهيز الإيصال المالي ${receiptCode} للطباعة والتنزيل (PDF)`);
    navigate(ScreenId.PrintingPdfViewer);
  };

  const handleExportLedgerCsv = () => {
    const header = ['رقم القيد', 'التاريخ', 'الفصل', 'المرجع', 'البيان', 'مدين (د.ل)', 'دائن (د.ل)', 'الرصيد التراكمي'];
    const rows = ledgerEntries.map((e) => [
      e.id,
      e.date,
      e.term,
      e.referenceCode,
      e.description,
      e.debit,
      e.credit,
      e.runningBalance,
    ]);
    const csv = buildSafeCsvContent(header, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'financial_ledger_LA-2025-1042.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('تم تصدير دفتر القيود المحاسبية بصيغة CSV بنجاح');
  };

  const handleSubmitDeferment = (e: React.FormEvent) => {
    e.preventDefault();
    if (deferReason.trim().length < 6) {
      showToast('يرجى كتابة مبرر واضح لطلب التقسيط أو التأجيل المالي');
      return;
    }
    requestFinancialDeferment(deferReason.trim(), installmentPlan);
    setDeferReason('');
    setDeferModalOpen(false);
  };

  const activeFeeRows = useMemo(() => feeCatalog.filter((f) => f.active), [feeCatalog]);
  const liveMscRate = activeFeeRows.find((f) => f.code === 'FEE-MSC-CR')?.amount ?? 120;
  const livePhdRate = activeFeeRows.find((f) => f.code === 'FEE-PHD-CR')?.amount ?? 160;
  const liveDipRate = activeFeeRows.find((f) => f.code === 'FEE-DIP-CR')?.amount ?? 95;
  const liveRenewalFee = activeFeeRows.find((f) => f.code === 'FEE-RNW-TERM')?.amount ?? 250;
  const liveServicesFee = activeFeeRows.find((f) => f.code === 'FEE-LIB-DIG')?.amount ?? 120;

  // Simulator calculation
  const calcRate =
    calcDegree === 'phd' ? livePhdRate : calcDegree === 'diploma' ? liveDipRate : liveMscRate;
  const calcTuition = calcCredits * calcRate;
  const calcRenewalFee = liveRenewalFee;
  const calcServicesFee = calcIncludeServices ? liveServicesFee : 0;
  const calcTotal = calcTuition + calcRenewalFee + calcServicesFee;

  return (
    <PortalLayout
      role={PortalRole.Student}
      title="المالية والرسوم الدراسية والقيود والإيصالات"
      subtitle="متابعة الفواتير الفصلية، القيود المحاسبية والمانعة، السداد الإلكتروني، وإيصالات الدفع المصدقة"
    >
      <RoleDirectorCue
        role={PortalRole.Student}
        activeEpisodeLabel="المسار المالي — تسوية الرسوم ورفع القيود وتوثيق الإيصالات"
        actions={[
          {
            id: 'fin_renewal',
            label: 'بوابة تجديد القيد (المادة 18)',
            statusText:
              renewalStatus === 'renewed'
                ? 'القيد مجدد'
                : renewalStatus === 'frozen'
                  ? 'إيقاف قيد'
                  : 'بانتظار التجديد',
            done: renewalStatus === 'renewed',
            onClick: () => navigate(ScreenId.EnrollmentRenewalPayment),
          },
          {
            id: 'fin_courses',
            label: `المقررات المسجلة (${selectedCredits || 9} س)`,
            statusText: 'مربوطة بالرسوم الفصلية',
            onClick: () => navigate(ScreenId.CourseRegistration),
          },
          {
            id: 'fin_pdf',
            label: 'طباعة الإيصال الرسمي PDF',
            statusText: paidInvoices[0]?.receiptId || 'RCP-2026-1120',
            done: tuitionPaid,
            onClick: () => {
              if (paidInvoices[0]) handleOpenPdfReceipt(paidInvoices[0]);
            },
          },
        ]}
      />

      {/* Top 4 Financial KPIs */}
      <section
        aria-label="المؤشرات المالية والقيود"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي الرسوم المستحقة
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              receipt_long
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {balanceDue.toLocaleString('en-US')}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {unpaidInvoices.length > 0
              ? `${unpaidInvoices.length} فاتورة مستحقة (${selectedCredits || 9} ساعات)`
              : 'لا توجد مستحقات حالية'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي المدفوعات المعتمدة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              account_balance_wallet
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {totalPaidAmount.toLocaleString('en-US')}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {paidInvoices.length} فواتير مسددة في السجل التراكمي
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              القيود المالية على القيد
            </h2>
            <span
              className={`material-symbols-outlined text-[20px] ${
                activeHoldsCount > 0 ? 'text-warning' : 'text-success'
              }`}
              aria-hidden="true"
            >
              {activeHoldsCount > 0 ? 'gavel' : 'verified_user'}
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {activeHoldsCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {activeHoldsCount > 0 ? 'قيود نشطة' : 'قيود مرفوعة'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-gutter-xs">
            <Badge variant={activeHoldsCount === 0 ? 'success' : 'warning'}>
              {activeHoldsCount === 0 ? 'خالص الذمة المالية' : 'يلزم السداد لرفع القيد'}
            </Badge>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              الإيصالات المالية المصدقة
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              verified
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {paidInvoices.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">إيصال معتمد</span>
          </div>
          <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
            آخر إيصال: {paidInvoices[0]?.receiptId || '—'}
          </p>
        </article>
      </section>

      {/* Navigation Tabs + Quick Search */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div
            role="tablist"
            aria-label="أقسام الشؤون المالية والرسوم والقيود والإيصالات"
            className="flex items-center gap-gutter-lg overflow-x-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'invoices'}
              onClick={() => setActiveTab('invoices')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'invoices'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الفواتير وتفصيل الرسوم والسداد
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'ledger'}
              onClick={() => setActiveTab('ledger')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'ledger'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              القيود المحاسبية والمالية ({activeHoldsCount > 0 ? `${activeHoldsCount} نشط` : 'خالص'})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'receipts'}
              onClick={() => setActiveTab('receipts')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'receipts'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              إيصالات الدفع المصدقة ({paidInvoices.length})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'schedule'}
              onClick={() => setActiveTab('schedule')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'schedule'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              لائحة الرسوم والحاسبة (501)
            </button>
          </div>
        </div>

        {/* TAB 1: INVOICES & ELECTRONIC PAYMENT */}
        {activeTab === 'invoices' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            {/* Left 8 Cols: Invoices & Itemized Breakdown */}
            <div className="xl:col-span-8 flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  {(
                    [
                      { key: 'all', label: `الكل (${invoices.length})` },
                      { key: 'unpaid', label: `غير مسددة (${unpaidInvoices.length})` },
                      { key: 'paid', label: `مسددة (${paidInvoices.length})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setInvoiceFilter(opt.key)}
                      className={`px-gutter-sm py-gutter-xs rounded border font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                        invoiceFilter === opt.key
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="بحث برقم الفاتورة أو الفصل..."
                    aria-label="بحث في الفواتير"
                    className="w-full pr-9 pl-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        رقم الفاتورة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البيان والفصل
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        تاريخ الاستحقاق
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        القيمة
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
                    {filteredInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                          لا توجد فواتير مطابقة لمعايير البحث الحالية.
                        </td>
                      </tr>
                    ) : (
                      filteredInvoices.map((inv) => {
                        const isExpanded = expandedInvoiceId === inv.id;
                        return (
                          <React.Fragment key={inv.id}>
                            <tr
                              className={`hover:bg-light-surface-container-low transition-colors duration-state-change ${
                                isExpanded ? 'bg-light-surface-container-low/60' : ''
                              }`}
                            >
                              <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedInvoiceId(isExpanded ? '' : inv.id)
                                  }
                                  className="inline-flex items-center gap-1 text-light-primary hover:underline whitespace-nowrap"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    {isExpanded ? 'expand_less' : 'expand_more'}
                                  </span>
                                  <span>{inv.id}</span>
                                </button>
                              </td>
                              <td className="px-gutter-md py-gutter-md">
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-body text-body-md text-light-on-surface">
                                    {inv.description}
                                  </span>
                                  <span className="font-body text-body-sm text-light-on-surface-variant">
                                    {inv.term || 'الخريف 2026'}
                                    {inv.paymentMethod ? ` · ${inv.paymentMethod}` : ''}
                                  </span>
                                </div>
                              </td>
                              <td className="px-gutter-md py-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                                {inv.dueDate || '2026-12-15'}
                              </td>
                              <td className="px-gutter-md py-gutter-md font-mono text-mono-md font-bold tabular-nums">
                                {inv.amount.toLocaleString('en-US')} د.ل
                              </td>
                              <td className="px-gutter-md py-gutter-md">
                                <Badge variant={inv.status === 'paid' ? 'success' : 'warning'}>
                                  {inv.status === 'paid'
                                    ? 'مسددة'
                                    : inv.status === 'pending_transfer'
                                      ? 'قيد مراجعة المالية'
                                      : 'غير مسددة'}
                                </Badge>
                              </td>
                              <td className="px-gutter-md py-gutter-md">
                                {inv.status === 'paid' ? (
                                  <div className="flex items-center gap-gutter-sm">
                                    <button
                                      type="button"
                                      onClick={() => setReceiptModalInvoice(inv)}
                                      className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                                    >
                                      معاينة الإيصال
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPdfReceipt(inv)}
                                      className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary whitespace-nowrap"
                                    >
                                      PDF
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedInvoiceId(inv.id)}
                                    className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                                  >
                                    عرض التفصيل
                                  </button>
                                )}
                              </td>
                            </tr>
                            {isExpanded && inv.breakdown && (
                              <tr className="bg-light-surface-container-low/40">
                                <td colSpan={6} className="px-gutter-lg py-gutter-md">
                                  <div className="flex flex-col gap-gutter-xs border-r-2 border-light-primary pr-gutter-md">
                                    <div className="flex items-center justify-between">
                                      <span className="font-label text-label-md text-light-on-surface">
                                        تفصيل بنود الفاتورة ({inv.id})
                                      </span>
                                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                                        تاريخ الإصدار: {inv.issuedDate || '2026-10-01'}
                                      </span>
                                    </div>
                                    {inv.breakdown.map((line, lIdx) => (
                                      <div
                                        key={`${inv.id}-line-${lIdx}`}
                                        className="flex items-center justify-between text-body-sm py-1 border-b border-light-outline-variant/50 last:border-b-0"
                                      >
                                        <span className="font-body text-light-on-surface">
                                          {line.label}
                                          {line.note ? (
                                            <span className="text-light-on-surface-variant"> · {line.note}</span>
                                          ) : null}
                                        </span>
                                        <span className="font-mono tabular-nums text-light-on-surface">
                                          {line.amount.toLocaleString('en-US')} د.ل
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right 4 Cols: Dynamic Electronic Payment & Bank Transfer Reference */}
            <article className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    السداد الإلكتروني الفوري
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {activeTargetInvoice
                      ? `الفاتورة: ${activeTargetInvoice.id} — ${activeTargetInvoice.term || 'خريف 2026'}`
                      : 'لا توجد فواتير مستحقة'}
                  </p>
                </div>
                <Badge variant={tuitionPaid ? 'success' : 'warning'}>
                  {tuitionPaid
                    ? 'مسددة'
                    : pendingTransferInvoices.length > 0
                      ? 'قيد مطابقة المالية'
                      : 'مستحقة'}
                </Badge>
              </header>

              <div className="flex flex-col gap-gutter-sm">
                {(activeTargetInvoice?.breakdown || [
                  {
                    label: `رسوم الساعات المعتمدة (${selectedCredits || 9} ساعات × ${liveMscRate} د.ل)`,
                    amount: (selectedCredits || 9) * liveMscRate,
                  },
                  { label: 'رسوم تجديد القيد الفصلي', amount: liveRenewalFee },
                  { label: 'الخدمات الرقمية والمكتبة المركزية', amount: liveServicesFee },
                ]).map((line, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-gutter-xs border-b border-light-outline-variant gap-gutter-sm"
                  >
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {line.label}
                    </span>
                    <span className="font-mono text-mono-md tabular-nums whitespace-nowrap">
                      {line.amount.toLocaleString('en-US')} د.ل
                    </span>
                  </div>
                ))}

                <div className="flex items-center justify-between pt-gutter-xs">
                  <span className="font-label text-label-lg text-light-on-surface">
                    الإجمالي المطلوب
                  </span>
                  <span className="font-mono text-title-lg text-light-primary tabular-nums">
                    {(activeTargetInvoice?.amount ?? balanceDue).toLocaleString('en-US')} د.ل
                  </span>
                </div>

                {!tuitionPaid && (
                  <>
                    <div className="flex flex-col gap-gutter-xs pt-gutter-sm">
                      <label htmlFor="pay-method" className="font-label text-label-md text-light-on-surface">
                        وسيلة الدفع الإلكتروني أو التحويل
                      </label>
                      <SearchableSelect
                        id="pay-method"
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value)}
                        searchPlaceholder="ابحث عن وسيلة السداد..."
                        className="w-full"
                      >
                        <option value="خدمة سداد / تداول (الدفع الفوري)">
                          خدمة سداد / تداول (الدفع الفوري)
                        </option>
                        <option value="بطاقة مصرفية محلية (موبي كاش / يسر)">
                          بطاقة مصرفية محلية (موبي كاش / يسر)
                        </option>
                        <option value="حوالة مصرفية موثقة (رقم إشعار)">
                          حوالة مصرفية موثقة (رقم إشعار)
                        </option>
                        <option value="تفويض جهة عمل / منحة دراسية">
                          تفويض جهة عمل / منحة دراسية
                        </option>
                      </SearchableSelect>
                    </div>

                    {requiresReferenceInput && (
                      <div className="flex flex-col gap-gutter-xs">
                        <label htmlFor="bank-ref" className="font-label text-label-md text-light-on-surface">
                          رقم المرجع المصرفي / خطاب التفويض
                        </label>
                        <input
                          id="bank-ref"
                          type="text"
                          value={bankReference}
                          onChange={(e) => setBankReference(e.target.value)}
                          placeholder="مثال: TRF-2026-99412"
                          className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-sm">
                {tuitionPaid ? (
                  <>
                    <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
                      <span className="font-body text-body-sm text-success">
                        تم السداد وإصدار الإيصال
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {paidInvoices[0]?.receiptId || 'RCP-2026-4090'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (paidInvoices[0]) handleOpenPdfReceipt(paidInvoices[0]);
                      }}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        print
                      </span>
                      <span className="font-label text-label-lg whitespace-nowrap">
                        طباعة / تنزيل الإيصال المعتمد (PDF)
                      </span>
                    </button>
                  </>
                ) : activeTargetInvoice?.status === 'pending_transfer' ? (
                  <>
                    <div className="p-gutter-sm rounded bg-warning-container/25 border border-warning/40 flex flex-col gap-1">
                      <span className="font-label text-label-md text-warning">
                        إشعار السداد بانتظار مطابقة موظف المالية
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        تم تسجيل طلب السداد ({activeTargetInvoice.referenceNumber || activeTargetInvoice.id})، وسيُصدر الإيصال المعتمد فور تأكيد الخزينة.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeferModalOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[36px] rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap transition-colors duration-state-change"
                    >
                      التماس تقسيط أو تأجيل قيد مالي
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePayNow}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        lock
                      </span>
                      <span className="font-label text-label-lg whitespace-nowrap">
                        إرسال إشعار السداد لمطابقة المالية
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeferModalOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[36px] rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap transition-colors duration-state-change"
                    >
                      التماس تقسيط أو تأجيل قيد مالي
                    </button>
                  </>
                )}
              </footer>
            </article>
          </div>
        )}

        {/* TAB 2: FINANCIAL HOLDS & ACCOUNTING JOURNAL LEDGER */}
        {activeTab === 'ledger' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Section A: Financial & Regulatory Holds */}
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    القيود المالية والإدارية المؤثرة على القيد الأكاديمي
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    الربط الآلي بين حالة السداد المالي وصلاحيات التسجيل، الامتحانات، وإصدار الإفادات
                  </p>
                </div>
                <Badge variant={activeHoldsCount === 0 ? 'success' : 'warning'}>
                  {activeHoldsCount === 0 ? 'جميع القيود مرفوعة' : `${activeHoldsCount} قيود نشطة`}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                {financialHolds.map((hold) => (
                  <article
                    key={hold.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {hold.code} · {hold.category}
                        </span>
                        <Badge variant={hold.active ? 'warning' : 'success'}>
                          {hold.active ? 'قيد نشط' : 'مرفوع'}
                        </Badge>
                      </div>
                      <h3 className="font-headline text-title-md text-light-on-surface">
                        {hold.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {hold.impact}
                      </p>
                    </div>

                    <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-xs">
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        {hold.active
                          ? `المستحق: ${hold.amountRequired.toLocaleString('en-US')} د.ل`
                          : `رُفع بتاريخ ${hold.clearedAt || '2026-12-04'}`}
                      </span>
                      {hold.active ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('invoices')}
                          className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                        >
                          سداد ورفع القيد
                        </button>
                      ) : (
                        <span className="font-label text-label-sm text-success whitespace-nowrap">
                          متاح للخدمة
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Section B: Double-Entry Accounting Ledger */}
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    دفتر الأستاذ والقيود المحاسبية التراكمية
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    سجل الحركات المالية التفصيلي (مدين: استحقاق رسوم · دائن: سداد وتحصيل)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs">
                  {(
                    [
                      { key: 'all', label: 'كل القيود' },
                      { key: 'debit', label: 'مدين (استحقاق)' },
                      { key: 'credit', label: 'دائن (سداد)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setLedgerFilter(opt.key)}
                      className={`px-gutter-sm py-gutter-xs rounded border font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                        ledgerFilter === opt.key
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleExportLedgerCsv}
                    className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      download
                    </span>
                    <span>تصدير CSV</span>
                  </button>
                </div>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        رقم القيد
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        التاريخ
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المرجع
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البيان المحاسبي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        مدين (د.ل)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        دائن (د.ل)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرصيد
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredLedgerEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md tabular-nums">
                          {entry.id}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {entry.date}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-primary tabular-nums">
                          {entry.referenceCode}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex flex-col">
                            <span className="font-body text-body-md text-light-on-surface">
                              {entry.description}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {entry.term} · {entry.categoryLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md tabular-nums text-light-on-surface">
                          {entry.debit > 0 ? entry.debit.toLocaleString('en-US') : '—'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md tabular-nums text-success">
                          {entry.credit > 0 ? entry.credit.toLocaleString('en-US') : '—'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold tabular-nums">
                          {entry.runningBalance.toLocaleString('en-US')} د.ل
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-light-surface-container-low border-t border-light-outline-variant">
                    <tr>
                      <td colSpan={4} className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface">
                        الإجماليات المحاسبية والرصيد الختامي
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold tabular-nums">
                        {totalDebit.toLocaleString('en-US')} د.ل
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold text-success tabular-nums">
                        {totalCredit.toLocaleString('en-US')} د.ل
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold text-light-primary tabular-nums">
                        {balanceDue.toLocaleString('en-US')} د.ل
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: CERTIFIED PAYMENT RECEIPTS */}
        {activeTab === 'receipts' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  سجل إيصالات الدفع المصدقة إلكترونياً
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  يمكن معاينة أي إيصال مالي أو طباعته بصيغة PDF موثقة برمز تحقق QR
                </p>
              </div>
              <div className="relative min-w-[240px] flex-1 max-w-xs">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder="بحث برقم الإيصال أو المرجع المصرفي..."
                  aria-label="بحث في إيصالات الدفع"
                  className="w-full pr-9 pl-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                />
              </div>
            </div>

            {filteredReceipts.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لا توجد إيصالات دفع مطابقة لعبارة البحث.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
                {filteredReceipts.map((inv) => {
                  const receiptCode = inv.receiptId || `RCP-${inv.id.replace('INV-', '')}`;
                  return (
                    <article
                      key={inv.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                    >
                      <div className="flex flex-col gap-gutter-sm">
                        <header className="flex items-start justify-between gap-gutter-sm">
                          <div>
                            <span className="font-mono text-title-md text-light-primary tabular-nums">
                              {receiptCode}
                            </span>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              {inv.term || 'الفصل الدراسي'} · فاتورة {inv.id}
                            </p>
                          </div>
                          <Badge variant="success">مصدق</Badge>
                        </header>

                        <div className="flex flex-col gap-gutter-xs py-gutter-sm border-y border-light-outline-variant text-body-sm">
                          <div className="flex justify-between gap-gutter-sm">
                            <span className="text-light-on-surface-variant">تاريخ السداد</span>
                            <span className="font-mono tabular-nums">{inv.paidDate || '2026-12-04'}</span>
                          </div>
                          <div className="flex justify-between gap-gutter-sm">
                            <span className="text-light-on-surface-variant">الوسيلة</span>
                            <span className="font-body text-left">
                              {inv.paymentMethod || 'سداد إلكتروني'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-gutter-sm">
                            <span className="text-light-on-surface-variant">المرجع المصرفي</span>
                            <span className="font-mono tabular-nums">
                              {inv.referenceNumber || 'TXN-2026-4090'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-gutter-sm pt-1">
                            <span className="font-label text-light-on-surface">المبلغ المسدد</span>
                            <span className="font-mono text-title-md text-success tabular-nums">
                              {inv.amount.toLocaleString('en-US')} د.ل
                            </span>
                          </div>
                        </div>
                      </div>

                      <footer className="flex items-center justify-between gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => setReceiptModalInvoice(inv)}
                          className="flex-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
                        >
                          معاينة التفاصيل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPdfReceipt(inv)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            picture_as_pdf
                          </span>
                          <span>PDF رسمي</span>
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: TUITION SCHEDULE & CALCULATOR */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-8 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                لائحة الرسوم الدراسية المعتمدة — الدراسات العليا (501)
              </h2>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرمز
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البند المالي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        ضابط الاحتساب
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        القيمة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {activeFeeRows.map((row) => (
                      <tr key={row.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-md font-mono text-body-sm tabular-nums text-light-primary">
                          {row.code}
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-body text-body-md text-light-on-surface">{row.title}</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {row.regulationRef} · {row.programLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {row.basis}
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md font-bold tabular-nums">
                          {row.amount.toLocaleString('en-US')} د.ل
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <article className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  حاسبة الرسوم الفصلية التقديرية
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تقدير التكلفة وفق أحدث تعريفة معتمدة من الشؤون المالية
                </p>
              </header>

              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="calc-degree" className="font-label text-label-md text-light-on-surface">
                    الدرجة العلمية
                  </label>
                  <SearchableSelect
                    id="calc-degree"
                    value={calcDegree}
                    onChange={(e) => setCalcDegree(e.target.value as 'msc' | 'phd' | 'diploma')}
                    searchPlaceholder="ابحث في الدرجة العلمية..."
                    className="w-full"
                  >
                    <option value="msc">ماجستير ({liveMscRate} د.ل / ساعة)</option>
                    <option value="phd">دكتوراه ({livePhdRate} د.ل / ساعة)</option>
                    <option value="diploma">دبلوم عالي ({liveDipRate} د.ل / ساعة)</option>
                  </SearchableSelect>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label htmlFor="calc-credits" className="font-label text-label-md text-light-on-surface">
                      عدد الساعات المعتمدة
                    </label>
                    <span className="font-mono text-mono-md text-light-primary tabular-nums">
                      {calcCredits} ساعات
                    </span>
                  </div>
                  <input
                    id="calc-credits"
                    type="range"
                    min={3}
                    max={12}
                    step={3}
                    value={calcCredits}
                    onChange={(e) => setCalcCredits(Number(e.target.value))}
                    className="w-full accent-light-primary"
                  />
                </div>

                <label className="inline-flex items-center gap-gutter-sm pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calcIncludeServices}
                    onChange={(e) => setCalcIncludeServices(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="font-body text-body-sm text-light-on-surface">
                    تشمل رسوم المكتبة والخدمات الرقمية ({liveServicesFee} د.ل)
                  </span>
                </label>

                <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs text-body-sm">
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">رسوم الساعات ({calcCredits} × {calcRate})</span>
                    <span className="font-mono tabular-nums">{calcTuition.toLocaleString('en-US')} د.ل</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">رسم تجديد القيد الفصلي</span>
                    <span className="font-mono tabular-nums">{calcRenewalFee} د.ل</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">الخدمات الرقمية والمكتبة</span>
                    <span className="font-mono tabular-nums">{calcServicesFee} د.ل</span>
                  </div>
                  <div className="flex justify-between pt-gutter-xs border-t border-light-outline-variant">
                    <span className="font-label text-label-lg text-light-on-surface">الإجمالي التقديري</span>
                    <span className="font-mono text-title-lg text-light-primary tabular-nums">
                      {calcTotal.toLocaleString('en-US')} د.ل
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        )}
      </section>

      {/* Modal: Certified Payment Receipt Details */}
      <Modal
        open={Boolean(receiptModalInvoice)}
        onClose={() => setReceiptModalInvoice(null)}
        title="إيصال سداد مالي معتمد"
        subtitle={`رقم الفاتورة: ${receiptModalInvoice?.id || ''} · الفصل: ${receiptModalInvoice?.term || 'خريف 2026'}`}
      >
        {receiptModalInvoice && (
          <div className="flex flex-col gap-gutter-md">
            <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <div className="flex justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant">رقم الإيصال</span>
                <span className="font-mono text-mono-md font-bold text-light-primary tabular-nums">
                  {receiptModalInvoice.receiptId || 'RCP-2026-4090'}
                </span>
              </div>
              <div className="flex justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant">تاريخ الاعتماد</span>
                <span className="font-mono text-body-sm tabular-nums">
                  {receiptModalInvoice.paidDate || '2026-12-04'}
                </span>
              </div>
              <div className="flex justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant">الوسيلة</span>
                <span className="font-body text-body-sm">
                  {receiptModalInvoice.paymentMethod || 'سداد إلكتروني'}
                </span>
              </div>
              <div className="flex justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant">المرجع المصرفي</span>
                <span className="font-mono text-body-sm tabular-nums">
                  {receiptModalInvoice.referenceNumber || 'TXN-2026-4090'}
                </span>
              </div>
              <div className="flex justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant">البيان</span>
                <span className="font-body text-body-md text-left">{receiptModalInvoice.description}</span>
              </div>
              {receiptModalInvoice.breakdown && (
                <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-1">
                  {receiptModalInvoice.breakdown.map((b, i) => (
                    <div key={i} className="flex justify-between text-body-sm">
                      <span className="text-light-on-surface-variant">{b.label}</span>
                      <span className="font-mono tabular-nums">{b.amount.toLocaleString('en-US')} د.ل</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                <span className="font-label text-label-md text-light-on-surface">المبلغ المسدد</span>
                <span className="font-mono text-title-md text-success tabular-nums">
                  {receiptModalInvoice.amount.toLocaleString('en-US')} د.ل
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setReceiptModalInvoice(null)}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = receiptModalInvoice;
                  setReceiptModalInvoice(null);
                  handleOpenPdfReceipt(target);
                }}
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
              >
                تنزيل النسخة المصدقة (PDF)
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Financial Deferment / Installment Petition */}
      <Modal
        open={deferModalOpen}
        onClose={() => setDeferModalOpen(false)}
        title="التماس تقسيط أو تأجيل قيد مالي"
        subtitle="تُحال المعاملة إلى مكتب الشؤون المالية والمسجل العام للنظر الاستثنائي"
      >
        <form onSubmit={handleSubmitDeferment} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="inst-plan" className="font-label text-label-md text-light-on-surface">
              خطة الجدولة المقترحة
            </label>
            <SearchableSelect
              id="inst-plan"
              value={installmentPlan}
              onChange={(e) => setInstallmentPlan(e.target.value)}
              searchPlaceholder="ابحث في خطط التقسيط..."
              className="w-full"
            >
              <option value="دفعتان شهريتان (50% + 50%)">دفعتان شهريتان (50% + 50%)</option>
              <option value="ثلاث دفعات شهرية (40% + 30% + 30%)">
                ثلاث دفعات شهرية (40% + 30% + 30%)
              </option>
              <option value="تعليق القيد المالي مؤقتاً لحين ورود التفويض الوظيفي">
                تعليق القيد المالي مؤقتاً لحين ورود التفويض الوظيفي
              </option>
            </SearchableSelect>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="defer-reason" className="font-label text-label-md text-light-on-surface">
              المبررات والتفاصيل الداعمة
            </label>
            <textarea
              id="defer-reason"
              rows={3}
              value={deferReason}
              onChange={(e) => setDeferReason(e.target.value)}
              placeholder="اذكر سبب طلب التقسيط أو موعد استحقاق المنحة/التفويض المالي..."
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setDeferModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
            >
              إرسال الالتماس المالي
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
