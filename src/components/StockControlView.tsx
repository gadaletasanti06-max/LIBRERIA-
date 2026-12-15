import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Minus,
  Pencil,
  Plus,
  QrCode,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Autor, Categoria, Libro, MovimientoStock } from '../types/bookstore';
import {
  buildInventoryCsv,
  buildInventoryJson,
  buildStockMovementsCsv,
  classifyStockStatus,
  computeInventoryMetrics,
  filterBooks,
  formatCurrency,
  isSafeImageUrl,
  LOW_STOCK_THRESHOLD,
  sortInventoryBooks,
  validateBookEditInput,
  validateNewBookInput,
  type InventorySortField,
  type SortDirection,
  type StockStatus,
} from '../utils/bookstoreLogic';
import {
  exportInventoryPdf,
  exportQrLabelSheetPdf,
  triggerTextDownload,
} from '../utils/pdfExport';
import { QrLabelModal } from './QrLabelModal';
import { QrScannerModal } from './QrScannerModal';
import { TablePagination, useTablePagination } from './TablePagination';

interface StockControlViewProps {
  authToken: string;
  books: Libro[];
  authors: Autor[];
  categories: Categoria[];
  movements: MovimientoStock[];
  initialQuery?: string;
  onSimulateQrScan?: (libro: Libro) => void;
  onRefresh: () => void;
}

const PRESET_CATALOG_IMAGES: Array<{ label: string; url: string }> = [
  { label: 'Cuaderno A4', url: '/src/assets/images/util_cuaderno_tapa_dura_1796331375974.jpg' },
  { label: 'Geometría', url: '/src/assets/images/util_set_geometria_tecnico_1796331376820.jpg' },
  { label: 'Marcadores', url: '/src/assets/images/util_marcadores_pastel_1796331376949.jpg' },
  { label: 'Lápices Arte', url: '/src/assets/images/util_lapices_acuarelables_1796331375822.jpg' },
  { label: 'Mochila', url: '/src/assets/images/util_mochila_escolar_1796331376816.jpg' },
  { label: 'Bloques', url: '/src/assets/images/toy_bloques_madera_1796928641682.jpg' },
  { label: 'Puzzle', url: '/src/assets/images/toy_rompecabezas_ilustrado_1796928640730.jpg' },
  { label: 'Libro', url: '/src/assets/images/cover_arquitectura_memoria_1796330729022.jpg' },
];

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
    };
    img.src = objectUrl;
  });
}

export function StockControlView({
  authToken,
  books,
  authors,
  categories,
  movements,
  initialQuery = '',
  onSimulateQrScan,
  onRefresh,
}: StockControlViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [categorySlug, setCategorySlug] = useState('todos');
  const [stockFilter, setStockFilter] = useState<'todos' | StockStatus>('todos');
  const [showArchived, setShowArchived] = useState(false);
  const [sortField, setSortField] = useState<InventorySortField>('default');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [busyBookId, setBusyBookId] = useState<number | null>(null);
  const [qrModalBook, setQrModalBook] = useState<Libro | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [exportingQrSheet, setExportingQrSheet] = useState(false);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  // Stock adjustment modal state
  const [adjustBook, setAdjustBook] = useState<Libro | null>(null);
  const [adjustTarget, setAdjustTarget] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSaving, setAdjustSaving] = useState(false);

  // Create / Edit article form state
  const formRef = useRef<HTMLFormElement | null>(null);
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingBook, setEditingBook] = useState<Libro | null>(null);
  const [titulo, setTitulo] = useState('');
  const [isbn, setIsbn] = useState('');
  const [editorial, setEditorial] = useState('');
  const [anio, setAnio] = useState('2026');
  const [precio, setPrecio] = useState('32000');
  const [stock, setStock] = useState('10');
  const [stockMinimo, setStockMinimo] = useState(String(LOW_STOCK_THRESHOLD));
  const [autorId, setAutorId] = useState<string>(authors[0]?.id ? String(authors[0].id) : '1');
  const [categoriaId, setCategoriaId] = useState<string>(
    categories[0]?.id ? String(categories[0].id) : '1'
  );
  const [portadaUrl, setPortadaUrl] = useState('');
  const [sinopsis, setSinopsis] = useState('');
  const [etiquetasIa, setEtiquetasIa] = useState('');
  const [audienciaObjetivo, setAudienciaObjetivo] = useState('');
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline quick-create Brand & Category
  const [showNewBrand, setShowNewBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [creatingBrand, setCreatingBrand] = useState(false);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  useEffect(() => {
    if (!authors.some((a) => String(a.id) === autorId) && authors[0]) {
      setAutorId(String(authors[0].id));
    }
  }, [authors, autorId]);

  useEffect(() => {
    if (!categories.some((c) => String(c.id) === categoriaId) && categories[0]) {
      setCategoriaId(String(categories[0].id));
    }
  }, [categories, categoriaId]);

  const metrics = useMemo(() => computeInventoryMetrics(books), [books]);
  const filteredBooks = useMemo(() => {
    const filtered = filterBooks(books, {
      query,
      categorySlug,
      inStockOnly: false,
      stockStatus: stockFilter,
      includeInactive: showArchived,
    });
    return sortInventoryBooks(filtered, sortField, sortDirection);
  }, [books, query, categorySlug, stockFilter, showArchived, sortField, sortDirection]);

  const inventoryPagination = useTablePagination(filteredBooks, 10);
  const movementsPagination = useTablePagination(movements, 10);

  useEffect(() => {
    inventoryPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, categorySlug, stockFilter, showArchived, sortField, sortDirection]);

  function resetArticleForm() {
    setEditingBook(null);
    setTitulo('');
    setIsbn('');
    setEditorial('');
    setAnio('2026');
    setPrecio('32000');
    setStock('10');
    setStockMinimo(String(LOW_STOCK_THRESHOLD));
    setAutorId(authors[0]?.id ? String(authors[0].id) : '1');
    setCategoriaId(categories[0]?.id ? String(categories[0].id) : '1');
    setPortadaUrl('');
    setSinopsis('');
    setEtiquetasIa('');
    setAudienciaObjetivo('');
    setFormError(null);
    setShowNewBrand(false);
    setNewBrandName('');
    setShowNewCategory(false);
    setNewCategoryName('');
  }

  function openCreateForm() {
    resetArticleForm();
    setShowForm(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('book-title')?.focus();
    }, 40);
  }

  function openEditForm(book: Libro) {
    setEditingBook(book);
    setTitulo(book.titulo);
    setIsbn(book.isbn);
    setEditorial(book.editorial);
    setAnio(String(book.anio_publicacion));
    setPrecio(String(book.precio));
    setStock(String(book.stock));
    setStockMinimo(String(book.stock_minimo ?? LOW_STOCK_THRESHOLD));
    setAutorId(String(book.autor_id));
    setCategoriaId(String(book.categoria_id));
    setPortadaUrl(book.portada_url ?? '');
    setSinopsis(book.sinopsis);
    setEtiquetasIa(book.etiquetas_ia ?? '');
    setAudienciaObjetivo(book.audiencia_objetivo ?? '');
    setFormError(null);
    setShowNewBrand(false);
    setShowNewCategory(false);
    setShowForm(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('book-title')?.focus();
    }, 40);
  }

  function handleSortColumn(field: Exclude<InventorySortField, 'default'>) {
    if (sortField !== field) {
      setSortField(field);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortField('default');
    }
  }

  function renderSortIcon(field: Exclude<InventorySortField, 'default'>) {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
    );
  }

  async function handleQuickDelta(bookId: number, delta: number, motivo: string) {
    setBusyBookId(bookId);
    try {
      const res = await fetch(`/api/books/${bookId}/stock`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ delta, motivo }),
      });
      if (res.ok) {
        onRefresh();
      }
    } finally {
      setBusyBookId(null);
    }
  }

  async function handleToggleArchive(book: Libro) {
    const nextActive = book.activo === 0 ? 1 : 0;
    setBusyBookId(book.id);
    try {
      const res = await fetch(`/api/books/${book.id}/active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ activo: nextActive }),
      });
      if (res.ok) {
        if (editingBook?.id === book.id) {
          setEditingBook({ ...editingBook, activo: nextActive });
        }
        onRefresh();
      }
    } finally {
      setBusyBookId(null);
    }
  }

  async function handleCreateQuickBrand() {
    const clean = newBrandName.trim();
    if (clean.length < 2) {
      setFormError('Ingresá al menos 2 caracteres para la nueva marca o autor.');
      return;
    }
    setFormError(null);
    setCreatingBrand(true);
    try {
      const res = await fetch('/api/authors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ nombre: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudo crear la marca o autor.');
        return;
      }
      if (data.author?.id) {
        setAutorId(String(data.author.id));
      }
      setNewBrandName('');
      setShowNewBrand(false);
      onRefresh();
    } catch {
      setFormError('Error de conexión al crear la marca.');
    } finally {
      setCreatingBrand(false);
    }
  }

  async function handleCreateQuickCategory() {
    const clean = newCategoryName.trim();
    if (clean.length < 2) {
      setFormError('Ingresá al menos 2 caracteres para la nueva categoría.');
      return;
    }
    setFormError(null);
    setCreatingCategory(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ nombre: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudo crear la categoría.');
        return;
      }
      if (data.category?.id) {
        setCategoriaId(String(data.category.id));
      }
      setNewCategoryName('');
      setShowNewCategory(false);
      onRefresh();
    } catch {
      setFormError('Error de conexión al crear la categoría.');
    } finally {
      setCreatingCategory(false);
    }
  }

  async function handleImageUpload(file: File | undefined) {
    if (!file) return;
    setFormError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      if (!isSafeImageUrl(dataUrl)) {
        setFormError('La imagen excede el tamaño permitido.');
        return;
      }
      setPortadaUrl(dataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  }

  function openAdjustModal(book: Libro) {
    setAdjustBook(book);
    setAdjustTarget(String(book.stock));
    setAdjustReason('');
    setAdjustError(null);
  }

  async function handleSaveAdjustment(e: FormEvent) {
    e.preventDefault();
    if (!adjustBook) return;
    setAdjustError(null);

    const parsed = Number(adjustTarget);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setAdjustError('Ingresá una cantidad entera mayor o igual a 0.');
      return;
    }

    setAdjustSaving(true);
    try {
      const res = await fetch(`/api/books/${adjustBook.id}/stock`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          newStock: parsed,
          motivo: adjustReason.trim() || 'Conteo físico en depósito',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdjustError(data.error || 'No se pudo aplicar el ajuste.');
        return;
      }
      setAdjustBook(null);
      onRefresh();
    } catch {
      setAdjustError('Error de conexión al guardar el ajuste.');
    } finally {
      setAdjustSaving(false);
    }
  }

  async function handleEnrichWithAi() {
    setFormError(null);
    if (titulo.trim().length < 2) {
      setFormError('Ingresá el nombre o título del artículo antes de sugerir datos con IA.');
      return;
    }
    const autorNombre = authors.find((a) => String(a.id) === autorId)?.nombre ?? '';
    const categoriaNombre = categories.find((c) => String(c.id) === categoriaId)?.nombre ?? '';

    setEnriching(true);
    try {
      const res = await fetch('/api/ai/enrich-book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          titulo: titulo.trim(),
          autor: autorNombre,
          categoria: categoriaNombre,
          sinopsis: sinopsis.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudieron generar sugerencias.');
        return;
      }
      setEtiquetasIa(data.etiquetas_ia || '');
      setAudienciaObjetivo(data.audiencia_objetivo || '');
      if (!sinopsis.trim() && data.sinopsis_sugerida) {
        setSinopsis(data.sinopsis_sugerida);
      }
    } catch {
      setFormError('Error de conexión al generar sugerencias.');
    } finally {
      setEnriching(false);
    }
  }

  async function handleSubmitArticle(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedMin = stockMinimo.trim() === '' ? LOW_STOCK_THRESHOLD : Number(stockMinimo);
    const cleanImageUrl = portadaUrl.trim();
    if (cleanImageUrl && !isSafeImageUrl(cleanImageUrl)) {
      setFormError('Ingresá una URL HTTPS válida, elegí una imagen del catálogo o subí un JPG/PNG.');
      return;
    }

    if (editingBook) {
      const editPayload = {
        isbn: isbn.trim(),
        titulo: titulo.trim(),
        editorial: editorial.trim(),
        anio_publicacion: Number(anio),
        precio: Number(precio),
        stock_minimo: parsedMin,
        autor_id: Number(autorId),
        categoria_id: Number(categoriaId),
        sinopsis: sinopsis.trim(),
      };
      const errors = validateBookEditInput(editPayload);
      if (errors.length > 0) {
        setFormError(errors[0]);
        return;
      }

      setSaving(true);
      try {
        const res = await fetch(`/api/books/${editingBook.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            ...editPayload,
            etiquetas_ia: etiquetasIa.trim(),
            audiencia_objetivo: audienciaObjetivo.trim(),
            portada_url: cleanImageUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || 'No se pudieron guardar los cambios.');
          return;
        }
        resetArticleForm();
        setShowForm(false);
        onRefresh();
      } catch {
        setFormError('Error de red al actualizar el artículo.');
      } finally {
        setSaving(false);
      }
      return;
    }

    const createPayload = {
      isbn: isbn.trim(),
      titulo: titulo.trim(),
      editorial: editorial.trim(),
      anio_publicacion: Number(anio),
      precio: Number(precio),
      stock: Number(stock),
      stock_minimo: parsedMin,
      autor_id: Number(autorId),
      categoria_id: Number(categoriaId),
      sinopsis: sinopsis.trim(),
    };

    const validationErrors = validateNewBookInput(createPayload);
    if (validationErrors.length > 0) {
      setFormError(validationErrors[0]);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/books', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...createPayload,
          etiquetas_ia: etiquetasIa.trim(),
          audiencia_objetivo: audienciaObjetivo.trim(),
          portada_url: cleanImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudo guardar el artículo.');
        return;
      }

      resetArticleForm();
      setShowForm(false);
      onRefresh();
    } catch {
      setFormError('Error de red al guardar el nuevo artículo.');
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const csv = buildInventoryCsv(filteredBooks);
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(`nota-al-pie-inventario-${dateSlug}.csv`, csv, 'text/csv;charset=utf-8;');
  }

  function handleExportJson() {
    const json = buildInventoryJson(filteredBooks, movements);
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(`nota-al-pie-inventario-${dateSlug}.json`, json, 'application/json;charset=utf-8;');
  }

  function handleExportPdf() {
    const activeCategoryName =
      categorySlug === 'todos'
        ? 'Todas las categorías'
        : categories.find((c) => c.slug === categorySlug)?.nombre ?? categorySlug;
    exportInventoryPdf(filteredBooks, activeCategoryName);
  }

  async function handleExportQrSheet() {
    if (filteredBooks.length === 0) return;
    setExportingQrSheet(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://foliosur.app';
      await exportQrLabelSheetPdf(filteredBooks, origin);
    } finally {
      setExportingQrSheet(false);
    }
  }

  function handleExportMovementsCsv() {
    const csv = buildStockMovementsCsv(movements);
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `nota-al-pie-movimientos-stock-${dateSlug}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  }

  function handleToggleFloatingForm() {
    if (showForm) {
      resetArticleForm();
      setShowForm(false);
    } else {
      openCreateForm();
    }
  }

  return (
    <div className="space-y-10 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E5E0] pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#141413]">
            Control de Stock e Inventario
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-2 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            Escanear QR
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            PDF
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
          <button
            type="button"
            disabled={exportingQrSheet || filteredBooks.length === 0}
            onClick={handleExportQrSheet}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B4332] bg-white px-3 py-2 text-xs font-medium text-[#1B4332] hover:bg-[#F2F6F3] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            {exportingQrSheet ? 'Generando QR...' : 'Etiquetas QR (PDF)'}
          </button>
        </div>
      </header>

      {/* 4-Column Stock KPI Strip */}
      <section aria-label="Resumen de inventario" className="grid grid-cols-2 gap-6 border-b border-[#E7E5E0] pb-8 lg:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-[#57534E]">Total de unidades</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {metrics.totalUnits}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">En {metrics.totalTitles} artículos activos</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Valor del inventario</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {formatCurrency(metrics.inventoryValue)}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Valuación a precio de venta</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Stock bajo</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#B45309]">
            {metrics.lowStockCount}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Por debajo del mínimo definido</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#57534E]">Sin stock (0 u.)</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#991B1B]">
            {metrics.outOfStockCount}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">Solo disponibles por pedido</p>
        </div>
      </section>

      {/* Create / Edit Article Form */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmitArticle}
          className="space-y-4 rounded-xl border border-[#E7E5E0] bg-white p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141413]">
                {editingBook ? `Editar artículo #${editingBook.id}` : 'Nuevo artículo'}
              </h2>
              {editingBook?.activo === 0 && (
                <p className="mt-0.5 text-xs font-medium text-[#B45309]">
                  Este artículo está archivado y oculto en la tienda.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {editingBook && (
                <button
                  type="button"
                  disabled={busyBookId === editingBook.id}
                  onClick={() => handleToggleArchive(editingBook)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-60"
                >
                  {editingBook.activo === 0 ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                      Reactivar en tienda
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Archivar artículo
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleEnrichWithAi}
                disabled={enriching}
                className="inline-flex items-center gap-2 rounded-lg border border-[#1B4332] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B4332] transition-colors hover:bg-[#F2F6F3] disabled:opacity-60"
              >
                {enriching && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Autocompletar ficha con IA
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="book-title" className="block text-xs font-medium text-[#57534E]">
                Nombre o título del artículo
              </label>
              <input
                id="book-title"
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Cuaderno A4 Tapa Dura 96 Hojas o Bloques de Madera"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="book-isbn" className="block text-xs font-medium text-[#57534E]">
                Código SKU o ISBN
              </label>
              <input
                id="book-isbn"
                type="text"
                required
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="ESC-045 o 9789870001234"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="book-author" className="block text-xs font-medium text-[#57534E]">
                  Marca / Autor
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewBrand((v) => !v)}
                  className="text-[11px] font-medium text-[#1B4332] hover:underline"
                >
                  {showNewBrand ? 'Cerrar' : '+ Nueva'}
                </button>
              </div>
              <select
                id="book-author"
                value={autorId}
                onChange={(e) => setAutorId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              >
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
              {showNewBrand && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="Nueva marca / autor"
                    aria-label="Nombre de nueva marca o autor"
                    className="min-w-0 flex-1 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#141413] focus:border-[#1B4332] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={creatingBrand}
                    onClick={handleCreateQuickBrand}
                    className="rounded-lg bg-[#1B4332] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                  >
                    {creatingBrand ? '...' : 'Crear'}
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="book-cat" className="block text-xs font-medium text-[#57534E]">
                  Categoría
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewCategory((v) => !v)}
                  className="text-[11px] font-medium text-[#1B4332] hover:underline"
                >
                  {showNewCategory ? 'Cerrar' : '+ Nueva'}
                </button>
              </div>
              <select
                id="book-cat"
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              {showNewCategory && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Nueva categoría"
                    aria-label="Nombre de nueva categoría"
                    className="min-w-0 flex-1 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#141413] focus:border-[#1B4332] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={creatingCategory}
                    onClick={handleCreateQuickCategory}
                    className="rounded-lg bg-[#1B4332] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                  >
                    {creatingCategory ? '...' : 'Crear'}
                  </button>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="book-editorial" className="block text-xs font-medium text-[#57534E]">
                Fabricante / Editorial
              </label>
              <input
                id="book-editorial"
                type="text"
                required
                value={editorial}
                onChange={(e) => setEditorial(e.target.value)}
                placeholder="Rivadavia / Faber-Castell"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <div className={`grid gap-2 ${editingBook ? 'grid-cols-3' : 'grid-cols-4'}`}>
              <div>
                <label htmlFor="book-year" className="block text-xs font-medium text-[#57534E]">
                  Año
                </label>
                <input
                  id="book-year"
                  type="number"
                  required
                  value={anio}
                  onChange={(e) => setAnio(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="book-price" className="block text-xs font-medium text-[#57534E]">
                  Precio ($)
                </label>
                <input
                  id="book-price"
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                />
              </div>
              {!editingBook && (
                <div>
                  <label htmlFor="book-stock" className="block text-xs font-medium text-[#57534E]">
                    Stock
                  </label>
                  <input
                    id="book-stock"
                    type="number"
                    min={0}
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label htmlFor="book-stock-min" className="block text-xs font-medium text-[#57534E]">
                  Mín.
                </label>
                <input
                  id="book-stock-min"
                  type="number"
                  min={0}
                  max={9999}
                  required
                  value={stockMinimo}
                  onChange={(e) => setStockMinimo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Image Picker & Upload */}
          <div className="space-y-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="book-image-url" className="text-xs font-medium text-[#57534E]">
                Imagen del artículo (opcional — galería, URL HTTPS o archivo)
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={imageUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleImageUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => imageUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Subir foto
                </button>
                {portadaUrl && (
                  <button
                    type="button"
                    onClick={() => setPortadaUrl('')}
                    className="text-xs text-[#991B1B] hover:underline"
                  >
                    Quitar imagen
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                id="book-image-url"
                type="text"
                value={portadaUrl.startsWith('data:') ? '[Imagen cargada desde dispositivo]' : portadaUrl}
                onChange={(e) => setPortadaUrl(e.target.value)}
                readOnly={portadaUrl.startsWith('data:')}
                placeholder="https://... o elegí una miniatura abajo"
                className="flex-1 rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 font-mono text-xs text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
              {portadaUrl && isSafeImageUrl(portadaUrl) && (
                <img
                  src={portadaUrl}
                  alt="Vista previa de imagen del artículo"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-md border border-[#D6D3CD] object-cover shrink-0"
                />
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_CATALOG_IMAGES.map((preset) => {
                const active = portadaUrl === preset.url;
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setPortadaUrl(preset.url)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#1B4332] bg-[#F2F6F3] text-[#1B4332]'
                        : 'border-[#D6D3CD] bg-white text-[#57534E] hover:text-[#141413]'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt=""
                      className="h-4 w-4 rounded-xs object-cover"
                    />
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="book-sinopsis" className="block text-xs font-medium text-[#57534E]">
              Descripción del artículo
            </label>
            <textarea
              id="book-sinopsis"
              rows={2}
              required
              value={sinopsis}
              onChange={(e) => setSinopsis(e.target.value)}
              placeholder="Descripción breve, medidas, materiales o sinopsis (o dejala vacía y usá 'Autocompletar ficha con IA')"
              className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="book-tags-ia" className="block text-xs font-medium text-[#57534E]">
                Etiquetas de búsqueda
              </label>
              <input
                id="book-tags-ia"
                type="text"
                value={etiquetasIa}
                onChange={(e) => setEtiquetasIa(e.target.value)}
                placeholder="escolar, cuaderno, dibujo, madera"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="book-audience" className="block text-xs font-medium text-[#57534E]">
                Público recomendado
              </label>
              <input
                id="book-audience"
                type="text"
                value={audienciaObjetivo}
                onChange={(e) => setAudienciaObjetivo(e.target.value)}
                placeholder="Primaria, secundaria, oficinas o familias"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                resetArticleForm();
                setShowForm(false);
              }}
              className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFECE5]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1B4332] px-5 py-2 text-sm font-medium text-white hover:bg-[#143326] disabled:opacity-60"
            >
              {saving
                ? 'Guardando...'
                : editingBook
                  ? 'Guardar cambios'
                  : 'Guardar en catálogo'}
            </button>
          </div>
        </form>
      )}

      {/* Search + Status Filters + Show Archived */}
      <section aria-label="Filtros de inventario" className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
            <label htmlFor="stock-search" className="sr-only">
              Buscar artículo por nombre, marca, autor o código
            </label>
            <input
              id="stock-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar artículo, marca o SKU..."
              className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2 pl-9 pr-3 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <label htmlFor="stock-cat-select" className="sr-only">
            Filtrar por categoría
          </label>
          <select
            id="stock-cat-select"
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="todos">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.nombre}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6D3CD] accent-[#1B4332]"
            />
            <span>Mostrar archivados</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFECE5] p-1" role="group" aria-label="Filtrar por estado de stock">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'disponible', label: 'Disponible' },
              { id: 'bajo', label: 'Stock bajo' },
              { id: 'agotado', label: 'Agotado' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStockFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                stockFilter === tab.id
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Inventory Table */}
      <section className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
          <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] text-xs text-[#57534E]">
                <th className="px-4 py-3 font-medium">Código / ISBN</th>
                <th className="px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('titulo')}
                    className="inline-flex items-center gap-1 hover:text-[#141413]"
                  >
                    <span>Artículo y marca / autor</span>
                    {renderSortIcon('titulo')}
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('categoria')}
                    className="inline-flex items-center gap-1 hover:text-[#141413]"
                  >
                    <span>Categoría</span>
                    {renderSortIcon('categoria')}
                  </button>
                </th>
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
                    onClick={() => handleSortColumn('precio')}
                    className="inline-flex items-center justify-end gap-1 hover:text-[#141413]"
                  >
                    <span>Precio</span>
                    {renderSortIcon('precio')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortColumn('stock')}
                    className="inline-flex items-center justify-end gap-1 hover:text-[#141413]"
                  >
                    <span>Existencias y acciones</span>
                    {renderSortIcon('stock')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {inventoryPagination.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#57534E]">
                    No se encontraron artículos con ese criterio.
                  </td>
                </tr>
              ) : (
                inventoryPagination.items.map((book) => {
                  const minStock = book.stock_minimo ?? LOW_STOCK_THRESHOLD;
                  const status = classifyStockStatus(book.stock, minStock);
                  const isArchived = book.activo === 0;
                  const statusText = isArchived
                    ? 'Archivado'
                    : status === 'agotado'
                      ? 'Agotado'
                      : status === 'bajo'
                        ? 'Stock bajo'
                        : 'Normal';
                  const statusColor = isArchived
                    ? 'text-[#78716C]'
                    : status === 'agotado'
                      ? 'text-[#991B1B]'
                      : status === 'bajo'
                        ? 'text-[#B45309]'
                        : 'text-[#1B4332]';

                  return (
                    <tr
                      key={book.id}
                      className={`hover:bg-[#FAF9F6] ${isArchived ? 'opacity-70' : ''}`}
                    >
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                        {book.isbn}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {book.portada_url ? (
                            <img
                              src={book.portada_url}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-md border border-[#E7E5E0] object-cover shrink-0"
                            />
                          ) : (
                            <div
                              className="h-9 w-9 rounded-md border border-[#E7E5E0] shrink-0"
                              style={{ backgroundColor: book.color_cubierta || '#1B4332' }}
                            />
                          )}
                          <div>
                            <p className="font-medium text-[#141413]">{book.titulo}</p>
                            <p className="text-xs text-[#57534E]">{book.autor_nombre}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#57534E]">{book.categoria_nombre}</td>
                      <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusColor}`}>
                        <span>{statusText}</span>
                        <span className="block font-mono text-[11px] font-normal text-[#78716C]">
                          Mín. {minStock} u.
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#141413]">
                        {formatCurrency(book.precio)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={book.stock <= 0 || busyBookId === book.id}
                            onClick={() => handleQuickDelta(book.id, -1, 'Baja rápida de mostrador')}
                            aria-label={`Restar 1 ejemplar a ${book.titulo}`}
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5] disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-9 text-center font-mono text-sm font-medium tabular-nums text-[#141413]">
                            {book.stock}
                          </span>
                          <button
                            type="button"
                            disabled={busyBookId === book.id}
                            onClick={() => handleQuickDelta(book.id, 1, 'Ingreso rápido (+1)')}
                            aria-label={`Sumar 1 ejemplar a ${book.titulo}`}
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5] disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={busyBookId === book.id}
                            onClick={() => handleQuickDelta(book.id, 5, 'Reposición rápida (+5)')}
                            aria-label={`Reponer 5 ejemplares de ${book.titulo}`}
                            className="ml-1 rounded border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-1 font-mono text-xs font-medium text-[#1B4332] hover:bg-[#EFECE5] disabled:opacity-40"
                          >
                            +5
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(book)}
                            aria-label={`Ajustar stock exacto de ${book.titulo}`}
                            className="inline-flex items-center gap-1 rounded border border-[#D6D3CD] bg-white px-2 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                          >
                            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                            Ajustar
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(book)}
                            aria-label={`Editar ficha de ${book.titulo}`}
                            className="inline-flex items-center gap-1 rounded border border-[#D6D3CD] bg-white px-2 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrModalBook(book)}
                            aria-label={`Código QR de ${book.titulo}`}
                            className="inline-flex items-center gap-1 rounded border border-[#D6D3CD] bg-white px-2 py-1 text-xs font-medium text-[#1B4332] hover:bg-[#F2F6F3]"
                          >
                            <QrCode className="h-3 w-3" aria-hidden="true" />
                            QR
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          <TablePagination
            totalItems={inventoryPagination.totalItems}
            startItem={inventoryPagination.startItem}
            endItem={inventoryPagination.endItem}
            currentPage={inventoryPagination.currentPage}
            totalPages={inventoryPagination.totalPages}
            pageSize={inventoryPagination.pageSize}
            onPageChange={inventoryPagination.setPage}
            onPageSizeChange={inventoryPagination.setPageSize}
            itemLabel="artículos"
          />
        </div>
      </section>

      {/* Stock Movement Audit Table */}
      <section className="space-y-3 border-t border-[#E7E5E0] pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#141413]">
            Historial de movimientos de stock
          </h2>
          <button
            type="button"
            onClick={handleExportMovementsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar movimientos (CSV)
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
          <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] text-[#57534E]">
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Artículo</th>
                <th className="px-4 py-3 font-medium">Motivo</th>
                <th className="px-4 py-3 text-right font-medium">Variación</th>
                <th className="px-4 py-3 text-right font-medium">Stock resultante</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {movementsPagination.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#57534E]">
                    No hay movimientos de stock registrados.
                  </td>
                </tr>
              ) : (
                movementsPagination.items.map((mov) => (
                <tr key={mov.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-2.5 font-mono font-medium text-[#141413]">
                    {mov.tipo}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-[#141413]">{mov.libro_titulo}</span>
                  </td>
                  <td className="px-4 py-2.5 text-[#57534E]">{mov.motivo}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums ${
                      mov.cantidad > 0 ? 'text-[#1B4332]' : 'text-[#991B1B]'
                    }`}
                  >
                    {mov.cantidad > 0 ? `+${mov.cantidad}` : mov.cantidad}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#141413]">
                    {mov.stock_anterior} → {mov.stock_nuevo}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <TablePagination
            totalItems={movementsPagination.totalItems}
            startItem={movementsPagination.startItem}
            endItem={movementsPagination.endItem}
            currentPage={movementsPagination.currentPage}
            totalPages={movementsPagination.totalPages}
            pageSize={movementsPagination.pageSize}
            onPageChange={movementsPagination.setPage}
            onPageSizeChange={movementsPagination.setPageSize}
            itemLabel="movimientos"
          />
        </div>
      </section>

      {/* Exact Stock Adjustment Modal */}
      {adjustBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Ajustar stock de ${adjustBook.titulo}`}
        >
          <form
            onSubmit={handleSaveAdjustment}
            className="relative w-full max-w-md space-y-4 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-6 shadow-xl"
          >
            <button
              type="button"
              onClick={() => setAdjustBook(null)}
              aria-label="Cerrar ajuste de stock"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFECE5]"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <h3 className="font-display text-lg font-semibold text-[#141413]">
                {adjustBook.titulo}
              </h3>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Stock actual: <span className="font-mono tabular-nums">{adjustBook.stock}</span> unidades
              </p>
            </div>

            <div>
              <label htmlFor="adjust-target-input" className="block text-xs font-medium text-[#57534E]">
                Nuevo stock exacto
              </label>
              <input
                id="adjust-target-input"
                type="number"
                min={0}
                required
                value={adjustTarget}
                onChange={(e) => setAdjustTarget(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adjust-reason-input" className="block text-xs font-medium text-[#57534E]">
                Motivo del movimiento
              </label>
              <input
                id="adjust-reason-input"
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Ej. Recepción remito proveedor #402"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            {adjustError && (
              <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                {adjustError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustBook(null)}
                className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={adjustSaving}
                className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
              >
                {adjustSaving ? 'Guardando...' : 'Aplicar ajuste'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR Stock Scanner Modal */}
      <QrScannerModal
        open={qrScannerOpen}
        title="Escanear artículo para reposición rápida"
        subtitle="Leé la etiqueta QR del estante o ingresá el código SKU / ISBN para ajustar existencias al instante."
        placeholder="Ej. 7791234001014 o URL con ?articulo="
        onClose={() => setQrScannerOpen(false)}
        renderResult={(target, _rawText, clearResult) => {
          if (target.kind !== 'article') {
            return (
              <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
                <p>Ese código corresponde a una orden de retiro (#{target.orderId}), no a un artículo del depósito.</p>
                <button
                  type="button"
                  onClick={clearResult}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413]"
                >
                  Escanear otro artículo
                </button>
              </div>
            );
          }

          const matched = books.find(
            (b) => b.isbn.trim().toLowerCase() === target.code.trim().toLowerCase()
          );
          if (!matched) {
            return (
              <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
                <p>No encontramos ningún artículo con código &ldquo;{target.code}&rdquo;.</p>
                <button
                  type="button"
                  onClick={clearResult}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413]"
                >
                  Intentar nuevamente
                </button>
              </div>
            );
          }

          return (
            <div className="space-y-4 rounded-xl border border-[#E7E5E0] bg-white p-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] pb-3">
                <div>
                  <p className="font-mono text-xs text-[#57534E]">{matched.isbn}</p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-[#141413]">
                    {matched.titulo}
                  </p>
                  <p className="text-xs text-[#57534E]">
                    {matched.autor_nombre} · {matched.categoria_nombre}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#57534E]">Stock actual</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#1B4332]">
                    {matched.stock}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={matched.stock <= 0 || busyBookId === matched.id}
                  onClick={() => handleQuickDelta(matched.id, -1, 'Baja rápida vía escáner QR')}
                  className="rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-40"
                >
                  -1
                </button>
                <button
                  type="button"
                  disabled={busyBookId === matched.id}
                  onClick={() => handleQuickDelta(matched.id, 1, 'Ingreso rápido vía escáner QR (+1)')}
                  className="rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-40"
                >
                  +1
                </button>
                <button
                  type="button"
                  disabled={busyBookId === matched.id}
                  onClick={() => handleQuickDelta(matched.id, 5, 'Reposición rápida vía escáner QR (+5)')}
                  className="rounded-lg bg-[#1B4332] px-3.5 py-1.5 font-mono text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-40"
                >
                  +5 reposición
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQrScannerOpen(false);
                    openAdjustModal(matched);
                  }}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  Ajuste exacto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQrScannerOpen(false);
                    openEditForm(matched);
                  }}
                  className="rounded-lg border border-[#D6D3CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  Editar ficha
                </button>
              </div>

              <div className="flex justify-end border-t border-[#E7E5E0] pt-3">
                <button
                  type="button"
                  onClick={clearResult}
                  className="text-xs font-medium text-[#1B4332] hover:underline"
                >
                  Escanear otro artículo
                </button>
              </div>
            </div>
          );
        }}
      />

      <QrLabelModal
        libro={qrModalBook}
        onClose={() => setQrModalBook(null)}
        onSimulateScan={(scannedBook) => {
          setQrModalBook(null);
          if (onSimulateQrScan) {
            onSimulateQrScan(scannedBook);
          }
        }}
      />

      {/* Floating Action Button: Nuevo artículo */}
      <button
        type="button"
        onClick={handleToggleFloatingForm}
        aria-expanded={showForm}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-[#1B4332] px-5 py-3.5 text-sm font-medium text-white shadow-lg transition-all hover:bg-[#143326] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332]"
      >
        {showForm ? (
          <>
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Cerrar formulario</span>
          </>
        ) : (
          <>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuevo artículo</span>
          </>
        )}
      </button>
    </div>
  );
}
