import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Disc3, MapPin, QrCode, Search, X } from 'lucide-react';
import type { Categoria, ClientView, Libro } from '../types/bookstore';
import {
  filterBooks,
  formatCurrency,
  sortCatalogBooks,
  type CatalogSortOption,
} from '../utils/bookstoreLogic';
import { resolveZoneForCategorySlug } from '../utils/bookstoreMapLayout';
import {
  classifyMusicProductStation,
  getMusicStationById,
  isMusicAudioBook,
} from '../utils/musicSectorMapLayout';
import { BookCover } from './BookCover';
import { BookstoreMap3D } from './BookstoreMap3D';
import { MusicSectorMap3D } from './MusicSectorMap3D';
import { QrScannerModal } from './QrScannerModal';
import { TablePagination, useTablePagination } from './TablePagination';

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
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [selectedBook, setSelectedBook] = useState<Libro | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [show3dMap, setShow3dMap] = useState(true);
  const [showMusicMap, setShowMusicMap] = useState(true);
  const [locatedBook, setLocatedBook] = useState<Libro | null>(null);
  const [locatedMusicBook, setLocatedMusicBook] = useState<Libro | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const musicMapSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!deepLinkedSku || books.length === 0) return;
    const match = books.find(
      (b) => b.isbn.trim().toLowerCase() === deepLinkedSku.trim().toLowerCase()
    );
    if (match) {
      setSelectedBook(match);
    }
  }, [deepLinkedSku, books]);

  const activeCatalogBooks = useMemo(
    () => books.filter((b) => b.activo !== 0),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const filtered = filterBooks(books, {
      query,
      categorySlug,
      inStockOnly,
      includeInactive: false,
    });
    return sortCatalogBooks(filtered, sortBy);
  }, [books, query, categorySlug, inStockOnly, sortBy]);

  const catalogPagination = useTablePagination(filteredBooks, 10);

  useEffect(() => {
    catalogPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, categorySlug, inStockOnly, sortBy]);

  const musicBooksCount = useMemo(
    () => activeCatalogBooks.filter((b) => isMusicAudioBook(b)).length,
    [activeCatalogBooks]
  );

  function handleLocateIn3dMap(libro: Libro) {
    setLocatedBook(libro);
    setSelectedBook(null);
    if (isMusicAudioBook(libro)) {
      setLocatedMusicBook(libro);
      setShowMusicMap(true);
      window.setTimeout(() => {
        musicMapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } else {
      setLocatedMusicBook(null);
      setShow3dMap(true);
      window.setTimeout(() => {
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }

  return (
    <div className="space-y-12">
      {/* Customer Storefront Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 border-b border-[#E7E5E0] pb-10 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#57534E]">
              Nota al Pie · Librería, Útiles, Juguetería y Música
            </p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.12] tracking-tight text-[#141413] sm:text-5xl">
              Útiles escolares, libros, juguetes y música en un solo lugar.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#57534E]">
              Comprá útiles escolares, libros, materiales de arte, juguetes, parlantes, vinilos y discos con stock actualizado en tiempo real, o consultá al asistente de compras.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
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
              alt="Mostrador de Nota al Pie con útiles escolares, cuadernos, libros y juguetes didácticos"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Search, Sort, Availability & Category Tabs */}
      <section aria-label="Buscar en la tienda" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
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
              placeholder="Buscar útil, libro, vinilo, parlante o marca..."
              className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2.5 pl-10 pr-4 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#D6D3CD] accent-[#1B4332]"
              />
              <span>Solo disponibles</span>
            </label>

            <div>
              <label htmlFor="catalog-sort" className="sr-only">
                Ordenar catálogo
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
                className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] focus:border-[#1B4332] focus:outline-none"
              >
                <option value="featured">Ordenar: Destacados</option>
                <option value="price_asc">Menor precio</option>
                <option value="price_desc">Mayor precio</option>
                <option value="title_asc">Nombre A–Z</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B4332] bg-white px-3 py-2 text-xs font-medium text-[#1B4332] hover:bg-[#F2F6F3] whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Escanear QR
            </button>

            <button
              type="button"
              onClick={() => setShow3dMap((v) => !v)}
              aria-expanded={show3dMap}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                show3dMap
                  ? 'border-[#1B4332] bg-[#1B4332] text-white hover:bg-[#143326]'
                  : 'border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {show3dMap ? 'Ocultar mapa 3D' : 'Mapa 3D'}
            </button>

            <button
              type="button"
              onClick={() => setShowMusicMap((v) => !v)}
              aria-expanded={showMusicMap}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showMusicMap
                  ? 'border-[#B45309] bg-[#B45309] text-white hover:bg-[#92400E]'
                  : 'border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5]'
              }`}
            >
              <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
              {showMusicMap ? 'Ocultar mapa música' : 'Mapa Música 3D'}
            </button>
          </div>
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

      {/* Interactive 3D Bookstore Floorplan */}
      {show3dMap && (
        <section
          ref={mapSectionRef}
          aria-label="Mapa 3D interactivo de la librería"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                Mapa 3D de la librería
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Recorré los pasillos de libros, útiles, juguetes, arte, mochilas, música y el mostrador de retiro QR.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#57534E]">
              {filteredBooks.length} artículos visibles
            </span>
          </div>

          <BookstoreMap3D
            allActiveBooks={activeCatalogBooks}
            filteredBooks={filteredBooks}
            selectedCategorySlug={categorySlug}
            locatedBook={locatedBook}
            searchQuery={query}
            onFilterByCategorySlug={(slug) => {
              setCategorySlug(slug);
            }}
            onInspectBook={(book) => setSelectedBook(book)}
            onClearLocatedBook={() => setLocatedBook(null)}
          />
        </section>
      )}

      {/* Interactive 3D Music & Audio Sector Floorplan */}
      {showMusicMap && (
        <section
          ref={musicMapSectionRef}
          aria-label="Mapa 3D interactivo del sector de música y audio"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                Mapa 3D — Sector de Música y Audio
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Explorá la sala acústica de vinilos, discos CD, parlantes Hi-Fi, bandejas giradiscos y auriculares.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#57534E]">
              {musicBooksCount} productos de música y audio
            </span>
          </div>

          <MusicSectorMap3D
            allActiveBooks={activeCatalogBooks}
            filteredBooks={filteredBooks}
            selectedCategorySlug={categorySlug}
            locatedBook={locatedMusicBook}
            searchQuery={query}
            onFilterMusicCatalog={() => setCategorySlug('musica-audio')}
            onResetCategoryFilter={() => setCategorySlug('todos')}
            onInspectBook={(book) => setSelectedBook(book)}
            onLocateBook={(book) => handleLocateIn3dMap(book)}
            onClearLocatedBook={() => setLocatedMusicBook(null)}
          />
        </section>
      )}

      {/* Book Grid (Buy or Request) */}
      <section aria-label="Catálogo disponible para comprar o pedir" className="space-y-6">
        {filteredBooks.length === 0 ? (
          <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-14 text-center">
            <p className="font-display text-lg font-medium text-[#141413]">
              No encontramos ese artículo en el catálogo actual
            </p>
            <p className="mt-1.5 text-sm text-[#57534E]">
              Podés quitar el filtro de disponibilidad o solicitarlo por encargo para que la librería lo consiga por vos.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {inStockOnly && (
                <button
                  type="button"
                  onClick={() => setInStockOnly(false)}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  Ver también sin stock
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateClient('request')}
                className="rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143326]"
              >
                Pedir artículo por encargo
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {catalogPagination.items.map((libro) => (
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

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] pt-4">
                    <span className="font-mono text-base font-semibold tabular-nums text-[#141413]">
                      {formatCurrency(libro.precio)}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLocateIn3dMap(libro)}
                        aria-label={`Ubicar ${libro.titulo} en mapa 3D`}
                        title="Ubicar en mapa 3D"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#EFECE5] hover:text-[#141413] whitespace-nowrap shrink-0"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>Ubicar</span>
                      </button>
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

            <div className="overflow-hidden rounded-xl border border-[#E7E5E0]">
              <TablePagination
                totalItems={catalogPagination.totalItems}
                startItem={catalogPagination.startItem}
                endItem={catalogPagination.endItem}
                currentPage={catalogPagination.currentPage}
                totalPages={catalogPagination.totalPages}
                pageSize={catalogPagination.pageSize}
                onPageChange={catalogPagination.setPage}
                onPageSizeChange={catalogPagination.setPageSize}
                itemLabel="artículos"
              />
            </div>
          </>
        )}
      </section>

      <QrScannerModal
        open={scannerOpen}
        title="Escanear código QR del catálogo"
        subtitle="Apuntá a la etiqueta QR de un artículo o ingresá su código SKU / ISBN para ver su ficha al instante."
        placeholder="Ej. 7791234001014 o URL con ?articulo="
        onClose={() => setScannerOpen(false)}
        onDetected={(target) => {
          if (target.kind !== 'article') {
            return 'Ese código corresponde a una orden de retiro; ingresá el código QR o SKU de un artículo.';
          }
          const match = books.find(
            (b) => b.isbn.trim().toLowerCase() === target.code.trim().toLowerCase()
          );
          if (!match) {
            return `No encontramos ningún artículo con el código "${target.code}".`;
          }
          setScannerOpen(false);
          setSelectedBook(match);
        }}
      />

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
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
                  <span>
                    Ubicación en local:{' '}
                    <strong className="font-medium text-[#141413]">
                      {isMusicAudioBook(selectedBook)
                        ? `${getMusicStationById(classifyMusicProductStation(selectedBook)).zoneCode} · ${getMusicStationById(classifyMusicProductStation(selectedBook)).label}`
                        : `${resolveZoneForCategorySlug(selectedBook.categoria_slug).aisleCode} · ${resolveZoneForCategorySlug(selectedBook.categoria_slug).label}`}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLocateIn3dMap(selectedBook)}
                    className="inline-flex items-center gap-1 font-medium text-[#1B4332] hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Ver en mapa 3D
                  </button>
                </div>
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
