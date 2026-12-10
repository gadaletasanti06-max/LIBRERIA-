import { useEffect, useState, type FormEvent } from 'react';
import { FileText, Minus, Plus, ShoppingBag, Trash2, X, CheckCircle2 } from 'lucide-react';
import type { AuthUser, CartItem, Venta } from '../types/bookstore';
import { buildOrderPickupQrUrl, calculateCartTotals, formatCurrency } from '../utils/bookstoreLogic';
import { exportPurchaseReceiptPdf } from '../utils/pdfExport';
import { QrCodeCanvas } from './QrCodeCanvas';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  authToken: string | null;
  authUser: AuthUser | null;
  onRequireAuth: () => void;
  onClose: () => void;
  onUpdateQty: (libroId: number, delta: number) => void;
  onRemoveItem: (libroId: number) => void;
  onCheckoutSuccess: (sale: Venta) => void;
  onSendPurchaseEmail?: (sale: Venta) => void;
}

export function CartDrawer({
  open,
  items,
  authToken,
  authUser,
  onRequireAuth,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckoutSuccess,
  onSendPurchaseEmail,
}: CartDrawerProps) {
  const [nombre, setNombre] = useState(authUser?.nombre_completo ?? '');
  const [email, setEmail] = useState(authUser?.email ?? '');
  const [telefono, setTelefono] = useState(authUser?.telefono ?? '');
  const [metodoPago, setMetodoPago] = useState('Tarjeta');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedSale, setConfirmedSale] = useState<Venta | null>(null);

  useEffect(() => {
    if (authUser) {
      setNombre(authUser.nombre_completo);
      setEmail(authUser.email);
      setTelefono(authUser.telefono ?? '');
    }
  }, [authUser]);

  if (!open) return null;

  const totals = calculateCartTotals(items);
  const linkedAiId = items.find((i) => i.consultaIaId)?.consultaIaId ?? null;
  const isLockedUserAccount = authUser?.rol === 'user';

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!authToken || !authUser) {
      onClose();
      onRequireAuth();
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          nombre_completo: nombre,
          email,
          telefono,
          metodo_pago: metodoPago,
          consulta_ia_id: linkedAiId,
          items: items.map((i) => ({
            libro_id: i.libro.id,
            cantidad: i.cantidad,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'No se pudo procesar la venta.');
        return;
      }

      setConfirmedSale(data.sale);
      setNombre('');
      setEmail('');
      setTelefono('');
      onCheckoutSuccess(data.sale);
    } catch {
      setErrorMsg('Error de conexión con el servidor al registrar la venta.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseDrawer() {
    setConfirmedSale(null);
    setErrorMsg(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Bolsa de compras"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#E7E5E0] bg-[#FAF9F6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E7E5E0] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#141413]">
              Bolsa de compras
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Cerrar bolsa de compras"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#EFECE5] hover:text-[#141413] focus-visible:outline-2 focus-visible:outline-[#1B4332]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmedSale ? (
            <div className="rounded-xl border border-[#D4E2D9] bg-white p-5">
              <div className="flex items-center gap-2.5 text-[#1B4332]">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold">
                  Venta #{confirmedSale.id} confirmada
                </h3>
              </div>
              <p className="mt-2 text-sm text-[#57534E]">
                Tu compra quedó confirmada y ya estamos preparando tus artículos.
              </p>

              <div className="mt-4 border-t border-[#E7E5E0] pt-4 text-sm">
                <div className="flex justify-between py-1">
                  <span className="text-[#57534E]">Cliente</span>
                  <span className="font-medium text-[#141413]">{confirmedSale.cliente_nombre}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#57534E]">Método de pago</span>
                  <span className="font-medium text-[#141413]">{confirmedSale.metodo_pago}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-[#E7E5E0] pt-2 text-base font-semibold">
                  <span>Total abonado</span>
                  <span className="font-mono tabular-nums text-[#141413]">
                    {formatCurrency(confirmedSale.total)}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-4 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] p-3">
                <QrCodeCanvas
                  value={buildOrderPickupQrUrl(
                    typeof window !== 'undefined' ? window.location.origin : 'https://foliosur.app',
                    confirmedSale.id
                  )}
                  size={84}
                  alt={`QR de retiro para compra #${confirmedSale.id}`}
                  className="shrink-0"
                />
                <div className="text-xs text-[#57534E]">
                  <p className="font-semibold text-[#141413]">QR de retiro en mostrador</p>
                  <p className="mt-0.5 leading-relaxed">
                    Presentá este código al retirar para validar tu orden #{confirmedSale.id} al instante.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    exportPurchaseReceiptPdf(
                      confirmedSale,
                      typeof window !== 'undefined' ? window.location.origin : 'https://foliosur.app'
                    )
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-xs font-medium text-[#141413] transition-colors hover:bg-[#EFECE5]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Descargar comprobante PDF
                </button>
                {onSendPurchaseEmail && (
                  <button
                    type="button"
                    onClick={() => onSendPurchaseEmail(confirmedSale)}
                    className="w-full rounded-lg border border-[#1B4332] bg-white px-4 py-2 text-xs font-medium text-[#1B4332] transition-colors hover:bg-[#F2F6F3]"
                  >
                    Enviar comprobante por Gmail
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-full rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326]"
                >
                  Seguir explorando el catálogo
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-display text-base font-medium text-[#141413]">
                Tu bolsa está vacía
              </p>
              <p className="mt-1.5 text-sm text-[#57534E]">
                Agregá útiles escolares, libros o juguetes desde el catálogo o desde el asistente de compras IA.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.libro.id}
                  className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] pb-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#141413]">
                      {item.libro.titulo}
                    </p>
                    <p className="mt-0.5 text-xs text-[#57534E]">
                      {item.libro.autor_nombre} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatCurrency(item.libro.precio)}
                      </span>
                    </p>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.libro.id, -1)}
                        aria-label={`Disminuir cantidad de ${item.libro.titulo}`}
                        className="flex h-8 w-8 items-center justify-center rounded border border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm tabular-nums">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.libro.id, 1)}
                        disabled={item.cantidad >= item.libro.stock}
                        aria-label={`Aumentar cantidad de ${item.libro.titulo}`}
                        className="flex h-8 w-8 items-center justify-center rounded border border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5] disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#141413]">
                      {formatCurrency(item.libro.precio * item.cantidad)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.libro.id)}
                      aria-label={`Quitar ${item.libro.titulo} de la bolsa`}
                      className="text-xs text-[#57534E] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}

              <form onSubmit={handleCheckout} className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-[#141413]">
                  Datos para registrar la venta
                </h3>
                {!authUser ? (
                  <div className="rounded-lg border border-[#D4E2D9] bg-[#F2F6F3] p-3 text-xs text-[#1B4332]">
                    Iniciá sesión con tu cuenta de Usuario para confirmar la compra y asociarla a tus pedidos.
                  </div>
                ) : (
                  <>
                    <div>
                      <label htmlFor="checkout-name" className="block text-xs font-medium text-[#57534E]">
                        Nombre completo
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        required
                        readOnly={isLockedUserAccount}
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Ej. Camila Rodríguez"
                        className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] read-only:bg-[#EFECE5]/60 focus:border-[#1B4332] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-email" className="block text-xs font-medium text-[#57534E]">
                        Correo electrónico
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        required
                        readOnly={isLockedUserAccount}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="camila@ejemplo.edu"
                        className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] read-only:bg-[#EFECE5]/60 focus:border-[#1B4332] focus:outline-none"
                      />
                    </div>
                  </>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="checkout-phone" className="block text-xs font-medium text-[#57534E]">
                      Teléfono (opcional)
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="+54 11 ..."
                      className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-payment" className="block text-xs font-medium text-[#57534E]">
                      Método de pago
                    </label>
                    <select
                      id="checkout-payment"
                      value={metodoPago}
                      onChange={(e) => setMetodoPago(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                    >
                      <option value="Tarjeta">Tarjeta</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Efectivo">Efectivo</option>
                    </select>
                  </div>
                </div>

                {errorMsg && (
                  <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                    {errorMsg}
                  </p>
                )}

                <div className="border-t border-[#E7E5E0] pt-4 text-sm">
                  <div className="flex justify-between text-[#57534E]">
                    <span>Artículos ({totals.itemCount})</span>
                    <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-[#78716C]">
                    <span>IVA incluido estimado</span>
                    <span className="font-mono tabular-nums">{formatCurrency(totals.ivaIncluded)}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-base font-semibold text-[#141413]">
                    <span>Total a pagar</span>
                    <span className="font-mono tabular-nums">{formatCurrency(totals.total)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-60"
                >
                  {!authUser
                    ? 'Iniciar sesión para comprar'
                    : submitting
                      ? 'Registrando venta...'
                      : 'Registrar Venta'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
