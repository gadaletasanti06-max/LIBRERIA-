import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  QrCode,
  Search,
} from 'lucide-react';
import type { PedidoCliente, Venta } from '../types/bookstore';
import {
  buildSalesCsv,
  buildSalesJson,
  computeSalesMetrics,
  filterSales,
  formatCurrency,
  sortSalesList,
  type SalesSortField,
  type SortDirection,
} from '../utils/bookstoreLogic';
import { exportSalesPdf, triggerTextDownload } from '../utils/pdfExport';
import { QrScannerModal } from './QrScannerModal';
import { TablePagination, useTablePagination } from './TablePagination';

interface SalesHistoryViewProps {
  authToken: string;
  sales: Venta[];
  orders: PedidoCliente[];
  initialQuery?: string;
  onRefresh: () => void;
}

const SALE_STATES = ['Todos', 'Confirmada', 'Preparando', 'Entregada', 'Cancelada'] as const;
const ORDER_STATES = ['Pendiente', 'En camino', 'Disponible', 'Cancelado'] as const;

export function SalesHistoryView({
  authToken,
  sales,
  orders,
  initialQuery = '',
  onRefresh,
}: SalesHistoryViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [sortField, setSortField] = useState<SalesSortField>('default');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [busySaleId, setBusySaleId] = useState<number | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [pickupScannerOpen, setPickupScannerOpen] = useState(false);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  const metrics = useMemo(() => computeSalesMetrics(sales), [sales]);
  const filteredSales = useMemo(() => {
    const filtered = filterSales(sales, { query, status: statusFilter });
    return sortSalesList(filtered, sortField, sortDirection);
  }, [sales, query, statusFilter, sortField, sortDirection]);

  const salesPagination = useTablePagination(filteredSales, 10);
  const ordersPagination = useTablePagination(orders, 10);

  useEffect(() => {
    salesPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, statusFilter, sortField, sortDirection]);

  function handleSortColumn(field: Exclude<SalesSortField, 'default'>) {
    if (sortField !== field) {
      setSortField(field);
      setSortDirection(field === 'cliente' || field === 'estado' ? 'asc' : 'desc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortField('default');
    }
  }

  function renderSortIcon(field: Exclude<SalesSortField, 'default'>) {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
    );
  }

  function handleExportSalesCsv() {
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `nota-al-pie-ventas-${dateSlug}.csv`,
      buildSalesCsv(filteredSales),
      'text/csv;charset=utf-8;'
    );
  }

  function handleExportSalesJson() {
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `nota-al-pie-ventas-${dateSlug}.json`,
      buildSalesJson(filteredSales),
      'application/json;charset=utf-8;'
    );
  }

  async function handleSaleStatusChange(saleId: number, estado: string) {
    setBusySaleId(saleId);
    try {
      const res = await fetch(`/api/sales/${saleId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ estado }),
      });
      if (res.ok) onRefresh();
    } finally {
      setBusySaleId(null);
    }
  }

  async function handleOrderStatusChange(orderId: number, estado: string) {
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ estado }),
      });
      if (res.ok) onRefresh();
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E5E0] pb-6">
        <h1 className="font-display text-3xl font-semibold text-[#141413]">
          Historial de Ventas y Pedidos
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPickupScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-2 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            Escanear QR retiro
          </button>
          <button
            type="button"
            onClick={handleExportSalesCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportSalesPdf(filteredSales)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            PDF
          </button>
          <button
            type="button"
            onClick={handleExportSalesJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
        </div>
      </header>

      {/* Sales KPI Strip */}
      <section aria-label="Métricas de ventas" className="grid grid-cols-2 gap-6 border-b border-[#E7E5E0] pb-8 lg:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-[#57534E]">Facturación total</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {formatCurrency(metrics.totalRevenue)}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Ventas no canceladas</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Ventas registradas</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {metrics.totalOrders}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">
            {metrics.aiAttributedCount} asistidas por IA
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Ticket promedio</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {formatCurrency(metrics.averageTicket)}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Por operación cerrada</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Artículos vendidos</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#1B4332]">
            {metrics.unitsSold}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Descontados del stock</p>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
            aria-hidden="true"
          />
          <label htmlFor="sales-search" className="sr-only">
            Buscar venta por número, cliente o artículo
          </label>
          <input
            id="sales-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por #orden, cliente, correo o artículo..."
            className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2 pl-9 pr-3 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFECE5] p-1" role="group" aria-label="Filtrar ventas por estado">
          {SALE_STATES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </section>

      {/* Sales Table */}
      <section className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
          <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] text-xs text-[#57534E]">
                <th className="px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('id')}
                    className="inline-flex items-center gap-1 hover:text-[#141413]"
                  >
                    <span>Orden</span>
                    {renderSortIcon('id')}
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('cliente')}
                    className="inline-flex items-center gap-1 hover:text-[#141413]"
                  >
                    <span>Cliente</span>
                    {renderSortIcon('cliente')}
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">Detalle de artículos</th>
                <th className="px-4 py-3 font-medium">Canal / Pago</th>
                <th className="px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('estado')}
                    className="inline-flex items-center gap-1 hover:text-[#141413]"
                  >
                    <span>Estado</span>
                    {renderSortIcon('estado')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('total')}
                    className="inline-flex items-center justify-end gap-1 hover:text-[#141413]"
                  >
                    <span>Total</span>
                    {renderSortIcon('total')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {salesPagination.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#57534E]">
                    No hay ventas registradas para ese filtro.
                  </td>
                </tr>
              ) : (
                salesPagination.items.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#57534E]">
                      #{sale.id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#141413]">{sale.cliente_nombre}</p>
                      <p className="text-xs text-[#57534E]">{sale.cliente_email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#292524]">
                      {sale.items.map((item) => (
                        <div key={item.id}>
                          {item.cantidad}x {item.libro_titulo}{' '}
                          <span className="font-mono tabular-nums text-[#57534E]">
                            ({formatCurrency(item.precio_unitario)})
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="text-[#141413]">{sale.metodo_pago}</p>
                      <p className={sale.consulta_ia_id ? 'text-[#1B4332]' : 'text-[#78716C]'}>
                        {sale.consulta_ia_id ? `IA #${sale.consulta_ia_id}` : 'Compra directa'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        id={`sale-status-${sale.id}`}
                        aria-label={`Estado de orden #${sale.id}`}
                        value={sale.estado}
                        disabled={busySaleId === sale.id}
                        onChange={(e) => handleSaleStatusChange(sale.id, e.target.value)}
                        className="rounded border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] focus:border-[#1B4332] focus:outline-none disabled:opacity-50"
                      >
                        {SALE_STATES.filter((s) => s !== 'Todos').map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#141413]">
                      {formatCurrency(sale.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <TablePagination
            totalItems={salesPagination.totalItems}
            startItem={salesPagination.startItem}
            endItem={salesPagination.endItem}
            currentPage={salesPagination.currentPage}
            totalPages={salesPagination.totalPages}
            pageSize={salesPagination.pageSize}
            onPageChange={salesPagination.setPage}
            onPageSizeChange={salesPagination.setPageSize}
            itemLabel="ventas"
          />
        </div>
      </section>

      <QrScannerModal
        open={pickupScannerOpen}
        title="Validar retiro por QR"
        subtitle="Escaneá el comprobante QR del cliente o ingresá el número de orden (#ID) para confirmar la entrega."
        placeholder="Ej. #14 o URL con ?orden=14"
        onClose={() => setPickupScannerOpen(false)}
        renderResult={(target, _rawText, clearResult) => {
          if (target.kind !== 'order') {
            return (
              <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
                <p>El código leído corresponde a un artículo ({target.code}), no a un comprobante de compra.</p>
                <button
                  type="button"
                  onClick={clearResult}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413]"
                >
                  Escanear otro código
                </button>
              </div>
            );
          }

          const sale = sales.find((s) => s.id === target.orderId);
          if (!sale) {
            return (
              <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
                <p>No encontramos la compra #{target.orderId} en el historial actual.</p>
                <button
                  type="button"
                  onClick={clearResult}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413]"
                >
                  Intentar con otro código
                </button>
              </div>
            );
          }

          return (
            <div className="space-y-4 rounded-xl border border-[#E7E5E0] bg-white p-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#E7E5E0] pb-3">
                <div>
                  <p className="font-mono text-xs text-[#57534E]">Compra #{sale.id}</p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-[#141413]">
                    {sale.cliente_nombre}
                  </p>
                  <p className="text-xs text-[#57534E]">{sale.cliente_email}</p>
                </div>
                <span className="rounded-md bg-[#F2F6F3] px-2.5 py-1 text-xs font-medium text-[#1B4332]">
                  {sale.estado}
                </span>
              </div>

              <div className="space-y-1 text-xs text-[#292524]">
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

              <div className="flex items-center justify-between border-t border-[#E7E5E0] pt-3 text-sm font-semibold">
                <span>Total ({sale.metodo_pago})</span>
                <span className="font-mono tabular-nums">{formatCurrency(sale.total)}</span>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={clearResult}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  Escanear otro
                </button>
                {sale.estado !== 'Entregada' && sale.estado !== 'Cancelada' && (
                  <button
                    type="button"
                    disabled={busySaleId === sale.id}
                    onClick={() => handleSaleStatusChange(sale.id, 'Entregada')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busySaleId === sale.id ? 'Actualizando...' : 'Marcar Entregada'}
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      {/* Customer Requests (Pedidos por Encargo) */}
      <section className="space-y-3 border-t border-[#E7E5E0] pt-8">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#141413]">
            Pedidos por encargo
          </h2>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
          <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] text-xs text-[#57534E]">
                <th className="px-4 py-3 font-medium">Pedido</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Artículo solicitado</th>
                <th className="px-4 py-3 text-right font-medium">Cant.</th>
                <th className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {ordersPagination.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#57534E]">
                    No hay pedidos por encargo registrados.
                  </td>
                </tr>
              ) : (
                ordersPagination.items.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#57534E]">
                      #{order.id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#141413]">{order.cliente_nombre}</p>
                      <p className="text-xs text-[#57534E]">{order.cliente_email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#141413]">{order.titulo_solicitado}</p>
                      <p className="text-xs text-[#57534E]">
                        {order.autor_solicitado || 'Marca / autor sin especificar'}
                        {order.notas ? ` · ${order.notas}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#141413]">
                      {order.cantidad}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        id={`order-status-${order.id}`}
                        aria-label={`Estado de pedido #${order.id}`}
                        value={order.estado}
                        disabled={busyOrderId === order.id}
                        onChange={(e) => handleOrderStatusChange(order.id, e.target.value)}
                        className="rounded border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] focus:border-[#1B4332] focus:outline-none disabled:opacity-50"
                      >
                        {ORDER_STATES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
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
      </section>
    </div>
  );
}
