import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { Categoria, ClientView, Libro } from '../types/bookstore';
import { filterBooks, formatCurrency } from '../utils/bookstoreLogic';
import { BookCover } from './BookCover';

interface CustomerStorefrontViewProps {
  books: Libro[];
  categories: Categoria[];
  deepLinkedSku?: string | null;
  onClearDeepLink?: () => void;
  onAddToCart: (libro: Libro) => void;
  onRequestBook: (libro: Libro) => void;
  onNavigateClient: (view: ClientView) => void;
}

export function CustomerStorefrontView({
  books,
  categories,
  deepLinkedSku = null,
  onClearDeepLink,
  onAddToCart,
  onRequestBook,
  onNavigateClient,
}: CustomerStorefrontViewProps) {
  const [query, setQuery] = useState('');
  const [categorySlug, setCategorySlug] = useState('todos');
  const [selectedBook, setSelectedBook] = useState<Libro | null>(null);

  useEffect(() => {
    if (!deepLinkedSku || books.length === 0) return;
    const match = books.find(
      (b) => b.isbn.trim().toLowerCase() === deepLinkedSku.trim().toLowerCase()
    );
    if (match) {
      setSelectedBook(match);
    }
  }, [deepLinkedSku, books]);

  const filteredBooks = useMemo(
    () => filterBooks(books, { query, categorySlug, inStockOnly: false }),
    [books, query, categorySlug]
  );

  return (
    <div className="space-y-12">
      {/* Customer Storefront Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 border-b border-[#E7E5E0] pb-10 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#57534E]">
              Librería Folio Sur · Librería, Útiles y Juguetería
            </p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.12] tracking-tight text-[#141413] sm:text-5xl">
              Útiles escolares, libros y juguetes en un solo lugar.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#57534E]">
              Comprá útiles escolares, libros, materiales de arte y juguetes didácticos con stock actualizado en tiempo real, encargá artículos sin stock o consultá al asistente de compras.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigateClient('request')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326] whitespace-nowrap shrink-0"
            >
              Pedir artículo por encargo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateClient('ai')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D6D3CD] bg-white px-5 py-2.5 text-sm font-medium text-[#141413] transition-colors hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
            >
              Asistente de compras
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-72 overflow-hidden rounded-xl border border-[#E7E5E0] bg-[#EFECE5] lg:h-full lg:min-h-[340px]">
            <img
              src="/src/assets/images/hero_libreria_escolar_1796331375183.jpg"
              alt="Mostrador de Librería Folio Sur con útiles escolares, cuadernos, libros y juguetes didácticos"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Search & Category Tabs */}
      <section aria-label="Buscar en la tienda" className="space-y-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
            aria-hidden="true"
          />
          <label htmlFor="client-search" className="sr-only">
            Buscar artículo por nombre, marca, autor o categoría
          </label>
          <input
            id="client-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar útil escolar, libro, juguete o marca..."
            className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2.5 pl-10 pr-4 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#1B4332] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#EFECE5] p-1" role="group" aria-label="Filtrar catálogo por categoría">
          <button
            type="button"
            onClick={() => setCategorySlug('todos')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              categorySlug === 'todos'
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-[#57534E] hover:text-[#141413]'
            }`}
          >
            Todos
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategorySlug(cat.slug)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                categorySlug === cat.slug
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              {cat.nombre}
            </button>
          ))}
        </div>
      </section>

      {/* Book Grid (Buy or Request) */}
      <section aria-label="Catálogo disponible para comprar o pedir">
        {filteredBooks.length === 0 ? (
          <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-14 text-center">
            <p className="font-display text-lg font-medium text-[#141413]">
              No encontramos ese artículo en el catálogo actual
            </p>
            <p className="mt-1.5 text-sm text-[#57534E]">
              Podés solicitarlo por encargo para que la librería lo consiga por vos.
            </p>
            <button
              type="button"
              onClick={() => onNavigateClient('request')}
              className="mt-4 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326]"
            >
              Pedir artículo por encargo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBooks.map((libro) => (
              <article
                key={libro.id}
                className="group flex flex-col justify-between rounded-xl border border-[#E7E5E0] bg-white p-4 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <BookCover
                    libro={libro}
                    className="aspect-[3/4] w-full rounded-lg border border-[#E7E5E0]"
                  />

                  <div className="mt-4 flex items-center gap-2 text-xs text-[#57534E]">
                    <span>{libro.categoria_nombre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{libro.anio_publicacion}</span>
                    <span aria-hidden="true">·</span>
                    <span className={libro.stock > 0 ? 'text-[#1B4332]' : 'text-[#991B1B]'}>
                      {libro.stock > 0 ? 'Disponible' : 'Sin stock'}
                    </span>
                  </div>

                  <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-[#141413]">
                    {libro.titulo}
                  </h3>
                  <p className="mt-0.5 text-sm text-[#57534E]">{libro.autor_nombre}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E7E5E0] pt-4">
                  <span className="font-mono text-base font-semibold tabular-nums text-[#141413]">
                    {formatCurrency(libro.precio)}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedBook(libro)}
                      className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                    >
                      Ver ficha
                    </button>
                    {libro.stock > 0 ? (
                      <button
                        type="button"
                        onClick={() => onAddToCart(libro)}
                        className="rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
                      >
                        Comprar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRequestBook(libro)}
                        className="rounded-lg border border-[#1B4332] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#F2F6F3] whitespace-nowrap shrink-0"
                      >
                        Pedir artículo
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Book Detail Modal */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalle de ${selectedBook.titulo}`}
        >
          <div className="relative grid w-full max-w-2xl grid-cols-1 gap-6 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-6 shadow-xl sm:grid-cols-12">
            <button
              type="button"
              onClick={() => {
                setSelectedBook(null);
                onClearDeepLink?.();
              }}
              aria-label="Cerrar detalle del artículo"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFECE5]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="sm:col-span-5">
              <BookCover
                libro={selectedBook}
                className="aspect-[3/4] w-full rounded-lg border border-[#E7E5E0]"
              />
            </div>

            <div className="flex flex-col justify-between sm:col-span-7 sm:pr-6">
              <div>
                <p className="text-xs text-[#57534E]">
                  {selectedBook.categoria_nombre} · {selectedBook.editorial} · {selectedBook.anio_publicacion}
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-[#141413]">
                  {selectedBook.titulo}
                </h2>
                <p className="mt-1 text-sm font-medium text-[#57534E]">
                  {selectedBook.autor_nombre}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#292524]">
                  {selectedBook.sinopsis}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[#E7E5E0] pt-4">
                <div>
                  <span className="font-mono text-xl font-semibold tabular-nums text-[#141413]">
                    {formatCurrency(selectedBook.precio)}
                  </span>
                  <p className="text-xs text-[#57534E]">
                    {selectedBook.stock > 0 ? 'Envío o retiro disponible' : 'Disponible solo por pedido'}
                  </p>
                </div>

                {selectedBook.stock > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCart(selectedBook);
                      setSelectedBook(null);
                    }}
                    className="rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#143326]"
                  >
                    Agregar a la bolsa
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedBook;
                      setSelectedBook(null);
                      onRequestBook(target);
                    }}
                    className="rounded-lg border border-[#1B4332] bg-white px-5 py-2.5 text-sm font-medium text-[#1B4332] hover:bg-[#F2F6F3]"
                  >
                    Pedir por encargo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
