import { ArrowRight } from 'lucide-react';
import type { ActiveView } from '../types/bookstore';
import { TablePagination, useTablePagination } from './TablePagination';

interface ThesisArchitectureViewProps {
  onNavigate: (view: ActiveView) => void;
}

const DB_CHANGE_ROWS = [
  {
    objeto: 'libros',
    cambio: '+ etiquetas_ia, + audiencia_objetivo',
    justificacion: 'Enriquece el contexto semántico sin re-analizar textos extensos.',
  },
  {
    objeto: 'consultas_ia',
    cambio: 'Nueva tabla de auditoría',
    justificacion: 'Registra prompt, modelo, intención detectada y latencia en ms.',
  },
  {
    objeto: 'recomendaciones_ia',
    cambio: 'Nueva tabla 1:N vinculada a libros',
    justificacion: 'Desglosa puntaje, justificación y bandera aceptada_en_carrito.',
  },
  {
    objeto: 'ventas',
    cambio: '+ consulta_ia_id (FK nullable)',
    justificacion: 'Mide directamente qué porcentaje de ventas fue asistido por IA.',
  },
];

export function ThesisArchitectureView({ onNavigate }: ThesisArchitectureViewProps) {
  const dbChangesPagination = useTablePagination(DB_CHANGE_ROWS, 10);

  return (
    <div className="space-y-12">
      <header className="border-b border-[#E7E5E0] pb-6">
        <p className="text-xs font-medium text-[#57534E]">
          Documentación técnica y argumentación académica · Librería Folio Sur
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#141413]">
          Arquitectura de Integración IA y Valor para la Tesis
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#57534E]">
          Síntesis estructurada de los cambios realizados en el backend, las extensiones del esquema de base de datos y el aporte diferencial que justifica el uso de un modelo LLM frente a un CRUD tradicional de librería.
        </p>
      </header>

      {/* Endpoint Flow */}
      <section className="space-y-5">
        <h2 className="font-display text-2xl font-semibold text-[#141413]">
          01. Flujo del Endpoint <span className="font-mono text-xl">POST /api/ai/recommend</span>
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          {[
            {
              step: 'Paso 1',
              title: 'Captura del lector',
              body: 'El frontend envía la consulta en lenguaje natural y el cliente_id opcional sin exponer claves API en el navegador.',
            },
            {
              step: 'Paso 2',
              title: 'Contexto SQL real',
              body: 'Express consulta libros JOIN autores JOIN categorias para inyectar solo inventario real, precios y etiquetas_ia vigentes.',
            },
            {
              step: 'Paso 3',
              title: 'Inferencia Gemini',
              body: 'El servidor invoca gemini-4-hydrogen con responseSchema JSON estricto para garantizar libro_id válidos.',
            },
            {
              step: 'Paso 4',
              title: 'Trazabilidad en BD',
              body: 'En transacción atómica se inserta la sesión en consultas_ia y cada sugerencia en recomendaciones_ia.',
            },
            {
              step: 'Paso 5',
              title: 'Atribución de venta',
              body: 'Si el usuario compra un libro sugerido, ventas.consulta_ia_id y aceptada_en_carrito registran la conversión.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-[#E7E5E0] bg-white p-4">
              <p className="font-mono text-xs font-medium text-[#1B4332]">{item.step}</p>
              <h3 className="mt-1.5 font-display text-base font-semibold text-[#141413]">
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57534E]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Backend & Database Changes */}
      <section className="grid grid-cols-1 gap-8 border-t border-[#E7E5E0] pt-10 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            02. Cambios en el Backend (Express + SDK @google/genai)
          </h2>
          <div className="space-y-3 text-sm leading-relaxed text-[#292524]">
            <p>
              <strong className="font-semibold text-[#141413]">Proxy seguro en servidor:</strong>{' '}
              Toda invocación al modelo <span className="font-mono text-xs">gemini-4-hydrogen</span> vive en{' '}
              <span className="font-mono text-xs">server/ai.ts</span> utilizando{' '}
              <span className="font-mono text-xs">process.env.GEMINI_API_KEY</span>. El cliente React nunca importa el SDK ni conoce credenciales.
            </p>
            <p>
              <strong className="font-semibold text-[#141413]">Salidas estructuradas (JSON Schema):</strong>{' '}
              Se restringe la respuesta con <span className="font-mono text-xs">responseMimeType: &quot;application/json&quot;</span> y{' '}
              <span className="font-mono text-xs">responseSchema</span>, eliminando errores de parseo y validando que cada{' '}
              <span className="font-mono text-xs">libro_id</span> exista realmente en SQLite (mitigación de alucinaciones).
            </p>
            <p>
              <strong className="font-semibold text-[#141413]">Segundo endpoint catalogador:</strong>{' '}
              <span className="font-mono text-xs">POST /api/ai/enrich-book</span> asiste al librero durante el alta de stock generando{' '}
              <span className="font-mono text-xs">etiquetas_ia</span>, audiencia objetivo y sinopsis curada.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            03. Cambios en la Base de Datos
          </h2>
          <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white">
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-[#57534E]">
                  <th className="px-4 py-3 font-medium">Objeto SQL</th>
                  <th className="px-4 py-3 font-medium">Cambio aplicado</th>
                  <th className="px-4 py-3 font-medium">Justificación técnica</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0]">
                {dbChangesPagination.items.map((row) => (
                  <tr key={row.objeto}>
                    <td className="px-4 py-3 font-mono font-medium text-[#141413]">{row.objeto}</td>
                    <td className="px-4 py-3 text-[#292524]">{row.cambio}</td>
                    <td className="px-4 py-3 text-[#57534E]">{row.justificacion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <TablePagination
              totalItems={dbChangesPagination.totalItems}
              startItem={dbChangesPagination.startItem}
              endItem={dbChangesPagination.endItem}
              currentPage={dbChangesPagination.currentPage}
              totalPages={dbChangesPagination.totalPages}
              pageSize={dbChangesPagination.pageSize}
              onPageChange={dbChangesPagination.setPage}
              onPageSizeChange={dbChangesPagination.setPageSize}
              itemLabel="cambios"
            />
          </div>
        </div>
      </section>

      {/* Thesis Academic Value */}
      <section className="space-y-6 border-t border-[#E7E5E0] pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            04. Aporte de Valor para la Defensa de Tesis
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326]"
          >
            Probar Recomendador en Vivo
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Supera las búsquedas rígidas por palabras clave
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              Un filtro SQL con <span className="font-mono text-xs">LIKE &apos;%término%&apos;</span> falla cuando el cliente describe una necesidad compleja (ej. &quot;regalo tranquilo sobre naturaleza&quot;). El endpoint semántico traduce esa intención a títulos concretos del catálogo aunque esas palabras exactas no figuren en el título.
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Resuelve el problema de arranque en frío (Cold-Start)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              Los sistemas de filtrado colaborativo necesitan miles de compras previas. Al combinar los metadatos semánticos de <span className="font-mono text-xs">libros</span> con la capacidad de razonamiento del LLM, la librería ofrece recomendaciones precisas desde el primer día de operación.
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Medición empírica y KPIs reales para el jurado
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              Gracias a <span className="font-mono text-xs">consultas_ia</span>, <span className="font-mono text-xs">recomendaciones_ia</span> y <span className="font-mono text-xs">ventas.consulta_ia_id</span>, el proyecto no solo muestra una interfaz con IA: permite demostrar con consultas SQL reales la latencia media, la tasa de aceptación y el impacto directo en facturación.
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Gobernanza contra alucinaciones (Grounding sobre SQLite)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              La IA nunca responde libremente desde memoria paramétrica: recibe el subconjunto actualizado de libros con stock y se valida en backend que cada <span className="font-mono text-xs">libro_id</span> pertenezca a la tabla <span className="font-mono text-xs">libros</span> antes de persistirlo por clave foránea.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
