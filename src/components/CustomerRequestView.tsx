import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AuthUser, ClientView, Libro, PedidoCliente } from '../types/bookstore';

interface CustomerRequestViewProps {
  authToken: string | null;
  authUser: AuthUser | null;
  books: Libro[];
  prefilledBook: Libro | null;
  defaultEmail: string;
  onRequireAuth: () => void;
  onOrderCreated: (email: string) => void;
  onNavigateClient: (view: ClientView) => void;
}

export function CustomerRequestView({
  authToken,
  authUser,
  books,
  prefilledBook,
  defaultEmail,
  onRequireAuth,
  onOrderCreated,
  onNavigateClient,
}: CustomerRequestViewProps) {
  const [selectedBookId, setSelectedBookId] = useState<string>(
    prefilledBook ? String(prefilledBook.id) : ''
  );
  const [titulo, setTitulo] = useState(prefilledBook?.titulo ?? '');
  const [autor, setAutor] = useState(prefilledBook?.autor_nombre ?? '');
  const [cantidad, setCantidad] = useState('1');
  const [nombre, setNombre] = useState(authUser?.nombre_completo ?? '');
  const [email, setEmail] = useState(authUser?.email || defaultEmail);
  const [telefono, setTelefono] = useState(authUser?.telefono ?? '');
  const [notas, setNotas] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<PedidoCliente | null>(null);

  useEffect(() => {
    if (prefilledBook) {
      setSelectedBookId(String(prefilledBook.id));
      setTitulo(prefilledBook.titulo);
      setAutor(prefilledBook.autor_nombre);
    }
  }, [prefilledBook]);

  useEffect(() => {
    if (authUser) {
      setNombre(authUser.nombre_completo);
      setEmail(authUser.email);
      setTelefono(authUser.telefono ?? '');
    }
  }, [authUser]);

  function handleSelectCatalogBook(value: string) {
    setSelectedBookId(value);
    if (!value) {
      setTitulo('');
      setAutor('');
      return;
    }
    const found = books.find((b) => String(b.id) === value);
    if (found) {
      setTitulo(found.titulo);
      setAutor(found.autor_nombre);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!authToken || !authUser) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          nombre_completo: nombre,
          email,
          telefono,
          libro_id: selectedBookId ? Number(selectedBookId) : null,
          titulo_solicitado: titulo,
          autor_solicitado: autor,
          cantidad: Number(cantidad),
          notas,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo registrar tu pedido.');
        return;
      }

      setCreatedOrder(data.order);
      onOrderCreated(email.trim().toLowerCase());
      setNotas('');
    } catch {
      setErrorMsg('Error de conexión al enviar el pedido.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="border-b border-[#E7E5E0] pb-6">
        <h1 className="font-display text-3xl font-semibold text-[#141413]">
          Pedir un artículo por encargo
        </h1>
        <p className="mt-2 text-sm text-[#57534E]">
          Si un útil escolar, libro o juguete figura sin stock o buscás algo que todavía no tenemos disponible, dejá tu pedido y te avisamos apenas ingrese.
        </p>
      </header>

      {createdOrder ? (
        <div className="space-y-4 rounded-xl border border-[#D4E2D9] bg-white p-6">
          <div className="flex items-center gap-2.5 text-[#1B4332]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold">
              Pedido #{createdOrder.id} registrado
            </h2>
          </div>
          <p className="text-sm text-[#292524]">
            Recibimos tu solicitud por <span className="font-semibold">{createdOrder.cantidad}x {createdOrder.titulo_solicitado}</span>.
            Estado actual: <span className="font-medium text-[#1B4332]">{createdOrder.estado}</span>.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigateClient('my-orders')}
              className="rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326]"
            >
              Ver mis pedidos
            </button>
            <button
              type="button"
              onClick={() => setCreatedOrder(null)}
              className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFECE5]"
            >
              Hacer otro pedido
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-[#E7E5E0] bg-white p-6">
          <div>
            <label htmlFor="req-catalog-select" className="block text-xs font-medium text-[#57534E]">
              Seleccionar artículo existente (opcional)
            </label>
            <select
              id="req-catalog-select"
              value={selectedBookId}
              onChange={(e) => handleSelectCatalogBook(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="">Otro artículo (escribir manualmente abajo)</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.titulo} — {b.autor_nombre} {b.stock === 0 ? '(Sin stock)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="req-title" className="block text-xs font-medium text-[#57534E]">
                Artículo o título solicitado
              </label>
              <input
                id="req-title"
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Mochila reforzada, Cuaderno A4 o Libro..."
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="req-qty" className="block text-xs font-medium text-[#57534E]">
                Cantidad
              </label>
              <input
                id="req-qty"
                type="number"
                min={1}
                max={50}
                required
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-author" className="block text-xs font-medium text-[#57534E]">
              Marca / Editorial / Autor (opcional)
            </label>
            <input
              id="req-author"
              type="text"
              value={autor}
              onChange={(e) => setAutor(e.target.value)}
              placeholder="Ej. Faber-Castell, Rivadavia o Editorial..."
              className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="req-name" className="block text-xs font-medium text-[#57534E]">
                Tu nombre completo
              </label>
              <input
                id="req-name"
                type="text"
                required
                readOnly={authUser?.rol === 'user'}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Lucas Herrera"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] read-only:bg-[#EFECE5]/60 focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="req-email" className="block text-xs font-medium text-[#57534E]">
                Tu correo electrónico
              </label>
              <input
                id="req-email"
                type="email"
                required
                readOnly={authUser?.rol === 'user'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="lucas@ejemplo.edu"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] read-only:bg-[#EFECE5]/60 focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="req-phone" className="block text-xs font-medium text-[#57534E]">
                Teléfono (opcional)
              </label>
              <input
                id="req-phone"
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="+54 11 ..."
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-notes" className="block text-xs font-medium text-[#57534E]">
              Notas sobre color, edición o retiro (opcional)
            </label>
            <textarea
              id="req-notes"
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Prefiero hojas rayadas o retirar por sucursal."
              className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#143326] disabled:opacity-60"
          >
            {submitting ? 'Registrando pedido...' : 'Enviar pedido a la librería'}
          </button>
        </form>
      )}
    </div>
  );
}
