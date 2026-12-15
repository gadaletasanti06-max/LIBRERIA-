import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { FileText, Mail, QrCode, Search } from 'lucide-react';
import type { AuthUser, PedidoCliente, Venta } from '../types/bookstore';
import { buildOrderPickupQrUrl, formatCurrency } from '../utils/bookstoreLogic';
import { exportPurchaseReceiptPdf } from '../utils/pdfExport';
import { QrCodeCanvas } from './QrCodeCanvas';
import { TablePagination, useTablePagination } from './TablePagination';

interface CustomerOrdersViewProps {
  authToken: string | null;
  authUser: AuthUser | null;
  initialEmail: string;
  onSendPurchaseEmail?: (sale: Venta) => void;
}

export function CustomerOrdersView({
  authToken,
  authUser,
  initialEmail,
  onSendPurchaseEmail,
}: CustomerOrdersViewProps) {
  const isUserRole = authUser?.rol === 'user';
  const effectiveInitialEmail = authUser?.rol === 'user' ? authUser.email : initialEmail;
  const [emailInput, setEmailInput] = useState(effectiveInitialEmail);
  const [sales, setSales] = useState<Venta[]>([]);
  const [orders, setOrders] = useState<PedidoCliente[]>([]);
  const [activityQuery, setActivityQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchedEmail, setSearchedEmail] = useState(effectiveInitialEmail);
  const [openQrSaleId, setOpenQrSaleId] = useState<number | null>(null);

  const fetchCustomerActivity = useCallback(
    async (targetEmail: string) => {
      if (!authToken) {
        setSales([]);
        setOrders([]);
        return;
      }
      const clean = isUserRole ? authUser!.email : targetEmail.trim().toLowerCase();
      if (!clean) {
        setSales([]);
        setOrders([]);
        return;
      }
      setLoading(true);
      try {
        const headers = { Authorization: `Bearer ${authToken}` };
        const [sRes, oRes] = await Promise.all([
          fetch(`/api/sales?email=${encodeURIComponent(clean)}`, { headers }),
          fetch(`/api/orders?email=${encodeURIComponent(clean)}`, { headers }),
        ]);
        if (sRes.ok) {
          const sJson = await sRes.json();
          setSales(sJson.sales ?? []);
        }
        if (oRes.ok) {
          const oJson = await oRes.json();
          setOrders(oJson.orders ?? []);
        }
        setSearchedEmail(clean);
      } finally {
        setLoading(false);
      }
    },
    [authToken, authUser, isUserRole]
  );

  useEffect(() => {
    if (isUserRole && authUser?.email) {
      setEmailInput(authUser.email);
      fetchCustomerActivity(authUser.email);
    } else if (initialEmail) {
      setEmailInput(initialEmail);
      fetchCustomerActivity(initialEmail);
    }
  }, [authUser, initialEmail, isUserRole, fetchCustomerActivity]);

  const filteredSales = useMemo(() => {
    const q = activityQuery.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((sale) =>
      [
        `#${sale.id}`,
        sale.estado,
        sale.metodo_pago,
        ...sale.items.map((i) => i.libro_titulo),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [sales, activityQuery]);

  const filteredOrders = useMemo(() => {
    const q = activityQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) =>
      [
        `#${order.id}`,
        order.titulo_solicitado,
        order.autor_solicitado,
        order.estado,
        order.notas,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [orders, activityQuery]);

  const salesPagination = useTablePagination(filteredSales, 10);
  const ordersPagination = useTablePagination(filteredOrders, 10);

  useEffect(() => {
    salesPagination.setPage(1);
    ordersPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityQuery, searchedEmail]);

  function handleLookup(e: FormEvent) {
    e.preventDefault();
    fetchCustomerActivity(emailInput);
  }

  return (
    <div className="space-y-10">
      <header className="border-b border-[#E7E5E0] pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold text-[#141413]">
              Mis Compras y Pedidos
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#57534E]">
              {isUserRole
                ? `Historial de tu cuenta (${authUser?.email}).`
                : 'Ingresá un correo electrónico para consultar el estado de compras y pedidos por encargo.'}
            </p>
          </div>

          {searchedEmail && (sales.length > 0 || orders.length > 0) && (
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <label htmlFor="my-orders-filter" className="sr-only">
                Filtrar compras y pedidos por artículo, #orden o estado
              </label>
              <input
                id="my-orders-filter"
                type="search"
                value={activityQuery}
                onChange={(e) => setActivityQuery(e.target.value)}
                placeholder="Filtrar por #orden, artículo o estado..."
                className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2 pl-9 pr-3 text-xs text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          )}
        </div>

        {!isUserRole && (
          <form onSubmit={handleLookup} className="mt-5 flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <label htmlFor="my-orders-email" className="sr-only">
                Correo electrónico del cliente
              </label>
              <input
                id="my-orders-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="tu.correo@ejemplo.edu"
                className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2 pl-9 pr-3 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326] disabled:opacity-60"
            >
              {loading ? 'Consultando...' : 'Consultar estado'}
            </button>
          </form>
        )}
      </header>

      {!searchedEmail ? (
        <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-12 text-center">
          <p className="text-sm text-[#57534E]">
            Ingresá el correo que usaste al comprar o pedir un artículo para ver tu historial personal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-[#141413]">
              Compras realizadas
            </h2>
            {filteredSales.length === 0 ? (
              <div className="rounded-xl border border-[#E7E5E0] bg-white p-6 text-sm text-[#57534E]">
                {sales.length === 0 ? (
                  <>
                    No hay compras registradas para <span className="font-mono text-xs">{searchedEmail}</span>.
                  </>
                ) : (
                  'Ninguna compra coincide con ese filtro.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {salesPagination.items.map((sale) => (
                  <div key={sale.id} className="rounded-xl border border-[#E7E5E0] bg-white p-4">
                    <div className="flex items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-2">
                      <span className="font-mono text-xs font-medium text-[#141413]">
                        Compra #{sale.id}
                      </span>
                      <span className="text-xs font-medium text-[#1B4332]">{sale.estado}</span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-[#292524]">
                      {sale.items.map((item) => (
                        <div key={item.id} className="flex justify-between">
                          <span>
                            {item.cantidad}x {item.libro_titulo}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatCurrency(item.precio_unitario * item.cantidad)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex justify-between border-t border-[#E7E5E0] pt-2 text-sm font-semibold">
                      <span>Total ({sale.metodo_pago})</span>
                      <span className="font-mono tabular-nums">{formatCurrency(sale.total)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#E7E5E0] pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenQrSaleId((prev) => (prev === sale.id ? null : sale.id))
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        {openQrSaleId === sale.id ? 'Ocultar QR' : 'QR retiro'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportPurchaseReceiptPdf(
                            sale,
                            typeof window !== 'undefined'
                              ? window.location.origin
                              : 'https://foliosur.app'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        PDF
                      </button>
                      {onSendPurchaseEmail && (
                        <button
                          type="button"
                          onClick={() => onSendPurchaseEmail(sale)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#F2F6F3]"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          Notificar por Gmail
                        </button>
                      )}
                    </div>
                    {openQrSaleId === sale.id && (
                      <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] p-3">
                        <QrCodeCanvas
                          value={buildOrderPickupQrUrl(
                            typeof window !== 'undefined'
                              ? window.location.origin
                              : 'https://foliosur.app',
                            sale.id
                          )}
                          size={88}
                          alt={`QR de retiro para compra #${sale.id}`}
                          className="shrink-0"
                        />
                        <div className="text-xs text-[#57534E]">
                          <p className="font-semibold text-[#141413]">QR de retiro #{sale.id}</p>
                          <p className="mt-0.5">
                            Mostrá este código en el mostrador para retirar tu compra.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <div className="overflow-hidden rounded-xl border border-[#E7E5E0]">
                  <TablePagination
                    totalItems={salesPagination.totalItems}
                    startItem={salesPagination.startItem}
                    endItem={salesPagination.endItem}
                    currentPage={salesPagination.currentPage}
                    totalPages={salesPagination.totalPages}
                    pageSize={salesPagination.pageSize}
                    onPageChange={salesPagination.setPage}
                    onPageSizeChange={salesPagination.setPageSize}
                    itemLabel="compras"
                  />
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-[#141413]">
              Pedidos por encargo
            </h2>
            {filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-[#E7E5E0] bg-white p-6 text-sm text-[#57534E]">
                {orders.length === 0 ? (
                  <>
                    No hay pedidos por encargo para <span className="font-mono text-xs">{searchedEmail}</span>.
                  </>
                ) : (
                  'Ningún pedido coincide con ese filtro.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {ordersPagination.items.map((order) => (
                  <div key={order.id} className="rounded-xl border border-[#E7E5E0] bg-white p-4">
                    <div className="flex items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-2">
                      <span className="font-mono text-xs font-medium text-[#141413]">
                        Pedido #{order.id}
                      </span>
                      <span className="text-xs font-medium text-[#1B4332]">{order.estado}</span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-[#141413]">
                      {order.cantidad}x {order.titulo_solicitado}
                    </p>
                    {order.autor_solicitado && (
                      <p className="text-xs text-[#57534E]">{order.autor_solicitado}</p>
                    )}
                    {order.notas && (
                      <p className="mt-1.5 text-xs text-[#78716C]">{order.notas}</p>
                    )}
                  </div>
                ))}

                <div className="overflow-hidden rounded-xl border border-[#E7E5E0]">
                  <TablePagination
                    totalItems={ordersPagination.totalItems}
                    startItem={ordersPagination.startItem}
                    endItem={ordersPagination.endItem}
                    currentPage={ordersPagination.currentPage}
                    totalPages={ordersPagination.totalPages}
                    pageSize={ordersPagination.pageSize}
                    onPageChange={ordersPagination.setPage}
                    onPageSizeChange={ordersPagination.setPageSize}
                    itemLabel="pedidos"
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

