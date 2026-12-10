import { useState } from 'react';
import { Check, Copy, Download, FileText, ScanLine, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Libro } from '../types/bookstore';
import { buildArticleQrUrl, formatCurrency } from '../utils/bookstoreLogic';
import { exportSingleArticleQrPdf } from '../utils/pdfExport';
import { QrCodeCanvas } from './QrCodeCanvas';

interface QrLabelModalProps {
  libro: Libro | null;
  onClose: () => void;
  onSimulateScan: (libro: Libro) => void;
}

export function QrLabelModal({ libro, onClose, onSimulateScan }: QrLabelModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!libro) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://foliosur.app';
  const qrUrl = buildArticleQrUrl(origin, libro.isbn);

  async function handleDownloadPng() {
    if (!libro) return;
    const dataUrl = await QRCode.toDataURL(qrUrl, {
      margin: 2,
      width: 512,
      color: { dark: '#141413', light: '#FFFFFF' },
    });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `qr-${libro.isbn}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function handleDownloadPdf() {
    if (!libro) return;
    setDownloadingPdf(true);
    try {
      await exportSingleArticleQrPdf(libro, origin);
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Etiqueta QR de ${libro.titulo}`}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar etiqueta QR"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFECE5]"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-xs font-medium text-[#57534E]">
          Etiqueta QR estratégica · Góndola y Reposición
        </p>
        <h3 className="mt-1 pr-8 font-display text-xl font-semibold text-[#141413]">
          {libro.titulo}
        </h3>
        <p className="mt-0.5 text-xs text-[#57534E]">
          {libro.autor_nombre} · {libro.categoria_nombre} · SKU{' '}
          <span className="font-mono">{libro.isbn}</span>
        </p>

        <div className="mt-5 flex flex-col items-center gap-5 rounded-xl border border-[#E7E5E0] bg-white p-5 sm:flex-row">
          <QrCodeCanvas
            value={qrUrl}
            size={160}
            alt={`Código QR para ${libro.titulo} (${libro.isbn})`}
            className="shrink-0"
          />

          <div className="space-y-3 text-xs text-[#292524]">
            <div>
              <span className="font-mono text-lg font-semibold tabular-nums text-[#1B4332]">
                {formatCurrency(libro.precio)}
              </span>
              <span className="ml-2 text-[#57534E]">
                (Stock actual: <strong className="font-mono tabular-nums">{libro.stock}</strong> u.)
              </span>
            </div>

            <div className="space-y-1.5 leading-relaxed text-[#57534E]">
              <p>
                <strong className="text-[#141413]">Para clientes en local:</strong> al escanear desde el celular abre la ficha con stock real y compra directa.
              </p>
              <p>
                <strong className="text-[#141413]">Para control interno:</strong> al escanear con sesión de administrador filtra este SKU para reponer existencias al instante.
              </p>
            </div>

            <p className="break-all rounded border border-[#E7E5E0] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-[11px] text-[#57534E]">
              {qrUrl}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-60"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingPdf ? 'Generando...' : 'Etiqueta PDF'}
            </button>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copiar enlace
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSimulateScan(libro)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326]"
          >
            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            Probar vista escaneada
          </button>
        </div>
      </div>
    </div>
  );
}
