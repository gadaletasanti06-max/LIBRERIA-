import { useState, type FormEvent } from 'react';
import { ArrowRight, BookMarked, Clock, Loader2, RotateCcw } from 'lucide-react';
import type { Cliente, ConsultaIA, Libro, RecomendacionIAItem } from '../types/bookstore';
import { formatCurrency } from '../utils/bookstoreLogic';
import { BookCover } from './BookCover';
import { TablePagination, useTablePagination } from './TablePagination';

interface AiRecommenderViewProps {
  authToken: string | null;
  clients: Cliente[];
  history: ConsultaIA[];
  stats: {
    totalConsultas: number;
    latenciaPromedioMs: number;
    totalRecomendaciones: number;
    aceptadas: number;
  };
  showAuditLog?: boolean;
  onAddRecommendedToCart: (libro: Libro, consultaId: number) => void;
  onConsultationCreated: () => void;
}

interface LiveRecommendationResponse {
  consulta_id: number;
  modelo_ia: string;
  latencia_ms: number;
  intencion_detectada: string;
  respuesta_resumen: string;
  recomendaciones: RecomendacionIAItem[];
}

const SAMPLE_PROMPTS = [
  'Necesito armar una mochila escolar con cuaderno rayado, lápices de colores y set de geometría.',
  'Busco un juguete didáctico de madera o rompecabezas para regalar.',
  'Quiero un libro de diseño o ficción junto con resaltadores pastel.',
];

export function AiRecommenderView({
  authToken,
  clients,
  history,
  stats,
  showAuditLog = true,
  onAddRecommendedToCart,
  onConsultationCreated,
}: AiRecommenderViewProps) {
  const [prompt, setPrompt] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<LiveRecommendationResponse | null>(null);
  const historyPagination = useTablePagination(history, 10);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!authToken) {
      setErrorMsg('Iniciá sesión para consultar al Recomendador IA.');
      return;
    }

    if (prompt.trim().length < 3) {
      setErrorMsg('Escribí al menos 3 caracteres describiendo qué artículos necesitás.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          cliente_id: selectedClientId ? Number(selectedClientId) : null,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'No se pudo obtener respuesta del servicio de IA.');
        return;
      }

      setLiveResult(data as LiveRecommendationResponse);
      onConsultationCreated();
    } catch {
      setErrorMsg('No pudimos conectar con el asistente. Intentá nuevamente.');
    } finally {
      setLoading(false);
    }
  }

  const conversionRate =
    stats.totalRecomendaciones > 0
      ? Math.round((stats.aceptadas / stats.totalRecomendaciones) * 100)
      : 0;

  return (
    <div className="space-y-10">
      <header className="border-b border-[#E7E5E0] pb-6">
        <h1 className="font-display text-3xl font-semibold text-[#141413]">
          Asistente de Compras IA
        </h1>
      </header>

      {/* Prompt Form & Live Response */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-[#E7E5E0] bg-white p-6 lg:col-span-5"
        >
          {showAuditLog && (
            <div>
              <label htmlFor="ai-client-select" className="block text-xs font-medium text-[#57534E]">
                Perfil de lector (opcional, aporta contexto histórico)
              </label>
              <select
                id="ai-client-select"
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              >
                <option value="">Consulta anónima (sin historial previo)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre_completo} — {c.preferencias_lectura.slice(0, 38)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="ai-prompt-input" className="block text-xs font-medium text-[#57534E]">
              Consulta en lenguaje natural
            </label>
            <textarea
              id="ai-prompt-input"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ej. Busco útiles escolares para primaria, lápices acuarelables o un juguete didáctico..."
              className="mt-1.5 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#1B4332] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#57534E]">Consultas de ejemplo:</p>
            <div className="flex flex-col gap-1.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-2 text-left text-xs text-[#292524] transition-colors hover:border-[#1B4332]/40 hover:bg-[#EFECE5]"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Buscando recomendaciones...
              </>
            ) : (
              <>
                Consultar Asistente IA
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-7">
          {liveResult ? (
            <div className="space-y-5 rounded-xl border border-[#E7E5E0] bg-white p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-4">
                <div>
                  <p className="text-xs text-[#57534E]">
                    Recomendación personalizada
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#141413]">
                    {liveResult.intencion_detectada}
                  </h2>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#292524]">
                {liveResult.respuesta_resumen}
              </p>

              <div className="space-y-4">
                {liveResult.recomendaciones.map((rec) =>
                  rec.libro ? (
                    <div
                      key={rec.libro_id}
                      className="flex flex-col gap-4 border-t border-[#E7E5E0] pt-4 sm:flex-row sm:items-start"
                    >
                      <BookCover
                        libro={rec.libro}
                        className="aspect-[3/4] w-24 shrink-0 rounded-md border border-[#E7E5E0]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display text-base font-semibold text-[#141413]">
                            {rec.libro.titulo}
                          </h3>
                          <span className="font-mono text-xs font-medium tabular-nums text-[#1B4332]">
                            Afinidad {rec.puntaje_relevancia}%
                          </span>
                        </div>
                        <p className="text-xs text-[#57534E]">
                          {rec.libro.autor_nombre} · {rec.libro.categoria_nombre} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatCurrency(rec.libro.precio)}
                          </span>{' '}
                          · Stock: {rec.libro.stock}
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-[#292524]">
                          {rec.justificacion}
                        </p>
                        <div className="mt-3">
                          <button
                            type="button"
                            disabled={rec.libro.stock <= 0}
                            onClick={() => onAddRecommendedToCart(rec.libro!, liveResult.consulta_id)}
                            className="rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-45"
                          >
                            Agregar a la bolsa
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-xl border border-[#E7E5E0] bg-white px-6 py-12 text-center">
              <BookMarked className="h-8 w-8 text-[#78716C]" aria-hidden="true" />
              <h2 className="mt-4 font-display text-xl font-medium text-[#141413]">
                ¿Qué artículo de librería estás buscando?
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#57534E]">
                Contanos si necesitás útiles escolares, juguetes didácticos, materiales de arte o libros y te recomendamos opciones con stock disponible.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Real SQLite Audit & Conversion Metrics (Admin only) */}
      {showAuditLog && (
        <section className="space-y-5 border-t border-[#E7E5E0] pt-8">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#57534E]">Consultas registradas</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {stats.totalConsultas}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#57534E]">Latencia promedio</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {stats.latenciaPromedioMs} ms
              </p>
            </div>
            <div>
              <p className="text-xs text-[#57534E]">Títulos recomendados</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {stats.totalRecomendaciones}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#57534E]">Conversión a venta</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#1B4332]">
                {conversionRate}%
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-xs text-[#57534E]">
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Consulta del lector</th>
                  <th className="px-4 py-3 font-medium">Intención detectada</th>
                  <th className="px-4 py-3 font-medium">Artículos sugeridos</th>
                  <th className="px-4 py-3 text-right font-medium">Latencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0]">
                {historyPagination.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#57534E]">
                      No hay consultas registradas.
                    </td>
                  </tr>
                ) : (
                  historyPagination.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#57534E]">
                      #{item.id}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[#141413]">
                      <p className="line-clamp-2">{item.prompt_usuario}</p>
                      {item.cliente_nombre && (
                        <p className="mt-0.5 text-xs text-[#78716C]">{item.cliente_nombre}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#57534E]">
                      {item.intencion_detectada}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="space-y-1">
                        {item.recomendaciones.map((r) => (
                          <div key={r.libro_id} className="flex items-center justify-between gap-3">
                            <span className="text-[#141413]">
                              {r.libro?.titulo ?? `Libro #${r.libro_id}`}
                            </span>
                            <span className="font-mono tabular-nums text-[#57534E]">
                              {r.puntaje_relevancia}%{r.aceptada_en_carrito ? ' · Comprado' : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#57534E]">
                      {item.latencia_ms} ms
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <TablePagination
              totalItems={historyPagination.totalItems}
              startItem={historyPagination.startItem}
              endItem={historyPagination.endItem}
              currentPage={historyPagination.currentPage}
              totalPages={historyPagination.totalPages}
              pageSize={historyPagination.pageSize}
              onPageChange={historyPagination.setPage}
              onPageSizeChange={historyPagination.setPageSize}
              itemLabel="consultas"
            />
          </div>
        </section>
      )}

      {/* Personal AI Query History for Customer Accounts */}
      {!showAuditLog && authToken && (
        <section
          aria-label="Historial personal de consultas IA"
          className="space-y-5 border-t border-[#E7E5E0] pt-8"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                Tu historial de consultas IA
              </h2>
              <p className="mt-1 text-sm text-[#57534E]">
                Consultas anteriores realizadas con tu cuenta y artículos recomendados.
              </p>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {history.length} {history.length === 1 ? 'consulta' : 'consultas'}
            </span>
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-10 text-center">
              <Clock className="mx-auto h-6 w-6 text-[#78716C]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[#141413]">
                Todavía no registraste consultas con el asistente
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Cada búsqueda que hagas arriba quedará guardada acá para volver a consultarla o sumar artículos a tu bolsa.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-[#E7E5E0] bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E5E0] pb-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                        <span className="font-mono">Consulta #{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.creado_en}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1B4332] font-medium">{item.intencion_detectada}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#141413]">
                        &ldquo;{item.prompt_usuario}&rdquo;
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt(item.prompt_usuario);
                        const textarea = document.getElementById('ai-prompt-input');
                        textarea?.focus();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reutilizar consulta
                    </button>
                  </div>

                  <p className="text-sm leading-relaxed text-[#292524]">
                    {item.respuesta_resumen}
                  </p>

                  {item.recomendaciones.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                      {item.recomendaciones.map((rec) =>
                        rec.libro ? (
                          <div
                            key={rec.libro_id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-[#141413]">
                                {rec.libro.titulo}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#57534E]">
                                {formatCurrency(rec.libro.precio)} · {rec.puntaje_relevancia}% afinidad
                                {rec.aceptada_en_carrito ? ' · Comprado' : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={rec.libro.stock <= 0}
                              onClick={() => onAddRecommendedToCart(rec.libro!, item.id)}
                              className="rounded-md bg-[#1B4332] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-45 whitespace-nowrap shrink-0"
                            >
                              {rec.libro.stock <= 0 ? 'Sin stock' : 'Agregar'}
                            </button>
                          </div>
                        ) : null
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
