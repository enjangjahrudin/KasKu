import { PDFDocument, rgb, StandardFonts, type RGB } from "pdf-lib";
import { formatDateID } from "../../lib/dates";
import { formatIDR } from "../../lib/money";

function hexToRgb(hex?: string | null): RGB {
  const clean = (hex || "#0F766E").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return rgb(15 / 255, 118 / 255, 110 / 255);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function safePdfText(input?: string | null): string {
  if (!input) return "";
  // Standard PDF WinAnsi fonts only support Latin-1 characters safely
  return input
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = safePdfText(text);
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface InvoicePdfData {
  docType: "INVOICE" | "QUOTATION";
  invoiceNo: string;
  status: string;
  issueDate: Date | string;
  dueDate: Date | string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  withholdingAmount: string;
  shippingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  notes?: string | null;
  terms?: string | null;
  emeteraiSerial?: string | null;
  currency?: string | null;
  contact: {
    name: string;
    companyName?: string | null;
    address?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  items: Array<{
    itemName: string;
    description?: string | null;
    quantity: string;
    unit: string;
    unitPrice: string;
    discountAmount: string;
    lineTotal: string;
  }>;
}

export interface BusinessPdfData {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  npwp?: string | null;
  brandColor?: string | null;
}

export interface BankPdfData {
  name: string;
  bankName?: string | null;
  accountNumber?: string | null;
  accountHolder?: string | null;
}

export async function generateInvoicePdf(
  invoice: InvoicePdfData,
  business: BusinessPdfData,
  bankAccounts: BankPdfData[] = []
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const margin = 44;
  const brand = hexToRgb(business.brandColor);
  const dark = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(100 / 255, 116 / 255, 139 / 255);
  const lightBg = rgb(248 / 255, 250 / 255, 252 / 255);
  const lineCol = rgb(226 / 255, 232 / 255, 240 / 255);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Top accent bar
  page.drawRectangle({
    x: 0,
    y: height - 10,
    width,
    height: 10,
    color: brand,
  });

  let y = height - 48;

  // Business header left
  page.drawText(safePdfText(business.name), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: dark,
  });

  const docTitle = invoice.docType === "QUOTATION" ? "PENAWARAN" : "INVOICE";
  const titleWidth = fontBold.widthOfTextAtSize(docTitle, 20);
  page.drawText(docTitle, {
    x: width - margin - titleWidth,
    y,
    size: 20,
    font: fontBold,
    color: brand,
  });

  y -= 16;
  const bizMeta = [business.address, business.phone, business.email, business.npwp ? `NPWP: ${business.npwp}` : ""]
    .filter(Boolean)
    .slice(0, 4);
  let leftY = y;
  for (const m of bizMeta) {
    for (const ln of wrapText(String(m), 44).slice(0, 2)) {
      page.drawText(ln, { x: margin, y: leftY, size: 9, font, color: muted });
      leftY -= 12;
    }
  }

  let rightY = y - 2;
  const metaRight = [
    `No: ${invoice.invoiceNo}`,
    `Tanggal: ${formatDateID(invoice.issueDate)}`,
    `Jatuh Tempo: ${formatDateID(invoice.dueDate)}`,
    `Status: ${invoice.status}`,
  ];
  for (const m of metaRight) {
    const w = font.widthOfTextAtSize(safePdfText(m), 9.5);
    page.drawText(safePdfText(m), {
      x: width - margin - w,
      y: rightY,
      size: 9.5,
      font: m.startsWith("No:") ? fontBold : font,
      color: m.startsWith("No:") ? dark : muted,
    });
    rightY -= 14;
  }

  y = Math.min(leftY, rightY) - 18;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: lineCol,
  });

  y -= 20;
  page.drawText("DITAGIHKAN KEPADA:", {
    x: margin,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  y -= 14;
  page.drawText(safePdfText(invoice.contact.companyName || invoice.contact.name), {
    x: margin,
    y,
    size: 11.5,
    font: fontBold,
    color: dark,
  });
  y -= 13;
  if (invoice.contact.companyName && invoice.contact.name) {
    page.drawText(safePdfText(`u.p. ${invoice.contact.name}`), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: muted,
    });
    y -= 12;
  }
  for (const extra of [invoice.contact.address, invoice.contact.phone, invoice.contact.email]) {
    if (!extra) continue;
    for (const ln of wrapText(extra, 60).slice(0, 2)) {
      page.drawText(ln, { x: margin, y, size: 9, font, color: muted });
      y -= 12;
    }
  }

  // Table Header
  y -= 16;
  const tableWidth = width - margin * 2;
  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: tableWidth,
    height: 24,
    color: lightBg,
  });
  page.drawText("ITEM / DESKRIPSI", { x: margin + 8, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("QTY", { x: margin + 275, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("HARGA", { x: margin + 338, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("TOTAL", { x: margin + 438, y: y + 2, size: 8.5, font: fontBold, color: dark });

  y -= 24;
  for (const item of invoice.items) {
    if (y < 140) break; // keep single clean page for MVP invoices
    const qtyNum = Number(item.quantity);
    const qtyText = Number.isInteger(qtyNum) ? String(qtyNum) : qtyNum.toFixed(2);

    page.drawText(safePdfText(item.itemName).slice(0, 42), {
      x: margin + 8,
      y,
      size: 9.5,
      font: fontBold,
      color: dark,
    });
    page.drawText(safePdfText(`${qtyText} ${item.unit}`), {
      x: margin + 275,
      y,
      size: 9,
      font,
      color: dark,
    });
    page.drawText(safePdfText(formatIDR(item.unitPrice)), {
      x: margin + 330,
      y,
      size: 9,
      font,
      color: dark,
    });
    const totalTxt = safePdfText(formatIDR(item.lineTotal));
    const tw = fontBold.widthOfTextAtSize(totalTxt, 9);
    page.drawText(totalTxt, {
      x: width - margin - 8 - tw,
      y,
      size: 9,
      font: fontBold,
      color: dark,
    });

    y -= 13;
    if (item.description) {
      for (const ln of wrapText(item.description, 52).slice(0, 2)) {
        page.drawText(ln, { x: margin + 8, y, size: 8, font, color: muted });
        y -= 10;
      }
    }
    if (Number(item.discountAmount) > 0) {
      page.drawText(safePdfText(`Diskon baris: -${formatIDR(item.discountAmount)}`), {
        x: margin + 8,
        y,
        size: 8,
        font,
        color: muted,
      });
      y -= 10;
    }

    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: width - margin, y: y + 4 },
      thickness: 0.5,
      color: lineCol,
    });
    y -= 12;
  }

  // Summary right block
  y -= 8;
  const sumLabelX = width - margin - 210;
  const drawSumRow = (label: string, value: string, bold = false, accent = false) => {
    const f = bold ? fontBold : font;
    const size = bold ? 10.5 : 9.5;
    const color = accent ? brand : bold ? dark : muted;
    page.drawText(safePdfText(label), { x: sumLabelX, y, size, font: f, color });
    const valTxt = safePdfText(value);
    const vw = f.widthOfTextAtSize(valTxt, size);
    page.drawText(valTxt, { x: width - margin - vw, y, size, font: f, color: accent ? brand : dark });
    y -= bold ? 18 : 14;
  };

  drawSumRow("Subtotal", formatIDR(invoice.subtotal));
  if (Number(invoice.discountAmount) > 0) {
    drawSumRow("Diskon", `-${formatIDR(invoice.discountAmount)}`);
  }
  if (Number(invoice.taxAmount) > 0) {
    drawSumRow("Pajak (PPN/PB1)", formatIDR(invoice.taxAmount));
  }
  if (Number(invoice.shippingAmount) > 0) {
    drawSumRow("Biaya Kirim", formatIDR(invoice.shippingAmount));
  }

  page.drawLine({
    start: { x: sumLabelX, y: y + 6 },
    end: { x: width - margin, y: y + 6 },
    thickness: 1,
    color: brand,
  });
  y -= 4;
  drawSumRow("TOTAL TAGIHAN", formatIDR(invoice.totalAmount), true, true);
  if (Number(invoice.paidAmount) > 0) {
    drawSumRow("Sudah Dibayar", `-${formatIDR(invoice.paidAmount)}`);
    drawSumRow("SISA TAGIHAN", formatIDR(invoice.balanceDue), true, false);
  }
  if (Number(invoice.withholdingAmount) > 0) {
    drawSumRow("Est. Potongan PPh", `-${formatIDR(invoice.withholdingAmount)}`);
  }

  // Payment Instructions & Notes
  y -= 14;
  if (bankAccounts.length > 0) {
    page.drawText("INSTRUKSI PEMBAYARAN TRANSFER:", {
      x: margin,
      y,
      size: 8.5,
      font: fontBold,
      color: dark,
    });
    y -= 13;
    for (const b of bankAccounts.slice(0, 3)) {
      const bankLine = `${b.bankName || b.name} - ${b.accountNumber || "-"} a.n. ${b.accountHolder || business.name}`;
      page.drawText(safePdfText(bankLine), { x: margin, y, size: 9, font, color: muted });
      y -= 12;
    }
    y -= 8;
  }

  if (invoice.notes) {
    page.drawText("CATATAN:", { x: margin, y, size: 8.5, font: fontBold, color: dark });
    y -= 12;
    for (const ln of wrapText(invoice.notes, 85).slice(0, 3)) {
      page.drawText(ln, { x: margin, y, size: 8.5, font, color: muted });
      y -= 11;
    }
    y -= 6;
  }

  if (invoice.terms) {
    page.drawText("SYARAT & KETENTUAN:", { x: margin, y, size: 8.5, font: fontBold, color: dark });
    y -= 12;
    for (const ln of wrapText(invoice.terms, 85).slice(0, 3)) {
      page.drawText(ln, { x: margin, y, size: 8.5, font, color: muted });
      y -= 11;
    }
  }

  // e-Meterai Elektronik Stamp Box (Peruri-ready)
  if (invoice.emeteraiSerial) {
    const sx = width - margin - 150;
    const sy = 56;
    page.drawRectangle({
      x: sx,
      y: sy,
      width: 150,
      height: 52,
      borderColor: brand,
      borderWidth: 1,
      color: lightBg,
    });
    page.drawText("METERAI ELEKTRONIK", {
      x: sx + 18,
      y: sy + 35,
      size: 8.5,
      font: fontBold,
      color: brand,
    });
    page.drawText("Rp 10.000", {
      x: sx + 48,
      y: sy + 23,
      size: 8,
      font: fontBold,
      color: dark,
    });
    page.drawText(safePdfText(invoice.emeteraiSerial), {
      x: sx + 10,
      y: sy + 9,
      size: 7,
      font,
      color: muted,
    });
  }

  // Footer
  page.drawText(safePdfText(`Dokumen dibuat secara otomatis oleh ${business.name}`), {
    x: margin,
    y: 28,
    size: 8,
    font,
    color: muted,
  });

  return doc.save();
}

export interface ReceiptPdfData {
  paymentNo: string;
  paymentDate: Date | string;
  amount: string;
  withholdingTaxAmount: string;
  method: string;
  referenceNo?: string | null;
  notes?: string | null;
  contactName?: string | null;
  walletName: string;
  allocations: Array<{ label: string; amount: string }>;
}

export async function generatePaymentReceiptPdf(
  payment: ReceiptPdfData,
  business: BusinessPdfData
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 420]); // A5 landscape
  const { width, height } = page.getSize();
  const margin = 40;
  const brand = hexToRgb(business.brandColor);
  const dark = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(100 / 255, 116 / 255, 139 / 255);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({ x: 0, y: height - 8, width, height: 8, color: brand });

  let y = height - 42;
  page.drawText(safePdfText(business.name), { x: margin, y, size: 14, font: fontBold, color: dark });
  const heading = "KUITANSI PEMBAYARAN";
  const hw = fontBold.widthOfTextAtSize(heading, 14);
  page.drawText(heading, { x: width - margin - hw, y, size: 14, font: fontBold, color: brand });

  y -= 18;
  page.drawText(safePdfText(`No. Kuitansi: ${payment.paymentNo}`), { x: margin, y, size: 9.5, font: fontBold, color: muted });
  const dtTxt = safePdfText(`Tanggal: ${formatDateID(payment.paymentDate)}`);
  page.drawText(dtTxt, { x: width - margin - font.widthOfTextAtSize(dtTxt, 9.5), y, size: 9.5, font, color: muted });

  y -= 28;
  const rows: Array<[string, string]> = [
    ["Diterima dari", payment.contactName || "-"],
    ["Metode Pembayaran", `${payment.method} (${payment.walletName})`],
    ["Referensi", payment.referenceNo || "-"],
    ["Nominal Diterima", formatIDR(payment.amount)],
  ];
  if (Number(payment.withholdingTaxAmount) > 0) {
    rows.push(["Potongan Pajak (PPh)", formatIDR(payment.withholdingTaxAmount)]);
  }

  for (const [label, val] of rows) {
    page.drawText(safePdfText(label), { x: margin, y, size: 10, font, color: muted });
    page.drawText(safePdfText(val), { x: margin + 150, y, size: 10, font: label.includes("Nominal") ? fontBold : font, color: dark });
    y -= 20;
  }

  if (payment.allocations.length > 0) {
    y -= 6;
    page.drawText("Untuk Pembayaran:", { x: margin, y, size: 9.5, font: fontBold, color: dark });
    y -= 15;
    for (const a of payment.allocations) {
      page.drawText(safePdfText(`- ${a.label}: ${formatIDR(a.amount)}`), {
        x: margin + 12,
        y,
        size: 9,
        font,
        color: muted,
      });
      y -= 14;
    }
  }

  page.drawText("LUNAS / DITERIMA", {
    x: width - margin - 115,
    y: 52,
    size: 11,
    font: fontBold,
    color: brand,
  });

  if (payment.notes) {
    page.drawText(safePdfText(`Catatan: ${payment.notes}`).slice(0, 80), {
      x: margin,
      y: 34,
      size: 8.5,
      font,
      color: muted,
    });
  }

  return doc.save();
}

export async function generateReportPdf(input: {
  title: string;
  businessName: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
  summaryRows?: Array<[string, string]>;
  brandColor?: string | null;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const brand = hexToRgb(input.brandColor);
  const dark = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(100 / 255, 116 / 255, 139 / 255);
  const lineCol = rgb(226 / 255, 232 / 255, 240 / 255);

  const pageSize: [number, number] = [595.28, 841.89];
  const margin = 40;
  const colCount = Math.max(1, input.columns.length);
  const usableW = pageSize[0] - margin * 2;
  const colW = usableW / colCount;

  let page = doc.addPage(pageSize);
  let y = pageSize[1] - 46;

  page.drawRectangle({ x: 0, y: pageSize[1] - 8, width: pageSize[0], height: 8, color: brand });
  page.drawText(safePdfText(input.title), { x: margin, y, size: 15, font: fontBold, color: dark });
  y -= 16;
  page.drawText(safePdfText(`${input.businessName} | ${input.subtitle}`), {
    x: margin,
    y,
    size: 9.5,
    font,
    color: muted,
  });
  y -= 24;

  const drawHeader = () => {
    page.drawRectangle({ x: margin, y: y - 5, width: usableW, height: 20, color: rgb(241 / 255, 245 / 255, 249 / 255) });
    input.columns.forEach((col, i) => {
      page.drawText(safePdfText(col).slice(0, 22), {
        x: margin + i * colW + 4,
        y: y + 1,
        size: 8,
        font: fontBold,
        color: dark,
      });
    });
    y -= 22;
  };

  drawHeader();

  for (const row of input.rows) {
    if (y < 60) {
      page = doc.addPage(pageSize);
      y = pageSize[1] - 48;
      drawHeader();
    }
    row.forEach((cell, i) => {
      page.drawText(safePdfText(cell).slice(0, 28), {
        x: margin + i * colW + 4,
        y,
        size: 8,
        font,
        color: dark,
      });
    });
    page.drawLine({
      start: { x: margin, y: y - 4 },
      end: { x: pageSize[0] - margin, y: y - 4 },
      thickness: 0.4,
      color: lineCol,
    });
    y -= 15;
  }

  if (input.summaryRows && input.summaryRows.length > 0) {
    y -= 10;
    for (const [label, val] of input.summaryRows) {
      if (y < 40) {
        page = doc.addPage(pageSize);
        y = pageSize[1] - 48;
      }
      page.drawText(safePdfText(label), { x: margin + 4, y, size: 9.5, font: fontBold, color: dark });
      const vw = fontBold.widthOfTextAtSize(safePdfText(val), 9.5);
      page.drawText(safePdfText(val), { x: pageSize[0] - margin - vw, y, size: 9.5, font: fontBold, color: brand });
      y -= 16;
    }
  }

  return doc.save();
}

export async function generatePurchaseOrderPdf(
  po: {
    poNo: string;
    status: string;
    orderDate: Date | string;
    expectedDate?: Date | string | null;
    subtotal: string;
    taxAmount: string;
    totalAmount: string;
    notes?: string | null;
    supplier: { name: string; companyName?: string | null; address?: string | null; phone?: string | null };
    items: Array<{ itemName: string; quantity: string; unit: string; unitPrice: string; lineTotal: string }>;
  },
  business: BusinessPdfData
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const margin = 44;
  const brand = hexToRgb(business.brandColor);
  const dark = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(100 / 255, 116 / 255, 139 / 255);
  const lineCol = rgb(226 / 255, 232 / 255, 240 / 255);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({ x: 0, y: height - 10, width, height: 10, color: brand });
  let y = height - 48;
  page.drawText(safePdfText(business.name), { x: margin, y, size: 15, font: fontBold, color: dark });
  const heading = "PURCHASE ORDER";
  page.drawText(heading, {
    x: width - margin - fontBold.widthOfTextAtSize(heading, 18),
    y,
    size: 18,
    font: fontBold,
    color: brand,
  });

  y -= 20;
  page.drawText(safePdfText(`No. PO: ${po.poNo} | Status: ${po.status}`), { x: margin, y, size: 9.5, font: fontBold, color: muted });
  y -= 14;
  page.drawText(safePdfText(`Tanggal Order: ${formatDateID(po.orderDate)}${po.expectedDate ? ` | Estimasi Terima: ${formatDateID(po.expectedDate)}` : ""}`), {
    x: margin,
    y,
    size: 9,
    font,
    color: muted,
  });

  y -= 26;
  page.drawText("KEPADA SUPPLIER:", { x: margin, y, size: 8.5, font: fontBold, color: muted });
  y -= 13;
  page.drawText(safePdfText(po.supplier.companyName || po.supplier.name), { x: margin, y, size: 11, font: fontBold, color: dark });
  if (po.supplier.address) {
    y -= 12;
    page.drawText(safePdfText(po.supplier.address).slice(0, 75), { x: margin, y, size: 9, font, color: muted });
  }
  if (po.supplier.phone) {
    y -= 12;
    page.drawText(safePdfText(`Telp/WA: ${po.supplier.phone}`), { x: margin, y, size: 9, font, color: muted });
  }

  y -= 26;
  page.drawRectangle({ x: margin, y: y - 5, width: width - margin * 2, height: 22, color: rgb(248 / 255, 250 / 255, 252 / 255) });
  page.drawText("ITEM", { x: margin + 8, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("QTY", { x: margin + 275, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("HARGA", { x: margin + 340, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("TOTAL", { x: margin + 440, y: y + 2, size: 8.5, font: fontBold, color: dark });
  y -= 22;

  for (const it of po.items) {
    if (y < 130) break;
    page.drawText(safePdfText(it.itemName).slice(0, 40), { x: margin + 8, y, size: 9.5, font, color: dark });
    page.drawText(safePdfText(`${Number(it.quantity)} ${it.unit}`), { x: margin + 275, y, size: 9, font, color: dark });
    page.drawText(safePdfText(formatIDR(it.unitPrice)), { x: margin + 335, y, size: 9, font, color: dark });
    const tot = safePdfText(formatIDR(it.lineTotal));
    page.drawText(tot, { x: width - margin - 8 - fontBold.widthOfTextAtSize(tot, 9), y, size: 9, font: fontBold, color: dark });
    page.drawLine({ start: { x: margin, y: y - 5 }, end: { x: width - margin, y: y - 5 }, thickness: 0.4, color: lineCol });
    y -= 18;
  }

  y -= 10;
  const rx = width - margin - 190;
  page.drawText("Subtotal:", { x: rx, y, size: 9.5, font, color: muted });
  const sub = formatIDR(po.subtotal);
  page.drawText(sub, { x: width - margin - font.widthOfTextAtSize(sub, 9.5), y, size: 9.5, font, color: dark });
  y -= 15;
  if (Number(po.taxAmount) > 0) {
    page.drawText("Pajak:", { x: rx, y, size: 9.5, font, color: muted });
    const tax = formatIDR(po.taxAmount);
    page.drawText(tax, { x: width - margin - font.widthOfTextAtSize(tax, 9.5), y, size: 9.5, font, color: dark });
    y -= 15;
  }
  page.drawText("TOTAL PO:", { x: rx, y, size: 11, font: fontBold, color: dark });
  const tot = formatIDR(po.totalAmount);
  page.drawText(tot, { x: width - margin - fontBold.widthOfTextAtSize(tot, 11), y, size: 11, font: fontBold, color: brand });

  if (po.notes) {
    y -= 32;
    page.drawText("CATATAN:", { x: margin, y, size: 8.5, font: fontBold, color: dark });
    y -= 12;
    for (const ln of wrapText(po.notes, 82).slice(0, 3)) {
      page.drawText(ln, { x: margin, y, size: 8.5, font, color: muted });
      y -= 11;
    }
  }

  return doc.save();
}

export async function generateDeliveryNotePdf(
  dn: {
    deliveryNo: string;
    deliveryDate: Date | string;
    invoiceNo?: string | null;
    driverName?: string | null;
    vehicleNo?: string | null;
    shippingAddress?: string | null;
    notes?: string | null;
    recipient: { name: string; companyName?: string | null; phone?: string | null };
    items: Array<{ itemName: string; quantity: string; unit: string; notes?: string | null }>;
  },
  business: BusinessPdfData
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const margin = 44;
  const brand = hexToRgb(business.brandColor);
  const dark = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(100 / 255, 116 / 255, 139 / 255);
  const lineCol = rgb(226 / 255, 232 / 255, 240 / 255);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({ x: 0, y: height - 10, width, height: 10, color: brand });
  let y = height - 48;
  page.drawText(safePdfText(business.name), { x: margin, y, size: 15, font: fontBold, color: dark });
  const heading = "SURAT JALAN";
  page.drawText(heading, {
    x: width - margin - fontBold.widthOfTextAtSize(heading, 19),
    y,
    size: 19,
    font: fontBold,
    color: brand,
  });

  y -= 18;
  page.drawText(safePdfText(`No.: ${dn.deliveryNo}`), { x: margin, y, size: 10, font: fontBold, color: dark });
  y -= 13;
  page.drawText(safePdfText(`Tanggal: ${formatDateID(dn.deliveryDate)}${dn.invoiceNo ? ` | Ref. Invoice: ${dn.invoiceNo}` : ""}`), {
    x: margin,
    y,
    size: 9,
    font,
    color: muted,
  });

  y -= 26;
  page.drawText("DIKIRIM KEPADA:", { x: margin, y, size: 8.5, font: fontBold, color: muted });
  y -= 13;
  page.drawText(safePdfText(dn.recipient.companyName || dn.recipient.name), { x: margin, y, size: 11, font: fontBold, color: dark });
  if (dn.shippingAddress) {
    y -= 12;
    for (const ln of wrapText(dn.shippingAddress, 62).slice(0, 2)) {
      page.drawText(ln, { x: margin, y, size: 9, font, color: muted });
      y -= 12;
    }
  }
  if (dn.driverName || dn.vehicleNo) {
    y -= 4;
    page.drawText(safePdfText(`Pengirim / Supir: ${dn.driverName || "-"} | No. Kendaraan: ${dn.vehicleNo || "-"}`), {
      x: margin,
      y,
      size: 9,
      font,
      color: dark,
    });
  }

  // Tabel barang TANPA HARGA (standar Surat Jalan Indonesia)
  y -= 24;
  page.drawRectangle({ x: margin, y: y - 5, width: width - margin * 2, height: 22, color: rgb(248 / 255, 250 / 255, 252 / 255) });
  page.drawText("NO", { x: margin + 8, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("NAMA BARANG", { x: margin + 38, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("QTY", { x: margin + 305, y: y + 2, size: 8.5, font: fontBold, color: dark });
  page.drawText("KETERANGAN", { x: margin + 380, y: y + 2, size: 8.5, font: fontBold, color: dark });
  y -= 22;

  dn.items.forEach((it, idx) => {
    if (y < 180) return;
    page.drawText(String(idx + 1), { x: margin + 8, y, size: 9, font, color: muted });
    page.drawText(safePdfText(it.itemName).slice(0, 42), { x: margin + 38, y, size: 9.5, font: fontBold, color: dark });
    page.drawText(safePdfText(`${Number(it.quantity)} ${it.unit}`), { x: margin + 305, y, size: 9.5, font, color: dark });
    page.drawText(safePdfText(it.notes || "-").slice(0, 22), { x: margin + 380, y, size: 8.5, font, color: muted });
    page.drawLine({ start: { x: margin, y: y - 5 }, end: { x: width - margin, y: y - 5 }, thickness: 0.4, color: lineCol });
    y -= 20;
  });

  if (dn.notes) {
    y -= 10;
    page.drawText(safePdfText(`Catatan: ${dn.notes}`).slice(0, 88), { x: margin, y, size: 8.5, font, color: muted });
  }

  // 3 kolom tanda tangan (Pengirim, Supir/Kurir, Penerima)
  const sigY = 120;
  const colW = (width - margin * 2) / 3;
  ["Pengirim", "Supir / Kurir", "Penerima"].forEach((label, idx) => {
    const cx = margin + idx * colW;
    page.drawText(label, { x: cx + 28, y: sigY, size: 9.5, font: fontBold, color: dark });
    page.drawLine({
      start: { x: cx + 10, y: sigY - 58 },
      end: { x: cx + colW - 22, y: sigY - 58 },
      thickness: 0.7,
      color: muted,
    });
    page.drawText("( ........................ )", { x: cx + 14, y: sigY - 72, size: 8.5, font, color: muted });
  });

  return doc.save();
}
