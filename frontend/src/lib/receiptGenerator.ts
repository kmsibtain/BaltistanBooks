// src/lib/receiptGenerator.ts
import jsPDF from 'jspdf';

// ── Types ─────────────────────────────────────────────────────────────────────
export interface SaleItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;      // per-unit discount %
  discountAmt: number;      // per-unit discount in PKR
  finalUnitPrice: number;   // unitPrice - discountAmt
  total: number;            // finalUnitPrice * quantity
}

export interface SaleForReceipt {
  id: string;
  date: string;
  items: SaleItem[];
  subtotal: number;           // sum of item totals (after per-item discounts)
  blanketDiscountPct: number;
  blanketDiscountAmt: number;
  total: number;              // grandTotal after blanket discount
  paymentType: 'cash' | 'credit';
  creditorId?: string | null;
  creditorName?: string;
  showFullPriceBreakdown: boolean; // toggle for bill print detail
}

interface ReceiptOptions {
  sale: SaleForReceipt;
  invoiceNumber?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    minimumFractionDigits: 0,
  }).format(amount);

const formatDate = (dateString: string): string =>
  new Date(dateString).toLocaleDateString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

// ── Thermal Receipt (80mm) ────────────────────────────────────────────────────
export const generateReceipt = ({ sale, invoiceNumber }: ReceiptOptions) => {
  const { showFullPriceBreakdown: full } = sale;

  // Estimate height: extra lines for discount rows when full breakdown
  const extraLines = full
    ? sale.items.filter((i) => i.discountAmt > 0).length * 2
    : 0;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 220 + sale.items.length * 14 + extraLines * 5],
  });

  const pageWidth = 80;
  const margin = 5;
  let y = 10;

  const center = (text: string, fontSize = 10) => {
    doc.setFontSize(fontSize);
    const w = doc.getTextWidth(text);
    doc.text(text, (pageWidth - w) / 2, y);
    y += fontSize < 12 ? 5 : 7;
  };

  const leftText = (text: string, dy = 5) => { y += dy; doc.text(text, margin, y); };

  const rightText = (text: string) => {
    const w = doc.getTextWidth(text);
    doc.text(text, pageWidth - margin - w, y);
  };

  const divider = () => {
    doc.setDrawColor(200);
    y += 3;
    doc.line(margin, y, pageWidth - margin, y);
    y += 4;
  };

  // ── Header
  doc.setFont('helvetica', 'bold');
  center('BALTISTAN BOOK DEPOT', 14);
  doc.setFont('helvetica', 'normal');
  center('Quality Books & Stationery', 9);
  center('Skardu, Gilgit-Baltistan', 9);
  center('Phone: +92 3XX XXXXXXX', 9);
  divider();

  // ── Invoice meta
  const invNum = invoiceNumber || `INV-${Date.now().toString().slice(-8)}`;
  doc.setFontSize(9);
  leftText(`Invoice: ${invNum}`);
  leftText(`Date: ${formatDate(sale.date)}`);
  leftText(`Time: ${new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}`);
  leftText(`Payment: ${sale.paymentType.toUpperCase()}`);
  if (sale.paymentType === 'credit' && sale.creditorName) leftText(`Customer: ${sale.creditorName}`);
  else if (sale.paymentType === 'credit') leftText('Customer: Credit Sale');
  divider();

  // ── Items header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  leftText('ITEM', 0);
  rightText('AMOUNT');
  y -= 5;
  divider();

  // ── Items
  doc.setFont('helvetica', 'normal');
  sale.items.forEach((item) => {
    const lines = doc.splitTextToSize(item.productName, 50);
    lines.forEach((line: string, i: number) => {
      leftText(i === 0 ? line : '  ' + line);
    });

    if (full && item.discountAmt > 0) {
      // Show full breakdown: original price line
      leftText(`  ${item.quantity} × ${formatCurrency(item.unitPrice)} (orig)`);
      rightText(formatCurrency(item.unitPrice * item.quantity));
      // Discount line
      leftText(`  Disc ${item.discountPct.toFixed(1)}% = -${formatCurrency(item.discountAmt)}/unit`);
    } else {
      // Simple: qty × final unit price
      leftText(`  ${item.quantity} × ${formatCurrency(item.finalUnitPrice)}`);
    }

    rightText(formatCurrency(item.total));
    y += 2;
  });

  divider();

  // ── Subtotal / blanket discount / grand total
  if (full && sale.blanketDiscountAmt > 0) {
    doc.setFontSize(9);
    leftText('Subtotal:');
    rightText(formatCurrency(sale.subtotal));
    leftText(`Blanket Disc (${sale.blanketDiscountPct.toFixed(1)}%):`);
    rightText(`-${formatCurrency(sale.blanketDiscountAmt)}`);
    divider();
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  leftText('TOTAL:');
  rightText(formatCurrency(sale.total));
  divider();

  // ── Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  center('Thank you for shopping!', 9);
  center('Visit again', 9);
  y += 5;
  center(`*** ${invNum} ***`, 7);

  doc.save(`Receipt_${invNum}.pdf`);
  return invNum;
};

// ── A4 Invoice ────────────────────────────────────────────────────────────────
export const generateInvoice = ({ sale, invoiceNumber }: ReceiptOptions) => {
  const { showFullPriceBreakdown: full } = sale;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 20;
  let y = 20;

  // ── Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('BALTISTAN BOOK DEPOT', margin, y);
  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Quality Books & Stationery', margin, y);
  y += 6;
  doc.text('Main Bazaar, Skardu, Gilgit-Baltistan', margin, y);
  y += 6;
  doc.text('Phone: +92 3XX XXXXXXX', margin, y);

  // Invoice title
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE', pageWidth - margin - 50, 35);

  // Invoice details box
  const invNum = invoiceNumber || `INV-${Date.now().toString().slice(-8)}`;
  doc.setFillColor(240, 240, 240);
  doc.rect(pageWidth - margin - 80, 45, 80, 35, 'F');
  doc.setFontSize(10);
  doc.text(`Invoice #: ${invNum}`, pageWidth - margin - 75, 55);
  doc.text(`Date: ${formatDate(sale.date)}`, pageWidth - margin - 75, 63);
  doc.text(`Payment: ${sale.paymentType.toUpperCase()}`, pageWidth - margin - 75, 71);

  // Bill To
  y = 90;
  if (sale.paymentType === 'credit' && sale.creditorName) {
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', margin, y);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.text(sale.creditorName, margin, y);
  }

  // ── Table
  y = 110;

  // Column layout — different for full vs simple
  let headers: string[];
  let colX: number[];

  if (full) {
    headers = ['Description', 'Qty', 'Unit Price', 'Disc%', 'Disc Amt', 'Final'];
    colX = [margin, 82, 100, 130, 148, 175];
  } else {
    headers = ['Description', 'Qty', 'Unit Price', 'Amount'];
    colX = [margin, 100, 140, 170];
  }

  // Header row
  doc.setFillColor(55, 65, 81);
  doc.rect(margin, y, pageWidth - margin * 2, 10, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  headers.forEach((h, i) => doc.text(h, colX[i], y + 7));

  y += 15;
  doc.setTextColor(0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  // Item rows
  sale.items.forEach((item, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(249, 250, 251);
      doc.rect(margin, y - 1, pageWidth - margin * 2, 10, 'F');
    }

    const nameLines = doc.splitTextToSize(item.productName, full ? 58 : 90);
    doc.text(nameLines, colX[0], y + 5);
    doc.text(String(item.quantity), colX[1], y + 5);

    if (full) {
      doc.text(formatCurrency(item.unitPrice), colX[2], y + 5);
      doc.text(
        item.discountPct > 0 ? `${item.discountPct.toFixed(1)}%` : '—',
        colX[3], y + 5
      );
      doc.text(
        item.discountAmt > 0 ? `-${formatCurrency(item.discountAmt)}` : '—',
        colX[4], y + 5
      );
      doc.text(formatCurrency(item.total), colX[5], y + 5);
    } else {
      doc.text(formatCurrency(item.finalUnitPrice), colX[2], y + 5);
      doc.text(formatCurrency(item.total), colX[3], y + 5);
    }

    y += Math.max(10, nameLines.length * 6);
  });

  // ── Totals block
  const totalsLabelX = colX[colX.length - 2];
  const totalsValueX = colX[colX.length - 1];

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  if (full && sale.blanketDiscountAmt > 0) {
    doc.text('Subtotal:', totalsLabelX, y);
    doc.text(formatCurrency(sale.subtotal), totalsValueX, y);
    y += 8;
    doc.setTextColor(34, 197, 94); // green
    doc.text(`Blanket Discount (${sale.blanketDiscountPct.toFixed(1)}%):`, totalsLabelX - 30, y);
    doc.text(`-${formatCurrency(sale.blanketDiscountAmt)}`, totalsValueX, y);
    doc.setTextColor(0);
    y += 4;
    // divider line
    doc.setDrawColor(200);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 8;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('TOTAL:', totalsLabelX, y);
  doc.text(formatCurrency(sale.total), totalsValueX, y);

  // ── Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text('Thank you for your business!', pageWidth / 2, 270, { align: 'center' });

  doc.save(`Invoice_${invNum}.pdf`);
  return invNum;
};