import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { Libro, Venta } from '../types/bookstore';
import {
  buildArticleQrUrl,
  buildOrderPickupQrUrl,
  classifyStockStatus,
  computeInventoryMetrics,
  computeSalesMetrics,
  formatCurrency,
} from './bookstoreLogic';

function todayDateSlug(): string {
  return new Date().toISOString().slice(0, 10);
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportInventoryPdf(books: Libro[], categoryLabel = 'Todas'): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const metrics = computeInventoryMetrics(books);

  doc.setFontSize(16);
  doc.setTextColor(20, 20, 19);
  doc.text('Librería Folio Sur — Reporte de Stock e Inventario', 14, 16);

  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `Generado: ${new Date().toLocaleString('es-AR')}   |   Filtro: ${categoryLabel}   |   Artículos: ${metrics.totalTitles}   |   Unidades: ${metrics.totalUnits}   |   Valorización: ${formatCurrency(metrics.inventoryValue)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 29,
    head: [['Código / ISBN', 'Artículo', 'Marca / Autor', 'Categoría', 'Stock', 'Estado', 'Precio', 'Valorización']],
    body: books.map((b) => {
      const status = classifyStockStatus(b.stock);
      const statusLabel = status === 'agotado' ? 'Agotado' : status === 'bajo' ? 'Stock bajo' : 'Normal';
      return [
        b.isbn,
        b.titulo,
        b.autor_nombre,
        b.categoria_nombre,
        String(b.stock),
        statusLabel,
        formatCurrency(b.precio),
        formatCurrency(b.stock * b.precio),
      ];
    }),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [27, 67, 50], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 249, 246] },
    columnStyles: {
      4: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  doc.save(`folio-sur-inventario-${todayDateSlug()}.pdf`);
}

export function exportSalesPdf(sales: Venta[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const metrics = computeSalesMetrics(sales);

  doc.setFontSize(16);
  doc.setTextColor(20, 20, 19);
  doc.text('Librería Folio Sur — Historial de Ventas', 14, 16);

  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `Generado: ${new Date().toLocaleString('es-AR')}   |   Operaciones activas: ${metrics.totalOrders}   |   Artículos vendidos: ${metrics.unitsSold}   |   Facturación: ${formatCurrency(metrics.totalRevenue)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 29,
    head: [['Orden', 'Fecha', 'Cliente', 'Correo', 'Artículos', 'Pago', 'Estado', 'Total']],
    body: sales.map((s) => [
      `#${s.id}`,
      s.fecha_venta,
      s.cliente_nombre,
      s.cliente_email,
      s.items.map((i) => `${i.cantidad}x ${i.libro_titulo}`).join(', '),
      s.metodo_pago,
      s.estado,
      formatCurrency(s.total),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [27, 67, 50], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 249, 246] },
    columnStyles: {
      7: { halign: 'right' },
    },
  });

  doc.save(`folio-sur-ventas-${todayDateSlug()}.pdf`);
}

export async function exportPurchaseReceiptPdf(sale: Venta, origin: string): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const qrUrl = buildOrderPickupQrUrl(origin, sale.id);
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    margin: 1,
    width: 240,
    color: { dark: '#141413', light: '#FFFFFF' },
  });

  doc.setFontSize(18);
  doc.setTextColor(20, 20, 19);
  doc.text('Librería Folio Sur', 14, 18);

  doc.setFontSize(12);
  doc.setTextColor(27, 67, 50);
  doc.text(`Comprobante de Compra #${sale.id}`, 14, 26);

  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(`Cliente: ${sale.cliente_nombre} (${sale.cliente_email})`, 14, 35);
  doc.text(`Fecha: ${sale.fecha_venta}   |   Pago: ${sale.metodo_pago}   |   Estado: ${sale.estado}`, 14, 41);

  doc.addImage(qrDataUrl, 'PNG', 162, 12, 32, 32);
  doc.setFontSize(7.5);
  doc.text(`QR Retiro #${sale.id}`, 178, 48, { align: 'center' });

  autoTable(doc, {
    startY: 54,
    head: [['Artículo', 'Cant.', 'Precio unitario', 'Subtotal']],
    body: sale.items.map((item) => [
      item.libro_titulo,
      String(item.cantidad),
      formatCurrency(item.precio_unitario),
      formatCurrency(item.precio_unitario * item.cantidad),
    ]),
    styles: { fontSize: 9.5, cellPadding: 3 },
    headStyles: { fillColor: [27, 67, 50], textColor: 255 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFontSize(12);
  doc.setTextColor(20, 20, 19);
  doc.text(`Total abonado: ${formatCurrency(sale.total)}`, 196, finalY + 12, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  doc.text('Presentá este comprobante o el código QR en mostrador para retirar o verificar tu pedido.', 14, finalY + 22);

  doc.save(`folio-sur-comprobante-${sale.id}.pdf`);
}

export async function exportSingleArticleQrPdf(libro: Libro, origin: string): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const qrUrl = buildArticleQrUrl(origin, libro.isbn);
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    margin: 1,
    width: 320,
    color: { dark: '#141413', light: '#FFFFFF' },
  });

  // Printable shelf tag card centered at top
  doc.setDrawColor(214, 211, 205);
  doc.setFillColor(250, 249, 246);
  doc.roundedRect(25, 25, 160, 82, 3, 3, 'FD');

  doc.setFontSize(9);
  doc.setTextColor(87, 83, 78);
  doc.text(`LIBRERÍA FOLIO SUR  ·  ${libro.categoria_nombre.toUpperCase()}`, 33, 35);

  doc.setFontSize(15);
  doc.setTextColor(20, 20, 19);
  const titleLines = doc.splitTextToSize(libro.titulo, 95);
  doc.text(titleLines, 33, 45);

  doc.setFontSize(10);
  doc.setTextColor(87, 83, 78);
  doc.text(`${libro.autor_nombre}  ·  ${libro.editorial}`, 33, 62);

  doc.setFontSize(18);
  doc.setTextColor(27, 67, 50);
  doc.text(formatCurrency(libro.precio), 33, 78);

  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  doc.text(`Código / SKU: ${libro.isbn}`, 33, 88);
  doc.text('Escaneá para ver stock, ficha y comprar', 33, 95);

  doc.addImage(qrDataUrl, 'PNG', 133, 38, 44, 44);
  doc.setFontSize(7.5);
  doc.text(libro.isbn, 155, 88, { align: 'center' });

  doc.save(`folio-sur-etiqueta-qr-${libro.isbn}.pdf`);
}

export async function exportQrLabelSheetPdf(books: Libro[], origin: string): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cols = 2;
  const rowsPerPage = 4;
  const cardW = 88;
  const cardH = 58;
  const marginX = 14;
  const marginY = 24;
  const gapX = 6;
  const gapY = 6;

  doc.setFontSize(13);
  doc.setTextColor(20, 20, 19);
  doc.text('Librería Folio Sur — Lámina de Etiquetas QR para Góndola y Stock', 14, 15);

  for (let i = 0; i < books.length; i += 1) {
    if (i > 0 && i % (cols * rowsPerPage) === 0) {
      doc.addPage();
    }
    const indexOnPage = i % (cols * rowsPerPage);
    const col = indexOnPage % cols;
    const row = Math.floor(indexOnPage / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const book = books[i];
    const qrUrl = buildArticleQrUrl(origin, book.isbn);
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      margin: 1,
      width: 220,
      color: { dark: '#141413', light: '#FFFFFF' },
    });

    doc.setDrawColor(214, 211, 205);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

    doc.setFontSize(7);
    doc.setTextColor(87, 83, 78);
    doc.text(book.categoria_nombre.toUpperCase(), x + 4, y + 7);

    doc.setFontSize(9.5);
    doc.setTextColor(20, 20, 19);
    const wrappedTitle = doc.splitTextToSize(book.titulo, 49).slice(0, 2);
    doc.text(wrappedTitle, x + 4, y + 14);

    doc.setFontSize(8);
    doc.setTextColor(87, 83, 78);
    doc.text(book.autor_nombre.slice(0, 28), x + 4, y + 27);

    doc.setFontSize(13);
    doc.setTextColor(27, 67, 50);
    doc.text(formatCurrency(book.precio), x + 4, y + 39);

    doc.setFontSize(7.5);
    doc.setTextColor(87, 83, 78);
    doc.text(`SKU: ${book.isbn}`, x + 4, y + 47);
    doc.text('Escaneá para ficha o stock', x + 4, y + 52);

    doc.addImage(qrDataUrl, 'PNG', x + 55, y + 14, 29, 29);
  }

  doc.save(`folio-sur-etiquetas-qr-${todayDateSlug()}.pdf`);
}
