import { generateInvoicePdf } from './invoice-pdf';
import { invoiceTracking } from './invoice-accounting';

// Both portals must load and render the same business invoice document.
// Callers retain their own authorisation checks before rendering.
export const invoiceDocumentRelations = {
  items: true,
  client: true,
  location: true,
  payments: { orderBy: { createdAt: 'desc' as const } },
};

export function renderInvoiceDocument(business: any, invoice: any) {
  return generateInvoicePdf({ business, invoice: invoiceTracking(invoice) });
}
