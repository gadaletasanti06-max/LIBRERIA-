import { useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  RotateCcw,
  Search,
  Send,
  Users,
} from 'lucide-react';
import type { ConsultaIA } from '../types/bookstore';
import {
  buildAiHistoryCsv,
  buildAiHistoryJson,
  filterAiHistory,
  formatCurrency,
  summarizeAiHistoryByUser,
} from '../utils/bookstoreLogic';
import { triggerTextDownload } from '../utils/pdfExport';

interface AdminAnalyticsAiViewProps {
  authToken: string;
  history: ConsultaIA[];
  stats: {
    totalConsultas: number;
    latenciaPromedioMs: number;
    totalRecomendaciones: number;
    aceptadas: number;
  };
}

interface MetricChip {
  etiqueta: string;
  valor: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  metrics?: MetricChip[];
  followUps?: string[];
}

const STARTER_QUESTIONS = [
  '¿Cuál es el artículo más vendido?',
  '¿Qué útiles, libros o juguetes tienen stock bajo o están agotados?',
  '¿Cuánto facturamos en total y cuál es el método de pago más usado?',
  '¿Qué pedidos por encargo siguen pendientes?',
];

export function AdminAnalyticsAiView({
  authToken,
  history,
  stats,
}: AdminAnalyticsAiViewProps) {
  const [activeTab, setActiveTab] = useState<'assistant' | 'user-history'>('assistant');
  const [selectedUserKey, setSelectedUserKey] = useState<string>('all');
  const [historyQuery, setHistoryQuery] = useState('');

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const userSummaries = useMemo(() => summarizeAiHistoryByUser(history), [history]);
  const filteredHistory = useMemo(
    () =>
      filterAiHistory(history, {
        clienteKey: selectedUserKey,
        query: historyQuery,
      }),
    [history, selectedUserKey, historyQuery]
  );

  const conversionRate =
    stats.totalRecomendaciones > 0
      ? Math.round((stats.aceptadas / stats.totalRecomendaciones) * 100)
      : 0;

  function handleExportCsv() {
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `nota-al-pie-consultas-ia-${dateSlug}.csv`,
      buildAiHistoryCsv(filteredHistory),
      'text/csv;charset=utf-8;'
    );
  }

  function handleExportJson() {
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `nota-al-pie-consultas-ia-${dateSlug}.json`,
      buildAiHistoryJson(filteredHistory),
      'application/json;charset=utf-8;'
    );
  }

  async function askQuestion(rawQuestion: string) {
    const clean = rawQuestion.trim();
    if (clean.length < 3 || loading) {
      if (clean.length < 3) {
        setErrorMsg('Escribí una pregunta de al menos 3 caracteres.');
      }
      return;
    }

    setErrorMsg(null);
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const nextMessages = [...messages, userTurn];
    setMessages(nextMessages);
    setQuestion('');
    setLoading(true);

    try {
      const response = await fetch('/api/ai/admin-analytics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          question: clean,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'No se pudo obtener la respuesta.');
        return;
      }

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.respuesta,
        metrics: data.metricas_clave ?? [],
        followUps: data.sugerencias_seguimiento ?? [],
      };
      setMessages([...nextMessages, assistantTurn]);
    } catch {
      setErrorMsg('Error de conexión al consultar los datos de la librería.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    askQuestion(question);
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E5E0] pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#141413]">
            {activeTab === 'assistant'
              ? 'Asistente de Gestión y Ventas'
              : 'Historial de Consultas IA por Usuario'}
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            {activeTab === 'assistant'
              ? 'Preguntá sobre artículos más vendidos, stock crítico por categoría, facturación y pedidos de clientes.'
              : 'Revisá las búsquedas realizadas en la IA por cada cliente, sus recomendaciones sugeridas y su conversión.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex rounded-lg bg-[#EFECE5] p-1"
            role="tablist"
            aria-label="Secciones de Consultas IA"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'assistant'}
              onClick={() => setActiveTab('assistant')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'assistant'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Asistente de Gestión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'user-history'}
              onClick={() => setActiveTab('user-history')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'user-history'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Historial por Usuario ({history.length})
            </button>
          </div>

          {activeTab === 'assistant' && messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Nueva consulta
            </button>
          )}
        </div>
      </header>

      {activeTab === 'assistant' ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Suggested Questions Sidebar */}
          <aside className="space-y-3 lg:col-span-4">
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-5">
              <p className="text-xs font-medium text-[#57534E]">Consultas frecuentes</p>
              <div className="mt-3 flex flex-col gap-2">
                {STARTER_QUESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={loading}
                    onClick={() => askQuestion(item)}
                    className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] px-3.5 py-2.5 text-left text-xs leading-relaxed text-[#141413] transition-colors hover:border-[#1B4332]/40 hover:bg-[#EFECE5] disabled:opacity-60"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Conversational Analytics Panel */}
          <section
            aria-label="Conversación del asistente de gestión"
            className="flex min-h-[460px] flex-col justify-between rounded-xl border border-[#E7E5E0] bg-white lg:col-span-8"
          >
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {messages.length === 0 ? (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
                  <BarChart3 className="h-8 w-8 text-[#78716C]" aria-hidden="true" />
                  <h2 className="mt-4 font-display text-xl font-medium text-[#141413]">
                    Consultá el estado de tu librería
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-[#57534E]">
                    Elegí una consulta frecuente o escribí tu pregunta abajo, por ejemplo: &ldquo;¿Cuál es el artículo más vendido?&rdquo; o &ldquo;¿Qué útiles o juguetes necesitan reposición?&rdquo;.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[82%] rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm text-white">
                        {msg.text}
                      </div>
                    ) : (
                      <div className="w-full space-y-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-4">
                        <p className="whitespace-pre-line text-sm leading-relaxed text-[#141413]">
                          {msg.text}
                        </p>

                        {msg.metrics && msg.metrics.length > 0 && (
                          <div className="grid grid-cols-1 gap-2.5 border-t border-[#E7E5E0] pt-3 sm:grid-cols-2">
                            {msg.metrics.map((metric, idx) => (
                              <div
                                key={`${msg.id}-m-${idx}`}
                                className="rounded-lg border border-[#E7E5E0] bg-white px-3 py-2"
                              >
                                <p className="text-[11px] text-[#57534E]">{metric.etiqueta}</p>
                                <p className="mt-0.5 font-mono text-sm font-medium text-[#141413]">
                                  {metric.valor}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.followUps && msg.followUps.length > 0 && (
                          <div className="flex flex-wrap gap-2 border-t border-[#E7E5E0] pt-3">
                            {msg.followUps.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                disabled={loading}
                                onClick={() => askQuestion(sug)}
                                className="rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1 text-xs text-[#1B4332] hover:bg-[#F2F6F3] disabled:opacity-60"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#57534E]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#1B4332]" aria-hidden="true" />
                  <span>Analizando ventas e inventario...</span>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="border-t border-[#E7E5E0] p-4">
              {errorMsg && (
                <p
                  role="alert"
                  className="mb-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                >
                  {errorMsg}
                </p>
              )}
              <div className="flex items-center gap-2">
                <label htmlFor="admin-ai-question" className="sr-only">
                  Pregunta sobre ventas, stock o pedidos
                </label>
                <input
                  id="admin-ai-question"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ej. ¿Cuál es el artículo más vendido?"
                  className="flex-1 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  aria-label="Enviar pregunta"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Preguntar</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {/* KPI Strip */}
          <section
            aria-label="Métricas de consultas IA"
            className="grid grid-cols-2 gap-6 border-b border-[#E7E5E0] pb-6 lg:grid-cols-4"
          >
            <div>
              <p className="text-xs font-medium text-[#57534E]">Consultas registradas</p>
              <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {stats.totalConsultas}
              </p>
              <p className="mt-0.5 text-xs text-[#78716C]">Total histórico</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#57534E]">Usuarios con consultas</p>
              <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {userSummaries.length}
              </p>
              <p className="mt-0.5 text-xs text-[#78716C]">Perfiles agrupados</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#57534E]">Artículos sugeridos</p>
              <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                {stats.totalRecomendaciones}
              </p>
              <p className="mt-0.5 text-xs text-[#78716C]">Recomendaciones IA</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#57534E]">Conversión a venta</p>
              <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-[#1B4332]">
                {conversionRate}%
              </p>
              <p className="mt-0.5 text-xs text-[#78716C]">{stats.aceptadas} agregados/comprados</p>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Users Sidebar */}
            <aside className="space-y-3 lg:col-span-4" aria-label="Usuarios con consultas IA">
              <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
                <div className="flex items-center gap-2 border-b border-[#E7E5E0] pb-3">
                  <Users className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[#141413]">
                    Consultas por usuario
                  </h2>
                </div>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUserKey('all')}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                      selectedUserKey === 'all'
                        ? 'border-[#1B4332] bg-[#F2F6F3] text-[#141413]'
                        : 'border-[#E7E5E0] bg-[#FAF9F6] text-[#57534E] hover:bg-[#EFECE5]'
                    }`}
                  >
                    <span className="font-medium text-[#141413]">Todos los usuarios</span>
                    <span className="font-mono font-medium tabular-nums text-[#1B4332]">
                      {history.length}
                    </span>
                  </button>

                  {userSummaries.map((userGroup) => {
                    const isSelected = selectedUserKey === userGroup.key;
                    return (
                      <button
                        key={userGroup.key}
                        type="button"
                        onClick={() => setSelectedUserKey(userGroup.key)}
                        className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#1B4332] bg-[#F2F6F3]'
                            : 'border-[#E7E5E0] bg-white hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-[#141413]">
                            {userGroup.nombre}
                          </span>
                          <span className="font-mono text-xs font-medium tabular-nums text-[#1B4332] shrink-0">
                            {userGroup.totalConsultas}{' '}
                            {userGroup.totalConsultas === 1 ? 'consulta' : 'consultas'}
                          </span>
                        </div>
                        {userGroup.email && (
                          <p className="mt-0.5 truncate text-[11px] text-[#57534E]">
                            {userGroup.email}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-[#78716C]">
                          Última: {userGroup.ultimaConsulta}
                          {userGroup.recomendacionesAceptadas > 0
                            ? ` · ${userGroup.recomendacionesAceptadas} compradas`
                            : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Filtered Consultations Feed */}
            <section className="space-y-4 lg:col-span-8" aria-label="Detalle de consultas por usuario">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                    aria-hidden="true"
                  />
                  <label htmlFor="admin-ai-history-search" className="sr-only">
                    Buscar consultas de usuarios
                  </label>
                  <input
                    id="admin-ai-history-search"
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Buscar por consulta, usuario, correo o artículo..."
                    className="w-full rounded-lg border border-[#D6D3CD] bg-white py-2 pl-9 pr-3 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#1B4332] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={filteredHistory.length === 0}
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    disabled={filteredHistory.length === 0}
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    JSON
                  </button>
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="rounded-xl border border-[#E7E5E0] bg-white px-6 py-12 text-center">
                  <p className="text-sm font-medium text-[#141413]">
                    No hay consultas que coincidan con el filtro actual
                  </p>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Probá seleccionar &ldquo;Todos los usuarios&rdquo; o limpiar la búsqueda.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredHistory.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-[#E7E5E0] bg-white p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-medium text-[#57534E]">
                            #{item.id}
                          </span>
                          <span className="font-semibold text-[#141413]">
                            {item.cliente_nombre?.trim() || 'Consulta sin perfil'}
                          </span>
                          {item.cliente_email && (
                            <span className="text-[#57534E]">({item.cliente_email})</span>
                          )}
                        </div>
                        <span className="font-mono text-xs text-[#78716C]">
                          {item.creado_en}
                        </span>
                      </div>

                      <div>
                        <p className="text-sm font-medium text-[#141413]">
                          &ldquo;{item.prompt_usuario}&rdquo;
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#1B4332]">
                          Intención: {item.intencion_detectada}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                          {item.respuesta_resumen}
                        </p>
                      </div>

                      {item.recomendaciones.length > 0 && (
                        <div className="space-y-1.5 border-t border-[#E7E5E0] pt-3">
                          <p className="text-[11px] font-medium text-[#57534E]">
                            Artículos recomendados
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {item.recomendaciones.map((rec) => (
                              <div
                                key={rec.libro_id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-2 text-xs"
                              >
                                <span className="truncate font-medium text-[#141413]">
                                  {rec.libro?.titulo ?? `Artículo #${rec.libro_id}`}
                                  {rec.libro ? ` (${formatCurrency(rec.libro.precio)})` : ''}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-[#1B4332] shrink-0">
                                  {rec.puntaje_relevancia}%
                                  {rec.aceptada_en_carrito ? ' · Comprado' : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

