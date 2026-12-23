/**
 * Xác định hóa đơn đã trả tiền hay chưa (chỉ có/không, không tính số nợ)
 *
 * @module pages/invoices/utils/paymentStatus
 */

import type { Invoice } from '@/hooks/useInvoices';

export type InvoicePaymentStatus = 'paid' | 'unpaid';

/**
 * total_payment của hóa đơn cũ có thể không được sync lại sau khi khách trả nợ,
 * nên nếu khách đã hết công nợ thì coi như đã trả. Chỉ tin công nợ được sync
 * SAU ngày bán — nếu không, đơn vừa bán chịu sẽ bị báo nhầm là đã trả.
 *
 * @returns null với hóa đơn đã hủy
 */
export const getInvoicePaymentStatus = (
  invoice: Invoice
): InvoicePaymentStatus | null => {
  if (invoice.status_value?.toLowerCase().includes('hủy')) return null;

  if ((Number(invoice.total_payment) || 0) >= (Number(invoice.total) || 0)) {
    return 'paid';
  }

  const { customer, purchase_date: purchaseDate } = invoice;
  const debtCleared =
    customer?.debt != null &&
    Number(customer.debt) <= 0 &&
    !!customer.synced_at &&
    !!purchaseDate &&
    new Date(customer.synced_at) > new Date(purchaseDate);

  return debtCleared ? 'paid' : 'unpaid';
};
