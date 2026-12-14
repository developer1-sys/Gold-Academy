import React, { useMemo, useState } from 'react';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PortalLayout } from '../components/PortalLayout';
import { RoleDirectorCue } from '../components/RoleDirectorCue';
import { SearchableSelect } from '../components/SearchableSelect';
import { usePortal } from '../context/PortalContext';
import { buildSafeCsvContent } from '../utils/csv';
import {
  buildStudentFeeBreakdown,
  buildStudentLedgerEntries,
  summarizeStudentFinances,
} from '../utils/financialLedger';
import { RBAC_GATES, SYSTEM_PLAYERS } from '../data/lifecycleGovernance';
import {
  FeeImpositionScope,
  FeePolicyCategory,
  FeePolicyItem,
  FinanceStudentAccount,
  PortalRole,
  ScreenId,
} from '../types/portal';

type OfficeTab =
  | 'accounts'
  | 'student_ledger'
  | 'fees_management'
  | 'holds_petitions'
  | 'receipts_audit'
  | 'permissions_charter';

function getPaymentStatusBadge(acc: FinanceStudentAccount): {
  label: string;
  variant: 'success' | 'warning' | 'error' | 'secondary';
} {
  if (acc.paymentStatus === 'paid' && !acc.holdActive) {
    return { label: 'مسدد وخالص', variant: 'success' };
  }
  if (acc.paymentStatus === 'pending_transfer') {
    return { label: 'حوالة بانتظار المطابقة', variant: 'warning' };
  }
  if (acc.paymentStatus === 'installment_plan') {
    return {
      label: acc.defermentApproved ? 'تقسيط معتمد' : 'التماس تقسيط',
      variant: acc.defermentApproved ? 'secondary' : 'warning',
    };
  }
  return { label: 'مستحق السداد', variant: 'error' };
}

export function FinanceOfficePortal() {
  const {
    financeAccounts,
    studentInvoicesById,
    requests,
    alumniCandidates,
    auditEntries,
    rbacMatrix,
    verifyFinancePayment,
    issueStudentFeeInvoice,
    feeCatalog,
    upsertFeePolicyItem,
    toggleFeePolicyActive,
    imposeFeeAssessment,
    toggleFinancialHold,
    reviewFinancialDefermentRequest,
    setPrintDocKey,
    setPrintStudentId,
    setSelectedReceiptId,
    navigate,
    showToast,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<OfficeTab>('accounts');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending_transfer' | 'unpaid' | 'installment_plan' | 'paid'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Per-Student Detailed Financial Ledger State
  const [selectedLedgerStudentId, setSelectedLedgerStudentId] = useState<string>('LA-2025-1042');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [ledgerTermFilter, setLedgerTermFilter] = useState<string>('all');
  const [ledgerSearchQuery, setLedgerSearchQuery] = useState<string>('');

  // Modal: Issue New Fee Invoice
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [targetStudentId, setTargetStudentId] = useState('LA-2025-1042');
  const [feePreset, setFeePreset] = useState('رسوم مناقشة وإيداع الرسالة العلمية');
  const [feeAmount, setFeeAmount] = useState(500);

  // Fee Imposition Form State
  const [selectedPolicyCode, setSelectedPolicyCode] = useState<string>('FEE-DEF-THS');
  const [imposeScope, setImposeScope] = useState<FeeImpositionScope>('program');
  const [imposeStudentId, setImposeStudentId] = useState<string>('LA-2025-1042');
  const [imposeProgramFilter, setImposeProgramFilter] = useState<string>('ماجستير');
  const [imposeDescription, setImposeDescription] = useState<string>(
    'رسوم مناقشة وإيداع الرسالة العلمية',
  );
  const [imposeAmount, setImposeAmount] = useState<number>(500);
  const [imposeDueDate, setImposeDueDate] = useState<string>('2026-12-28');
  const [imposeActivateHold, setImposeActivateHold] = useState<boolean>(true);

  // Fee Tariff Policy Modal State
  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [editingFeeId, setEditingFeeId] = useState<string | null>(null);
  const [draftFeeCode, setDraftFeeCode] = useState('');
  const [draftFeeTitle, setDraftFeeTitle] = useState('');
  const [draftFeeCategory, setDraftFeeCategory] = useState<FeePolicyCategory>('خدمات ومكتبة');
  const [draftFeeProgramScope, setDraftFeeProgramScope] = useState<
    'all' | 'msc' | 'phd' | 'diploma'
  >('all');
  const [draftFeeBasis, setDraftFeeBasis] = useState('');
  const [draftFeeAmount, setDraftFeeAmount] = useState<number>(150);
  const [draftFeeRegulation, setDraftFeeRegulation] = useState(
    'اللائحة المالية للدراسات العليا (501)',
  );
  const [draftFeeAutoApply, setDraftFeeAutoApply] = useState(false);

  const totalCollected = useMemo(
    () => financeAccounts.reduce((sum, a) => sum + a.amountPaid, 0),
    [financeAccounts],
  );
  const totalOutstanding = useMemo(
    () => financeAccounts.reduce((sum, a) => sum + a.amountDue, 0),
    [financeAccounts],
  );
  const pendingTransferCount = useMemo(
    () => financeAccounts.filter((a) => a.paymentStatus === 'pending_transfer').length,
    [financeAccounts],
  );
  const activeHoldsCount = useMemo(
    () => financeAccounts.filter((a) => a.holdActive).length,
    [financeAccounts],
  );

  const financialPetitions = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.department.includes('المالية') ||
          r.title.includes('تقسيط') ||
          r.title.includes('تأجيل قيد مالي'),
      ),
    [requests],
  );
  const pendingPetitionsCount = useMemo(
    () => financialPetitions.filter((r) => r.status === 'pending').length,
    [financialPetitions],
  );

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return financeAccounts.filter((acc) => {
      if (statusFilter !== 'all' && acc.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        acc.studentId.toLowerCase().includes(q) ||
        acc.studentName.toLowerCase().includes(q) ||
        acc.invoiceId.toLowerCase().includes(q) ||
        (acc.bankReference || '').toLowerCase().includes(q) ||
        (acc.receiptId || '').toLowerCase().includes(q)
      );
    });
  }, [financeAccounts, statusFilter, searchQuery]);

  const financeAuditEntries = useMemo(
    () =>
      auditEntries.filter(
        (e) =>
          e.actor.includes('FIN-OFF-01') ||
          e.detail.includes('سداد') ||
          e.detail.includes('مالي') ||
          e.detail.includes('إيصال') ||
          e.detail.includes('فاتورة'),
      ),
    [auditEntries],
  );

  const canCollect = Boolean(rbacMatrix[PortalRole.Finance]?.finance_assess_collect);
  const canManageHolds = Boolean(rbacMatrix[PortalRole.Finance]?.finance_holds_clearance);
  const financePlayer = SYSTEM_PLAYERS.find((p) => p.role === PortalRole.Finance);

  const selectedLedgerAccount = useMemo(
    () =>
      financeAccounts.find((a) => a.studentId === selectedLedgerStudentId) ?? financeAccounts[0],
    [financeAccounts, selectedLedgerStudentId],
  );

  const selectedStudentInvoices = useMemo(
    () =>
      selectedLedgerAccount ? studentInvoicesById[selectedLedgerAccount.studentId] || [] : [],
    [selectedLedgerAccount, studentInvoicesById],
  );

  const studentBreakdownRows = useMemo(
    () => buildStudentFeeBreakdown(selectedStudentInvoices),
    [selectedStudentInvoices],
  );

  const studentLedgerEntries = useMemo(
    () => buildStudentLedgerEntries(selectedStudentInvoices),
    [selectedStudentInvoices],
  );

  const studentSummary = useMemo(
    () => summarizeStudentFinances(selectedStudentInvoices, studentBreakdownRows),
    [selectedStudentInvoices, studentBreakdownRows],
  );

  const pendingStudentInvoices = useMemo(
    () => selectedStudentInvoices.filter((inv) => inv.status !== 'paid'),
    [selectedStudentInvoices],
  );

  const availableLedgerTerms = useMemo(() => {
    const terms = new Set<string>();
    selectedStudentInvoices.forEach((inv) => {
      if (inv.term) terms.add(inv.term);
    });
    return Array.from(terms);
  }, [selectedStudentInvoices]);

  const filteredStudentLedgerEntries = useMemo(() => {
    const q = ledgerSearchQuery.trim().toLowerCase();
    return studentLedgerEntries.filter((entry) => {
      if (ledgerTypeFilter !== 'all' && entry.entryType !== ledgerTypeFilter) return false;
      if (ledgerTermFilter !== 'all' && entry.term !== ledgerTermFilter) return false;
      if (!q) return true;
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.referenceCode.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [studentLedgerEntries, ledgerTypeFilter, ledgerTermFilter, ledgerSearchQuery]);

  const openStudentLedger = (studentId: string) => {
    setSelectedLedgerStudentId(studentId);
    setLedgerTypeFilter('all');
    setLedgerTermFilter('all');
    setLedgerSearchQuery('');
    setActiveTab('student_ledger');
  };

  const handlePrintSpecificReceipt = (studentId: string, receiptId: string) => {
    setPrintStudentId(studentId);
    setSelectedReceiptId(receiptId);
    setPrintDocKey('receipt');
    showToast(`تم تجهيز الإيصال المالي ${receiptId} للطباعة (PDF)`);
    navigate(ScreenId.PrintingPdfViewer);
  };

  const handleExportStudentLedgerCsv = () => {
    if (!selectedLedgerAccount) return;
    const header = [
      'رقم القيد',
      'التاريخ',
      'الفصل',
      'المرجع / الإيصال',
      'التصنيف',
      'البيان',
      'مدين (د.ل)',
      'دائن (د.ل)',
      'الرصيد التراكمي',
    ];
    const rows = studentLedgerEntries.map((e) => [
      e.id,
      e.date,
      e.term,
      e.referenceCode,
      e.categoryLabel,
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
    link.download = `student_ledger_${selectedLedgerAccount.studentId}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`تم تصدير دفتر الحساب المالي للطالب ${selectedLedgerAccount.studentName} بصيغة CSV`);
  };

  const handleIssueInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    issueStudentFeeInvoice(targetStudentId, feePreset, feeAmount);
    setInvoiceModalOpen(false);
  };

  const impositionTargets = useMemo(() => {
    return financeAccounts.filter((acc) => {
      if (imposeScope === 'single') return acc.studentId === imposeStudentId;
      if (imposeScope === 'program') {
        return acc.programName.includes(imposeProgramFilter);
      }
      return true;
    });
  }, [financeAccounts, imposeScope, imposeStudentId, imposeProgramFilter]);

  const handleSelectPolicyForImposition = (code: string) => {
    setSelectedPolicyCode(code);
    const matched = feeCatalog.find((f) => f.code === code);
    if (matched) {
      setImposeDescription(matched.title);
      setImposeAmount(matched.amount);
    }
  };

  const handleImposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    imposeFeeAssessment({
      feeCode: selectedPolicyCode === 'CUSTOM' ? undefined : selectedPolicyCode,
      description: imposeDescription,
      amount: imposeAmount,
      scope: imposeScope,
      studentId: imposeStudentId,
      programFilter: imposeProgramFilter,
      dueDate: imposeDueDate,
      activateHold: imposeActivateHold,
    });
  };

  const openNewFeePolicyModal = () => {
    setEditingFeeId(null);
    setDraftFeeCode('FEE-LAB-SEC');
    setDraftFeeTitle('رسوم المعامل التخصصية والعيادات التدريبية');
    setDraftFeeCategory('خدمات ومكتبة');
    setDraftFeeProgramScope('all');
    setDraftFeeBasis('مرة واحدة كل فصل للمقررات المعملية');
    setDraftFeeAmount(180);
    setDraftFeeRegulation('قرار اللجنة المالية للدراسات العليا');
    setDraftFeeAutoApply(false);
    setFeeModalOpen(true);
  };

  const openEditFeePolicyModal = (item: FeePolicyItem) => {
    setEditingFeeId(item.id);
    setDraftFeeCode(item.code);
    setDraftFeeTitle(item.title);
    setDraftFeeCategory(item.category);
    setDraftFeeProgramScope(item.programScope);
    setDraftFeeBasis(item.basis);
    setDraftFeeAmount(item.amount);
    setDraftFeeRegulation(item.regulationRef);
    setDraftFeeAutoApply(item.autoApplyOnEnrollment);
    setFeeModalOpen(true);
  };

  const handleSaveFeePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    const programLabelMap: Record<'all' | 'msc' | 'phd' | 'diploma', string> = {
      all: 'جميع البرامج',
      msc: 'الماجستير',
      phd: 'الدكتوراه',
      diploma: 'الدبلوم العالي',
    };
    const ok = upsertFeePolicyItem({
      id: editingFeeId || draftFeeCode.trim().toUpperCase(),
      code: draftFeeCode.trim().toUpperCase(),
      title: draftFeeTitle.trim(),
      category: draftFeeCategory,
      programScope: draftFeeProgramScope,
      programLabel: programLabelMap[draftFeeProgramScope],
      basis: draftFeeBasis.trim(),
      amount: draftFeeAmount,
      regulationRef: draftFeeRegulation.trim(),
      autoApplyOnEnrollment: draftFeeAutoApply,
      active: true,
      updatedAt: '2026-12-07',
    });
    if (ok) {
      setFeeModalOpen(false);
    }
  };

  const handlePrintStudentReceipt = (acc: FinanceStudentAccount) => {
    setPrintStudentId(acc.studentId);
    setSelectedReceiptId(acc.receiptId || 'RCP-2026-4090');
    setPrintDocKey('receipt');
    showToast(`تم تجهيز الإيصال المالي للطالب ${acc.studentName} للطباعة (PDF)`);
    navigate(ScreenId.PrintingPdfViewer);
  };

  const handleExportTreasuryCsv = () => {
    const header = [
      'الرقم الجامعي',
      'الطالب',
      'البرنامج',
      'الفاتورة',
      'المستحق (د.ل)',
      'المسدد (د.ل)',
      'الحالة',
      'المرجع المصرفي',
      'الإيصال',
      'القيد المالي',
    ];
    const rows = financeAccounts.map((a) => [
      a.studentId,
      a.studentName,
      a.programName,
      a.invoiceId,
      a.amountDue,
      a.amountPaid,
      a.paymentStatus,
      a.bankReference || '-',
      a.receiptId || '-',
      a.holdActive ? 'مقيد' : 'مرفوع',
    ]);
    const csv = buildSafeCsvContent(header, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'treasury_collections_fall_2026.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('تم تصدير كشف الخزينة والتحصيلات بصيغة CSV');
  };

  return (
    <PortalLayout
      role={PortalRole.Finance}
      title="بوابة الشؤون المالية والخزينة وبراءة الذمة"
      subtitle="مكتب التحصيل المالي: مطابقة الحوالات، إصدار المطالبات، رفع القيود المالية، وإصدار الإيصالات المصدقة"
    >
      <RoleDirectorCue
        role={PortalRole.Finance}
        activeEpisodeLabel="الحلقتان 3 و6: مطابقة الرسوم، إدارة القيود المالية، وإصدار براءة الذمة للمسجل"
        actions={[
          {
            id: 'fin_off_transfers',
            label: 'حوالات بانتظار المطابقة',
            statusText: `${pendingTransferCount} حوالة مصرفية معلقة`,
            urgent: pendingTransferCount > 0,
            done: pendingTransferCount === 0,
            onClick: () => {
              setActiveTab('accounts');
              setStatusFilter('pending_transfer');
            },
          },
          {
            id: 'fin_off_ledger',
            label: 'دفتر الأستاذ وتفصيل الرسوم',
            statusText: selectedLedgerAccount
              ? `${selectedLedgerAccount.studentName} (${selectedStudentInvoices.length} فواتير)`
              : `${financeAccounts.length} حسابات طلابية`,
            onClick: () => setActiveTab('student_ledger'),
          },
          {
            id: 'fin_off_fees_mgmt',
            label: 'إدارة وفرض الرسوم المالية',
            statusText: `${feeCatalog.filter((f) => f.active).length} بنود تعريفة مفعّلة`,
            onClick: () => setActiveTab('fees_management'),
          },
          {
            id: 'fin_off_holds',
            label: 'القيود المالية وبراءة الذمة',
            statusText: `${activeHoldsCount} حسابات مقيدة مالياً`,
            urgent: activeHoldsCount > 0,
            done: activeHoldsCount === 0,
            onClick: () => setActiveTab('holds_petitions'),
          },
        ]}
      />

      {/* Top 4 Treasury KPIs */}
      <section
        aria-label="مؤشرات الخزينة والتحصيل المالي"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              إجمالي التحصيلات المعتمدة
            </h2>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              account_balance
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-success tabular-nums">
              {totalCollected.toLocaleString('en-US')}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            مسجلة بدفتر الخزينة والإيصالات
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              المستحقات قيد التحصيل
            </h2>
            <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
              request_quote
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-primary tabular-nums">
              {totalOutstanding.toLocaleString('en-US')}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            عبر {financeAccounts.filter((a) => a.amountDue > 0).length} ملفات طلبة
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              حوالات بانتظار المطابقة
            </h2>
            <span className="material-symbols-outlined text-warning text-[20px]" aria-hidden="true">
              sync_alt
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-warning tabular-nums">
              {pendingTransferCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">حوالات مصرفية</span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            تتطلب تأكيد المرجع وإصدار الإيصال
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              القيود المالية المانعة
            </h2>
            <span className="material-symbols-outlined text-light-secondary text-[20px]" aria-hidden="true">
              gavel
            </span>
          </header>
          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {activeHoldsCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              من {financeAccounts.length} حسابات
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            تُرفع تلقائياً عند السداد أو التقسيط
          </p>
        </article>
      </section>

      {/* Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-xs">
          <div
            role="tablist"
            aria-label="أقسام مكتب الشؤون المالية"
            className="flex items-center gap-gutter-lg overflow-x-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'accounts'}
              onClick={() => setActiveTab('accounts')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'accounts'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              التحصيل والحوالات والفواتير
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'student_ledger'}
              onClick={() => setActiveTab('student_ledger')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'student_ledger'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              دفتر الأستاذ وتفصيل الرسوم
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'fees_management'}
              onClick={() => setActiveTab('fees_management')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'fees_management'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              إدارة وفرض الرسوم المالية ({feeCatalog.length})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'holds_petitions'}
              onClick={() => setActiveTab('holds_petitions')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'holds_petitions'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              القيود وبراءة الذمة والتقسيط ({activeHoldsCount + pendingPetitionsCount})
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'receipts_audit'}
              onClick={() => setActiveTab('receipts_audit')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'receipts_audit'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              الإيصالات وسجل التدقيق المالي
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'permissions_charter'}
              onClick={() => setActiveTab('permissions_charter')}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeTab === 'permissions_charter'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              حساب وصلاحيات موظف المالية
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              disabled={!canCollect}
              onClick={() => setInvoiceModalOpen(true)}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_card
              </span>
              <span>إصدار فاتورة مالية</span>
            </button>
            <button
              type="button"
              onClick={handleExportTreasuryCsv}
              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        {/* TAB 1: STUDENT ACCOUNTS & BANK TRANSFER VERIFICATION */}
        {activeTab === 'accounts' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {(
                  [
                    { key: 'all', label: `الكل (${financeAccounts.length})` },
                    { key: 'pending_transfer', label: `حوالات معلقة (${pendingTransferCount})` },
                    {
                      key: 'unpaid',
                      label: `مستحق (${financeAccounts.filter((a) => a.paymentStatus === 'unpaid').length})`,
                    },
                    {
                      key: 'installment_plan',
                      label: `تقسيط (${financeAccounts.filter((a) => a.paymentStatus === 'installment_plan').length})`,
                    },
                    {
                      key: 'paid',
                      label: `مسدد (${financeAccounts.filter((a) => a.paymentStatus === 'paid').length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatusFilter(item.key)}
                    className={`px-gutter-sm py-gutter-xs rounded border font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      statusFilter === item.key
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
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
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالرقم الجامعي أو المرجع..."
                  aria-label="بحث في الحسابات المالية للطلبة"
                  className="w-full pr-9 pl-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                />
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الرقم الجامعي والفاتورة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الطالب والبرنامج
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المرجع / الوسيلة
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المستحق
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      المسدد
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      الحالة والقيد
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      إجراء موظف المالية
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        لا توجد حسابات مالية مطابقة لعوامل التصفية.
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc) => {
                      const badge = getPaymentStatusBadge(acc);
                      return (
                        <tr
                          key={acc.studentId}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-mono text-mono-md font-bold tabular-nums block">
                              {acc.studentId}
                            </span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                              {acc.invoiceId} · {acc.term}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-md text-light-on-surface block">
                              {acc.studentName}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {acc.programName}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-sm text-light-on-surface block">
                              {acc.paymentMethod || 'بانتظار السداد'}
                            </span>
                            <span className="font-mono text-body-sm text-light-primary tabular-nums">
                              {acc.bankReference || acc.receiptId || '—'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md font-mono text-mono-md font-bold tabular-nums text-light-primary">
                            {acc.amountDue.toLocaleString('en-US')} د.ل
                          </td>
                          <td className="px-gutter-md py-gutter-md font-mono text-mono-md tabular-nums text-success">
                            {acc.amountPaid.toLocaleString('en-US')} د.ل
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant={badge.variant}>{badge.label}</Badge>
                              <span
                                className={`font-label text-label-sm ${
                                  acc.holdActive ? 'text-warning' : 'text-success'
                                }`}
                              >
                                {acc.holdActive ? 'قيد مالي مانع نشط' : 'خالص الذمة'}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-wrap items-center gap-gutter-xs">
                              {acc.amountDue > 0 && (
                                <button
                                  type="button"
                                  disabled={!canCollect}
                                  onClick={() => verifyFinancePayment(acc.studentId)}
                                  className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap"
                                >
                                  اعتماد السداد وإصدار إيصال
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!canManageHolds}
                                onClick={() => toggleFinancialHold(acc.studentId)}
                                className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low disabled:opacity-50 font-label text-label-md whitespace-nowrap"
                              >
                                {acc.holdActive ? 'رفع القيد (براءة ذمة)' : 'تفعيل قيد'}
                              </button>
                                {acc.receiptId && (
                                <button
                                  type="button"
                                  onClick={() => handlePrintStudentReceipt(acc)}
                                  className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-on-surface hover:text-light-primary font-label text-label-md whitespace-nowrap"
                                >
                                  إيصال PDF
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openStudentLedger(acc.studentId)}
                                className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-secondary hover:border-light-primary hover:text-light-primary font-label text-label-md whitespace-nowrap"
                              >
                                دفتر الطالب
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: DETAILED PER-STUDENT FINANCIAL LEDGER & TRANSPARENCY */}
        {activeTab === 'student_ledger' && selectedLedgerAccount && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Student Account Selector & Identity Bar */}
            <section
              aria-label="اختيار الطالب وملخص الذمة المالية"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
                <div className="flex-1 max-w-xl flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="ledger-student-select"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    عرض دفتر الأستاذ المالي وتفصيل الرسوم للطالب
                  </label>
                  <SearchableSelect
                    id="ledger-student-select"
                    value={selectedLedgerAccount.studentId}
                    onChange={(e) => {
                      setSelectedLedgerStudentId(e.target.value);
                      setLedgerTermFilter('all');
                      setLedgerTypeFilter('all');
                      setLedgerSearchQuery('');
                    }}
                    searchPlaceholder="ابحث باسم الطالب أو رقمه الجامعي أو البرنامج..."
                    className="w-full"
                  >
                    {financeAccounts.map((acc) => (
                      <option
                        key={acc.studentId}
                        value={acc.studentId}
                        data-keywords={`${acc.programName} ${acc.invoiceId}`}
                      >
                        {acc.studentName} ({acc.studentId}) — {acc.programName}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                  <button
                    type="button"
                    disabled={!canCollect}
                    onClick={() => {
                      setTargetStudentId(selectedLedgerAccount.studentId);
                      setInvoiceModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add_card
                    </span>
                    <span>إصدار مطالبة للطالب</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canManageHolds}
                    onClick={() => toggleFinancialHold(selectedLedgerAccount.studentId)}
                    className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {selectedLedgerAccount.holdActive ? 'lock_open' : 'lock'}
                    </span>
                    <span>
                      {selectedLedgerAccount.holdActive
                        ? 'رفع القيد المالي'
                        : 'تفعيل قيد مالي'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportStudentLedgerCsv}
                    className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:text-light-primary font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      download
                    </span>
                    <span>تصدير الدفتر CSV</span>
                  </button>
                </div>
              </div>

              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
                  <span className="font-headline text-title-md text-light-on-surface">
                    {selectedLedgerAccount.studentName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-light-primary tabular-nums">
                    {selectedLedgerAccount.studentId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedLedgerAccount.programName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    الفصل الحالي: {selectedLedgerAccount.term} ({selectedLedgerAccount.credits} ساعات مسجلة)
                  </span>
                </div>
                <Badge variant={getPaymentStatusBadge(selectedLedgerAccount).variant}>
                  {getPaymentStatusBadge(selectedLedgerAccount).label} ·{' '}
                  {selectedLedgerAccount.holdActive ? 'قيد مالي نشط' : 'خالص الذمة'}
                </Badge>
              </div>
            </section>

            {/* 4-Column Financial Transparency KPI Strip */}
            <section
              aria-label="ملخص الحساب المالي للطالب"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
            >
              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  إجمالي الرسوم الإلزامية والمفروضة
                </h3>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-headline-md text-light-on-surface tabular-nums">
                    {studentSummary.totalAssessed.toLocaleString('en-US')}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
                </div>
                <p className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                  عبر {selectedStudentInvoices.length} فواتير مسجلة ({studentBreakdownRows.length} بنود)
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  إجمالي المدفوعات المعتمدة
                </h3>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-headline-md text-success tabular-nums">
                    {studentSummary.totalPaid.toLocaleString('en-US')}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
                </div>
                <p className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                  {studentSummary.paidInvoiceCount} فواتير مسددة بإيصالات مصدقة
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  المدفوعات المعلقة والمستحقات
                </h3>
                <div className="flex items-baseline gap-1">
                  <span
                    className={`font-mono text-headline-md tabular-nums ${
                      studentSummary.outstandingBalance > 0 ? 'text-warning' : 'text-success'
                    }`}
                  >
                    {studentSummary.outstandingBalance.toLocaleString('en-US')}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">د.ل</span>
                </div>
                <p className="font-body text-body-xs text-light-on-surface-variant tabular-nums">
                  {studentSummary.pendingTransferAmount > 0
                    ? `منها ${studentSummary.pendingTransferAmount.toLocaleString('en-US')} د.ل حوالة قيد المطابقة`
                    : `${studentSummary.pendingInvoiceCount} فواتير غير مسددة`}
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  براءة الذمة والقيد الأكاديمي
                </h3>
                <div className="font-headline text-title-md text-light-on-surface">
                  {selectedLedgerAccount.holdActive ? 'مقيد حتى التسوية' : 'خالص الذمة بالكامل'}
                </div>
                <p className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                  آخر تحديث: {selectedLedgerAccount.updatedAt}
                </p>
              </article>
            </section>

            {/* Section 1: Mandatory Tuition Fees & Assessments Breakdown */}
            <section
              aria-label="تفصيل الرسوم الدراسية الإلزامية والمفروضة"
              className="flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    تفصيل الرسوم الدراسية الإلزامية والبنود المفروضة
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تفكيك كامل لرسوم الساعات المعتمدة، وتجديد القيد الفصلي، والخدمات الرقمية، وأي مطالبات إضافية لكل فصل.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-md font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                  <span>ساعات معتمدة: {studentSummary.tuitionSubtotal.toLocaleString('en-US')} د.ل</span>
                  <span>·</span>
                  <span>تجديد القيد: {studentSummary.renewalSubtotal.toLocaleString('en-US')} د.ل</span>
                  <span>·</span>
                  <span>خدمات ومكتبة: {studentSummary.servicesSubtotal.toLocaleString('en-US')} د.ل</span>
                  {studentSummary.assessmentSubtotal > 0 && (
                    <>
                      <span>·</span>
                      <span>رسوم إضافية: {studentSummary.assessmentSubtotal.toLocaleString('en-US')} د.ل</span>
                    </>
                  )}
                </div>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الفاتورة والفصل
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        تصنيف البند
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البيان التفصيلي والمرجع
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الإصدار / الاستحقاق
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        القيمة (د.ل)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة السداد
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {studentBreakdownRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant"
                        >
                          لا توجد بنود رسوم مسجلة لهذا الطالب بعد.
                        </td>
                      </tr>
                    ) : (
                      studentBreakdownRows.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <span className="font-mono text-mono-md font-semibold text-light-primary tabular-nums block">
                              {row.invoiceId}
                            </span>
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              {row.term}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                            {row.categoryLabel}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-body text-body-sm font-medium text-light-on-surface block">
                              {row.label}
                            </span>
                            {row.note && (
                              <span className="font-body text-body-xs text-light-on-surface-variant">
                                {row.note}
                              </span>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-xs text-light-on-surface-variant tabular-nums whitespace-nowrap">
                            <div>إصدار: {row.issuedDate}</div>
                            <div>استحقاق: {row.dueDate}</div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold text-light-on-surface tabular-nums whitespace-nowrap">
                            {row.amount.toLocaleString('en-US')} د.ل
                          </td>
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <Badge
                              variant={
                                row.status === 'paid'
                                  ? 'success'
                                  : row.status === 'pending_transfer'
                                    ? 'warning'
                                    : 'error'
                              }
                            >
                              {row.status === 'paid'
                                ? `مسدد (${row.paidDate || 'معتمد'})`
                                : row.status === 'pending_transfer'
                                  ? 'حوالة قيد المطابقة'
                                  : 'مستحق السداد'}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 2: Pending Payments & Open Balances */}
            <section
              aria-label="المدفوعات المعلقة والمستحقات المفتوحة"
              className="flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  المدفوعات المعلقة والمستحقات المفتوحة ({pendingStudentInvoices.length})
                </h2>
                {pendingStudentInvoices.length > 0 && (
                  <button
                    type="button"
                    disabled={!canCollect}
                    onClick={() => verifyFinancePayment(selectedLedgerAccount.studentId)}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs min-h-[38px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      verified
                    </span>
                    <span>
                      اعتماد تسوية الرصيد المفتوح ({selectedLedgerAccount.amountDue.toLocaleString('en-US')} د.ل)
                    </span>
                  </button>
                )}
              </div>

              {pendingStudentInvoices.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md">
                  <div className="flex items-center gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-success text-[22px]"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      لا توجد مدفوعات معلقة أو مستحقات غير مسددة في حساب {selectedLedgerAccount.studentName}.
                    </span>
                  </div>
                  <Badge variant="success">رصيد مستحق: 0 د.ل</Badge>
                </div>
              ) : (
                <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          رقم الفاتورة والفصل
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          البيان المالي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          وسيلة السداد / المرجع المصرفي
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          تاريخ الاستحقاق
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          المبلغ (د.ل)
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          الحالة
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {pendingStudentInvoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <span className="font-mono text-mono-md font-bold text-light-primary tabular-nums block">
                              {inv.id}
                            </span>
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              {inv.term || selectedLedgerAccount.term}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                            {inv.description}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-body text-body-sm text-light-on-surface block">
                              {inv.paymentMethod || 'بانتظار السداد الإلكتروني أو الحوالة'}
                            </span>
                            {inv.referenceNumber && (
                              <span className="font-mono text-body-xs text-light-primary tabular-nums">
                                مرجع: {inv.referenceNumber}
                              </span>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                            {inv.dueDate || '2026-12-15'}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold text-warning tabular-nums whitespace-nowrap">
                            {inv.amount.toLocaleString('en-US')} د.ل
                          </td>
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <Badge variant={inv.status === 'pending_transfer' ? 'warning' : 'error'}>
                              {inv.status === 'pending_transfer'
                                ? 'حوالة بانتظار المطابقة'
                                : 'مستحق لم يُدفع'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Section 3: Chronological Double-Entry Payment History Ledger */}
            <section
              aria-label="دفتر الأستاذ المالي وسجل المدفوعات التاريخي"
              className="flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    دفتر الأستاذ المالي وسجل المدفوعات التاريخي
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    سجل محاسبي متسلسل بقيود الاستحقاق (مدين) والمدفوعات المعتمدة (دائن) مع الرصيد التراكمي الجاري.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <div className="inline-flex items-center gap-1 p-1 bg-light-surface-container-low rounded-md border border-light-outline-variant">
                    {(
                      [
                        { key: 'all', label: `الكل (${studentLedgerEntries.length})` },
                        {
                          key: 'debit',
                          label: `الاستحقاقات (${studentLedgerEntries.filter((e) => e.entryType === 'debit').length})`,
                        },
                        {
                          key: 'credit',
                          label: `المدفوعات (${studentLedgerEntries.filter((e) => e.entryType === 'credit').length})`,
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setLedgerTypeFilter(opt.key)}
                        className={`px-3 py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums transition-colors duration-state-change ${
                          ledgerTypeFilter === opt.key
                            ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="تصفية سجل المدفوعات حسب الفصل"
                    value={ledgerTermFilter}
                    onChange={(e) => setLedgerTermFilter(e.target.value)}
                    className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface py-1.5 px-3"
                  >
                    <option value="all">جميع الفصول</option>
                    {availableLedgerTerms.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>

                  <input
                    type="search"
                    value={ledgerSearchQuery}
                    onChange={(e) => setLedgerSearchQuery(e.target.value)}
                    placeholder="بحث برقم القيد أو الإيصال..."
                    aria-label="بحث في سجل القيود والمدفوعات"
                    className="rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface py-1.5 px-3 min-w-[200px]"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        رقم القيد والتاريخ
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الفصل والمرجع
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البيان ووسيلة السداد
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        مدين (+)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        دائن (-)
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرصيد التراكمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المستند
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredStudentLedgerEntries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant"
                        >
                          لا توجد قيود محاسبية مطابقة لخيارات التصفية الحالية.
                        </td>
                      </tr>
                    ) : (
                      filteredStudentLedgerEntries.map((entry) => (
                        <tr
                          key={entry.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <span className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums block">
                              {entry.id}
                            </span>
                            <span className="font-mono text-body-xs text-light-on-surface-variant tabular-nums">
                              {entry.date}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            <span className="font-mono text-body-sm text-light-primary tabular-nums block">
                              {entry.referenceCode}
                            </span>
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              {entry.term}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-body text-body-sm text-light-on-surface block">
                              {entry.description}
                            </span>
                            <span className="font-body text-body-xs text-light-on-surface-variant">
                              {entry.categoryLabel}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                            {entry.debit > 0 ? `${entry.debit.toLocaleString('en-US')} د.ل` : '—'}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-success tabular-nums whitespace-nowrap">
                            {entry.credit > 0 ? `${entry.credit.toLocaleString('en-US')} د.ل` : '—'}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-md font-bold text-light-primary tabular-nums whitespace-nowrap">
                            {entry.runningBalance.toLocaleString('en-US')} د.ل
                          </td>
                          <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                            {entry.entryType === 'credit' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handlePrintSpecificReceipt(
                                    selectedLedgerAccount.studentId,
                                    entry.referenceCode,
                                  )
                                }
                                className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
                              >
                                إيصال PDF
                              </button>
                            ) : (
                              <span className="font-body text-body-xs text-light-on-surface-variant">
                                قيد مطالبة
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {studentLedgerEntries.length > 0 && (
                    <tfoot className="bg-light-surface-container-low border-t border-light-outline-variant font-mono tabular-nums">
                      <tr>
                        <td
                          colSpan={3}
                          className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface"
                        >
                          الإجمالي التراكمي للحساب
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-mono-md font-bold text-light-on-surface whitespace-nowrap">
                          {studentSummary.totalAssessed.toLocaleString('en-US')} د.ل
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-mono-md font-bold text-success whitespace-nowrap">
                          {studentSummary.totalPaid.toLocaleString('en-US')} د.ل
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-mono-md font-bold text-light-primary whitespace-nowrap">
                          {studentSummary.outstandingBalance.toLocaleString('en-US')} د.ل
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-xs text-light-on-surface-variant">
                          رصيد ختامي
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: FEE TARIFF MANAGEMENT & ASSESSMENT IMPOSITION */}
        {activeTab === 'fees_management' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Section A: Fee Imposition (فرض رسوم على طالب / برنامج / جميع الطلبة) */}
            <section
              aria-label="فرض وإصدار الرسوم المالية"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    فرض وإصدار رسوم مالية على الطلبة والبرامج
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تطبيق رسم معتمد أو مطالبة مخصصة على طالب محدد أو برنامج علمي كامل أو جميع الطلبة المقيدين مع تفعيل القيد المالي تلقائياً.
                  </p>
                </div>
                <div className="font-mono text-body-sm text-light-primary tabular-nums">
                  النطاق المستهدف: {impositionTargets.length} طلبة · الإجمالي:{' '}
                  {(impositionTargets.length * Math.max(0, imposeAmount)).toLocaleString('en-US')} د.ل
                </div>
              </header>

              <form onSubmit={handleImposeSubmit} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-gutter-md items-end">
                <div className="xl:col-span-4 flex flex-col gap-gutter-xs">
                  <label htmlFor="imp-policy" className="font-label text-label-md text-light-on-surface">
                    بند التعريفة المرجعي
                  </label>
                  <select
                    id="imp-policy"
                    value={selectedPolicyCode}
                    onChange={(e) => handleSelectPolicyForImposition(e.target.value)}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                  >
                    {feeCatalog
                      .filter((f) => f.active)
                      .map((f) => (
                        <option key={f.id} value={f.code}>
                          {f.code} — {f.title} ({f.amount} د.ل)
                        </option>
                      ))}
                    <option value="CUSTOM">بند مالي مخصص</option>
                  </select>
                </div>

                <div className="xl:col-span-3 flex flex-col gap-gutter-xs">
                  <label htmlFor="imp-scope" className="font-label text-label-md text-light-on-surface">
                    نطاق الفرض المالي
                  </label>
                  <select
                    id="imp-scope"
                    value={imposeScope}
                    onChange={(e) => setImposeScope(e.target.value as FeeImpositionScope)}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                  >
                    <option value="single">طالب محدد</option>
                    <option value="program">برنامج علمي كامل</option>
                    <option value="all">جميع الطلبة المقيدين ({financeAccounts.length})</option>
                  </select>
                </div>

                {imposeScope === 'single' && (
                  <div className="xl:col-span-5 flex flex-col gap-gutter-xs">
                    <label htmlFor="imp-student" className="font-label text-label-md text-light-on-surface">
                      الطالب المستهدف
                    </label>
                    <SearchableSelect
                      id="imp-student"
                      value={imposeStudentId}
                      onChange={(e) => setImposeStudentId(e.target.value)}
                      searchPlaceholder="ابحث باسم الطالب أو رقمه..."
                      className="w-full"
                    >
                      {financeAccounts.map((acc) => (
                        <option key={acc.studentId} value={acc.studentId}>
                          {acc.studentName} ({acc.studentId}) — {acc.programName}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>
                )}

                {imposeScope === 'program' && (
                  <div className="xl:col-span-5 flex flex-col gap-gutter-xs">
                    <label htmlFor="imp-program" className="font-label text-label-md text-light-on-surface">
                      البرنامج العلمي المستهدف
                    </label>
                    <select
                      id="imp-program"
                      value={imposeProgramFilter}
                      onChange={(e) => setImposeProgramFilter(e.target.value)}
                      className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                    >
                      <option value="ماجستير">برامج الماجستير</option>
                      <option value="دكتوراه">برامج الدكتوراه</option>
                      <option value="دبلوم">برامج الدبلوم العالي</option>
                      <option value="هندسة البرمجيات">ماجستير هندسة البرمجيات</option>
                    </select>
                  </div>
                )}

                {imposeScope === 'all' && (
                  <div className="xl:col-span-5 flex items-center text-body-sm text-light-on-surface-variant pb-2">
                    سيتم إدراج المطالبة المالية في حسابات جميع الطلبة المقيدين ({financeAccounts.length} حسابات).
                  </div>
                )}

                <div className="xl:col-span-5 flex flex-col gap-gutter-xs">
                  <label htmlFor="imp-desc" className="font-label text-label-md text-light-on-surface">
                    بيان الرسوم المفروضة
                  </label>
                  <input
                    id="imp-desc"
                    type="text"
                    required
                    value={imposeDescription}
                    onChange={(e) => setImposeDescription(e.target.value)}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
                  />
                </div>

                <div className="xl:col-span-2 flex flex-col gap-gutter-xs">
                  <label htmlFor="imp-amount" className="font-label text-label-md text-light-on-surface">
                    القيمة لكل طالب (د.ل)
                  </label>
                  <input
                    id="imp-amount"
                    type="number"
                    min={10}
                    max={25000}
                    required
                    value={imposeAmount}
                    onChange={(e) => setImposeAmount(Number(e.target.value))}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md text-light-on-surface tabular-nums"
                  />
                </div>

                <div className="xl:col-span-2 flex flex-col gap-gutter-xs">
                  <label htmlFor="imp-due" className="font-label text-label-md text-light-on-surface">
                    تاريخ الاستحقاق
                  </label>
                  <input
                    id="imp-due"
                    type="date"
                    value={imposeDueDate}
                    onChange={(e) => setImposeDueDate(e.target.value)}
                    className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm text-light-on-surface"
                  />
                </div>

                <div className="xl:col-span-3 flex flex-wrap items-center justify-between gap-gutter-sm">
                  <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={imposeActivateHold}
                      onChange={(e) => setImposeActivateHold(e.target.checked)}
                      className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-body text-body-xs text-light-on-surface">
                      تفعيل القيد المالي تلقائياً
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!canCollect || impositionTargets.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      gavel
                    </span>
                    <span>فرض الرسوم ({impositionTargets.length})</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Section B: Fee Tariff Catalog Management */}
            <section aria-label="إدارة جدول التعريفة والرسوم المعتمدة" className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    جدول التعريفة واللوائح المالية المعتمدة (اللائحة 501)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    أي تعديل على قيم الساعات أو الرسوم ينعكس فوراً في فواتير التسجيل وحاسبة الرسوم لدى الطلبة.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canCollect}
                  onClick={openNewFeePolicyModal}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_circle
                  </span>
                  <span>إضافة بند رسم مالي جديد</span>
                </button>
              </div>

              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الرمز والتصنيف
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البند المالي والمرجع اللائحي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        النطاق وضابط الاحتساب
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        القيمة المعتمدة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الحالة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الإدارة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {feeCatalog.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-mono text-mono-md font-bold text-light-primary tabular-nums block">
                            {item.code}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant">
                            {item.category}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface block">
                            {item.title}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant">
                            {item.regulationRef}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-sm text-light-on-surface block">
                            {item.programLabel}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant">
                            {item.basis}
                            {item.autoApplyOnEnrollment ? ' · تلقائي عند التسجيل' : ''}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md font-mono text-mono-md font-bold text-light-primary tabular-nums whitespace-nowrap">
                          {item.amount.toLocaleString('en-US')} د.ل
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <Badge variant={item.active ? 'success' : 'secondary'}>
                            {item.active ? 'مفعّل' : 'معطّل'}
                          </Badge>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <button
                              type="button"
                              disabled={!canCollect}
                              onClick={() => openEditFeePolicyModal(item)}
                              className="font-label text-label-md text-light-primary hover:underline disabled:opacity-50 whitespace-nowrap"
                            >
                              تعديل
                            </button>
                            <span aria-hidden="true" className="text-light-outline-variant">
                              ·
                            </span>
                            <button
                              type="button"
                              disabled={!canCollect}
                              onClick={() => toggleFeePolicyActive(item.id)}
                              className="font-label text-label-md text-light-secondary hover:underline disabled:opacity-50 whitespace-nowrap"
                            >
                              {item.active ? 'تعطيل' : 'تفعيل'}
                            </button>
                            <span aria-hidden="true" className="text-light-outline-variant">
                              ·
                            </span>
                            <button
                              type="button"
                              disabled={!item.active}
                              onClick={() => handleSelectPolicyForImposition(item.code)}
                              className="font-label text-label-md text-light-on-surface hover:text-light-primary disabled:opacity-40 whitespace-nowrap"
                            >
                              تجهيز للفرض
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: HOLDS, ALUMNI CLEARANCE & INSTALLMENT PETITIONS */}
        {activeTab === 'holds_petitions' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            {/* Petitions */}
            <section className="xl:col-span-6 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                التماسات التقسيط وتأجيل القيود المالية
              </h2>
              {financialPetitions.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg font-body text-body-md text-light-on-surface-variant">
                  لا توجد التماسات تقسيط أو تأجيل مالي واردة حالياً.
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {financialPetitions.map((req) => (
                    <article
                      key={req.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div>
                          <span className="font-mono text-body-sm text-light-primary tabular-nums">
                            {req.id} · {req.department}
                          </span>
                          <h3 className="font-headline text-title-md text-light-on-surface">
                            {req.title}
                          </h3>
                        </div>
                        <Badge
                          variant={
                            req.status === 'approved'
                              ? 'success'
                              : req.status === 'ready'
                                ? 'secondary'
                                : 'warning'
                          }
                        >
                          {req.statusLabel}
                        </Badge>
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex items-center justify-end gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                          <button
                            type="button"
                            disabled={!canManageHolds}
                            onClick={() => reviewFinancialDefermentRequest(req.id, 'rejected')}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-error disabled:opacity-50 font-label text-label-md whitespace-nowrap"
                          >
                            إرجاع لاستكمال الدفعة
                          </button>
                          <button
                            type="button"
                            disabled={!canManageHolds}
                            onClick={() => reviewFinancialDefermentRequest(req.id, 'approved')}
                            className="px-gutter-md py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-md whitespace-nowrap"
                          >
                            اعتماد التقسيط ورفع القيد مؤقتاً
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Alumni / Registration Financial Clearance */}
            <section className="xl:col-span-6 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                موقف براءة الذمة المالية للتخرج والتسجيل (متزامن مع المسجل العام)
              </h2>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الطالب / الخريج
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        موقف البراءة
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        الإجراء
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {alumniCandidates.map((cand) => {
                      const finAcc = financeAccounts.find((a) => a.studentId === cand.studentId);
                      return (
                        <tr key={cand.studentId} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-body text-body-md text-light-on-surface block">
                              {cand.name}
                            </span>
                            <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                              {cand.studentId} · {cand.program}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <Badge variant={cand.clearanceComplete ? 'success' : 'warning'}>
                              {cand.clearanceLabel}
                            </Badge>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            {finAcc ? (
                              <button
                                type="button"
                                disabled={!canManageHolds}
                                onClick={() => toggleFinancialHold(cand.studentId)}
                                className="font-label text-label-md text-light-primary hover:underline disabled:opacity-50 whitespace-nowrap"
                              >
                                {finAcc.holdActive ? 'منح براءة ذمة مالية' : 'تقييد مؤقت'}
                              </button>
                            ) : (
                              <span className="font-body text-body-sm text-success">مؤكد</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: RECEIPTS & FINANCIAL AUDIT LOG */}
        {activeTab === 'receipts_audit' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-6 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                الإيصالات المالية المصدقة الصادرة
              </h2>
              <div className="flex flex-col gap-gutter-sm">
                {financeAccounts
                  .filter((a) => Boolean(a.receiptId))
                  .map((acc) => (
                    <article
                      key={acc.studentId}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md"
                    >
                      <div>
                        <span className="font-mono text-title-md text-light-primary tabular-nums block">
                          {acc.receiptId}
                        </span>
                        <span className="font-body text-body-md text-light-on-surface block">
                          {acc.studentName} ({acc.studentId})
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {acc.paymentMethod || 'سداد إلكتروني'} · مرجع{' '}
                          {acc.bankReference || '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintStudentReceipt(acc)}
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0"
                      >
                        طباعة PDF
                      </button>
                    </article>
                  ))}
              </div>
            </div>

            <div className="xl:col-span-6 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                سجل تدقيق العمليات المالية
              </h2>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                {financeAuditEntries.length === 0 ? (
                  <div className="p-gutter-lg font-body text-body-md text-light-on-surface-variant">
                    لا توجد حركات مالية مسجلة بعد في هذه الجلسة.
                  </div>
                ) : (
                  financeAuditEntries.map((entry) => (
                    <div key={entry.id} className="p-gutter-md flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-body text-body-sm text-light-primary">
                          {entry.actor}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                          {entry.timestamp}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface">{entry.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: FINANCE OFFICER ACCOUNT & RBAC PERMISSIONS */}
        {activeTab === 'permissions_charter' && financePlayer && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <article className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                <div>
                  <span className="font-mono text-body-sm text-light-primary tabular-nums">
                    {financePlayer.actorCode}
                  </span>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    {financePlayer.actorName}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {financePlayer.stageTitle}
                  </p>
                </div>
                <Badge variant="success">حساب نشط ومفوّض</Badge>
              </header>

              <p className="font-body text-body-md text-light-on-surface leading-relaxed">
                {financePlayer.mandate}
              </p>

              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-label text-label-md text-success">المهام والصلاحيات المخوّلة</h3>
                <ul className="list-disc pr-5 flex flex-col gap-1 font-body text-body-sm text-light-on-surface">
                  {financePlayer.primaryActions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                <h3 className="font-label text-label-md text-light-error">قيود الفصل الوظيفي</h3>
                <ul className="list-disc pr-5 flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant">
                  {financePlayer.strictRestrictions.map((res) => (
                    <li key={res}>{res}</li>
                  ))}
                </ul>
              </div>
            </article>

            <section className="xl:col-span-7 flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                مصفوفة بوابات الصلاحيات التنفيذية لحساب موظف المالية (RBAC)
              </h2>
              <div className="w-full overflow-x-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        البوابة التنفيذية
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        المرجع التنظيمي
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                        حالة التخويل
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {RBAC_GATES.map((gate) => {
                      const allowed = Boolean(rbacMatrix[PortalRole.Finance]?.[gate.id]);
                      return (
                        <tr key={gate.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface">
                            {gate.label}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {gate.regulationRef}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <Badge variant={allowed ? 'success' : 'secondary'}>
                              {allowed ? 'مسموح حصرياً' : 'محظور (فصل مهام)'}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </section>

      {/* Modal: Issue Supplementary Student Invoice */}
      <Modal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        title="إصدار مطالبة / فاتورة مالية جديدة"
        subtitle="تُدرج الفاتورة فوراً في حساب الطالب وتفعّل القيد المالي المرتبط حتى السداد"
      >
        <form onSubmit={handleIssueInvoiceSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fin-student" className="font-label text-label-md">
              الطالب المستهدف
            </label>
            <SearchableSelect
              id="fin-student"
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              searchPlaceholder="ابحث باسم الطالب أو رقمه الجامعي..."
              className="w-full"
            >
              {financeAccounts.map((acc) => (
                <option key={acc.studentId} value={acc.studentId} data-keywords={acc.programName}>
                  {acc.studentName} ({acc.studentId})
                </option>
              ))}
            </SearchableSelect>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fin-desc" className="font-label text-label-md">
              البيان المالي
            </label>
            <input
              id="fin-desc"
              type="text"
              required
              value={feePreset}
              onChange={(e) => setFeePreset(e.target.value)}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fin-amount" className="font-label text-label-md">
              القيمة المستحقة (د.ل)
            </label>
            <input
              id="fin-amount"
              type="number"
              min={50}
              max={25000}
              required
              value={feeAmount}
              onChange={(e) => setFeeAmount(Number(e.target.value))}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md"
            />
          </div>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setInvoiceModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
            >
              إصدار الفاتورة وقيدها
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add / Edit Fee Tariff Policy */}
      <Modal
        open={feeModalOpen}
        onClose={() => setFeeModalOpen(false)}
        title={editingFeeId ? 'تعديل بند في جدول الرسوم المالية' : 'إضافة بند رسم مالي جديد'}
        subtitle="تُحفظ التعديلات في لائحة الرسوم المعتمدة وتؤثر مباشرة في احتساب الفواتير والفرض المالي"
      >
        <form onSubmit={handleSaveFeePolicy} className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fee-code" className="font-label text-label-md">
                رمز البند المالي
              </label>
              <input
                id="fee-code"
                type="text"
                required
                disabled={Boolean(editingFeeId)}
                value={draftFeeCode}
                onChange={(e) => setDraftFeeCode(e.target.value)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fee-amount" className="font-label text-label-md">
                القيمة المعتمدة (د.ل)
              </label>
              <input
                id="fee-amount"
                type="number"
                min={10}
                max={25000}
                required
                value={draftFeeAmount}
                onChange={(e) => setDraftFeeAmount(Number(e.target.value))}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-md tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fee-title" className="font-label text-label-md">
              اسم البند المالي
            </label>
            <input
              id="fee-title"
              type="text"
              required
              value={draftFeeTitle}
              onChange={(e) => setDraftFeeTitle(e.target.value)}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fee-cat" className="font-label text-label-md">
                التصنيف
              </label>
              <select
                id="fee-cat"
                value={draftFeeCategory}
                onChange={(e) => setDraftFeeCategory(e.target.value as FeePolicyCategory)}
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="ساعات دراسية">ساعات دراسية</option>
                <option value="تجديد قيد">تجديد قيد</option>
                <option value="خدمات ومكتبة">خدمات ومكتبة</option>
                <option value="مناقشة وتخرج">مناقشة وتخرج</option>
                <option value="غرامات وإجراءات">غرامات وإجراءات</option>
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="fee-scope" className="font-label text-label-md">
                نطاق البرنامج
              </label>
              <select
                id="fee-scope"
                value={draftFeeProgramScope}
                onChange={(e) =>
                  setDraftFeeProgramScope(e.target.value as 'all' | 'msc' | 'phd' | 'diploma')
                }
                className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="all">جميع البرامج</option>
                <option value="msc">الماجستير</option>
                <option value="phd">الدكتوراه</option>
                <option value="diploma">الدبلوم العالي</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fee-basis" className="font-label text-label-md">
              ضابط الاحتساب
            </label>
            <input
              id="fee-basis"
              type="text"
              required
              value={draftFeeBasis}
              onChange={(e) => setDraftFeeBasis(e.target.value)}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="fee-reg" className="font-label text-label-md">
              المرجع التنظيمي / القرار المالي
            </label>
            <input
              id="fee-reg"
              type="text"
              required
              value={draftFeeRegulation}
              onChange={(e) => setDraftFeeRegulation(e.target.value)}
              className="w-full rounded border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
            />
          </div>

          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={draftFeeAutoApply}
              onChange={(e) => setDraftFeeAutoApply(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">
              تطبيق تلقائي عند تسجيل المقررات الفصلية
            </span>
          </label>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setFeeModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-primary font-label text-label-lg whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
            >
              {editingFeeId ? 'حفظ تعديل البند' : 'اعتماد وإضافة البند'}
            </button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
