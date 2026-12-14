import { FinancialLedgerEntry, InvoiceItem } from '../types/portal';

export interface FeeBreakdownRow {
  id: string;
  invoiceId: string;
  term: string;
  label: string;
  note?: string;
  amount: number;
  category: 'tuition' | 'renewal' | 'services' | 'assessment';
  categoryLabel: string;
  status: InvoiceItem['status'];
  issuedDate: string;
  dueDate: string;
  paidDate?: string;
  receiptId?: string;
}

export interface StudentFinancialSummary {
  totalAssessed: number;
  totalPaid: number;
  pendingTransferAmount: number;
  unpaidAmount: number;
  outstandingBalance: number;
  tuitionSubtotal: number;
  renewalSubtotal: number;
  servicesSubtotal: number;
  assessmentSubtotal: number;
  paidInvoiceCount: number;
  pendingInvoiceCount: number;
}

function classifyFeeCategory(label: string): {
  category: FeeBreakdownRow['category'];
  categoryLabel: string;
} {
  if (label.includes('ساعات') || label.includes('الساعة المعتمدة')) {
    return { category: 'tuition', categoryLabel: 'ساعات دراسية معتمدة' };
  }
  if (label.includes('تجديد القيد') || label.includes('القيد والقبول')) {
    return { category: 'renewal', categoryLabel: 'رسوم القيد والتجديد' };
  }
  if (label.includes('المكتبة') || label.includes('الخدمات') || label.includes('البطاقة')) {
    return { category: 'services', categoryLabel: 'خدمات ومكتبة رقمية' };
  }
  return { category: 'assessment', categoryLabel: 'رسوم إضافية ومناقشات' };
}

export function buildStudentLedgerEntries(
  studentInvoices: InvoiceItem[],
): FinancialLedgerEntry[] {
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

  const chronological = [...studentInvoices].reverse();
  chronological.forEach((inv, idx) => {
    rawEvents.push({
      id: `JE-${inv.id.replace('INV-', '')}-D`,
      date: inv.issuedDate || '2026-10-01',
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
}

export function buildStudentFeeBreakdown(
  studentInvoices: InvoiceItem[],
): FeeBreakdownRow[] {
  const rows: FeeBreakdownRow[] = [];

  studentInvoices.forEach((inv) => {
    const items =
      inv.breakdown && inv.breakdown.length > 0
        ? inv.breakdown
        : [{ label: inv.description, amount: inv.amount }];

    items.forEach((line, idx) => {
      const { category, categoryLabel } = classifyFeeCategory(line.label);
      rows.push({
        id: `${inv.id}-line-${idx}`,
        invoiceId: inv.id,
        term: inv.term || 'الخريف 2026',
        label: line.label,
        note: line.note,
        amount: line.amount,
        category,
        categoryLabel,
        status: inv.status,
        issuedDate: inv.issuedDate || '2026-10-01',
        dueDate: inv.dueDate || '2026-12-15',
        paidDate: inv.paidDate,
        receiptId: inv.receiptId,
      });
    });
  });

  return rows;
}

export function summarizeStudentFinances(
  studentInvoices: InvoiceItem[],
  breakdownRows: FeeBreakdownRow[],
): StudentFinancialSummary {
  const totalAssessed = studentInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  const paidInvoices = studentInvoices.filter((inv) => inv.status === 'paid');
  const pendingTransferInvoices = studentInvoices.filter(
    (inv) => inv.status === 'pending_transfer',
  );
  const unpaidInvoices = studentInvoices.filter((inv) => inv.status === 'unpaid');

  const totalPaid = paidInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  const pendingTransferAmount = pendingTransferInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  const unpaidAmount = unpaidInvoices.reduce((sum, inv) => sum + inv.amount, 0);

  return {
    totalAssessed,
    totalPaid,
    pendingTransferAmount,
    unpaidAmount,
    outstandingBalance: pendingTransferAmount + unpaidAmount,
    tuitionSubtotal: breakdownRows
      .filter((r) => r.category === 'tuition')
      .reduce((sum, r) => sum + r.amount, 0),
    renewalSubtotal: breakdownRows
      .filter((r) => r.category === 'renewal')
      .reduce((sum, r) => sum + r.amount, 0),
    servicesSubtotal: breakdownRows
      .filter((r) => r.category === 'services')
      .reduce((sum, r) => sum + r.amount, 0),
    assessmentSubtotal: breakdownRows
      .filter((r) => r.category === 'assessment')
      .reduce((sum, r) => sum + r.amount, 0),
    paidInvoiceCount: paidInvoices.length,
    pendingInvoiceCount: pendingTransferInvoices.length + unpaidInvoices.length,
  };
}
