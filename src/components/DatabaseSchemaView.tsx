import { useMemo, useState } from 'react';
import { Check, Copy, Database } from 'lucide-react';
import { SCHEMA_TABLES } from '../data/schemaSpec';
import type { SchemaTableSpec, TableRowCounts } from '../types/bookstore';
import { buildSchemaStats, generateSqlDdl } from '../utils/bookstoreLogic';
import { TablePagination, useTablePagination } from './TablePagination';

interface DatabaseSchemaViewProps {
  counts: TableRowCounts | null;
}

export function DatabaseSchemaView({ counts }: DatabaseSchemaViewProps) {
  const [domainFilter, setDomainFilter] = useState<'Todas' | 'Catálogo' | 'Transacciones' | 'Acceso' | 'Capa IA'>('Todas');
  const [selectedTableName, setSelectedTableName] = useState<string>('libros');
  const [copiedSql, setCopiedSql] = useState(false);

  const visibleTables = useMemo(() => {
    if (domainFilter === 'Todas') return SCHEMA_TABLES;
    return SCHEMA_TABLES.filter((t) => t.domain === domainFilter);
  }, [domainFilter]);

  const selectedTable: SchemaTableSpec =
    SCHEMA_TABLES.find((t) => t.name === selectedTableName) ?? SCHEMA_TABLES[0];
  const columnsPagination = useTablePagination(selectedTable.columns, 10);

  const stats = useMemo(() => buildSchemaStats(SCHEMA_TABLES, counts), [counts]);
  const fullSqlDdl = useMemo(() => generateSqlDdl(SCHEMA_TABLES), []);

  function getRowCount(tableName: string): number {
    if (!counts) return 0;
    return counts[tableName as keyof TableRowCounts] ?? 0;
  }

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(fullSqlDdl);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  return (
    <div className="space-y-10">
      <header className="border-b border-[#E7E5E0] pb-6">
        <p className="text-xs font-medium text-[#57534E]">
          Modelo Relacional Normalizado (3FN) · SQLite en Producción Local / Portátil a PostgreSQL o MySQL
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#141413]">
          Esquema de Base de Datos y Guía para Defensa Oral
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#57534E]">
          Estructura dividida en cuatro dominios claros: Catálogo Editorial, Transacciones Comerciales, Control de Acceso y Capa de Trazabilidad IA. Hacé clic en cualquier tabla para inspeccionar columnas, claves foráneas, cardinalidades y argumentos clave para tu presentación.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#57534E]">Tablas totales</p>
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
              {stats.totalTables}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#57534E]">Columnas totales</p>
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
              {stats.totalColumns}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#57534E]">Claves foráneas (FK)</p>
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
              {stats.totalForeignKeys}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#57534E]">Registros activos en BD</p>
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#1B4332]">
              {stats.totalRows}
            </p>
          </div>
        </div>
      </header>

      {/* Domain Filter + Visual ER Architecture */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-[#141413]">
            Mapa de Entidades y Relaciones
          </h2>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFECE5] p-1" role="group" aria-label="Filtrar tablas por dominio">
            {(['Todas', 'Catálogo', 'Transacciones', 'Acceso', 'Capa IA'] as const).map((domain) => (
              <button
                key={domain}
                type="button"
                onClick={() => setDomainFilter(domain)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  domainFilter === domain
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#57534E] hover:text-[#141413]'
                }`}
              >
                {domain}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {visibleTables.map((table) => {
            const isSelected = table.name === selectedTable.name;
            const fkCount = table.columns.filter((c) => c.isForeignKey).length;
            return (
              <button
                key={table.name}
                type="button"
                onClick={() => setSelectedTableName(table.name)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-[#1B4332] bg-[#F2F6F3]'
                    : 'border-[#E7E5E0] bg-white hover:border-[#C7C3BA]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#57534E]">
                    <span>{table.domain}</span>
                    <span className="font-mono tabular-nums">
                      {getRowCount(table.name)} {getRowCount(table.name) === 1 ? 'fila' : 'filas'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-base font-medium text-[#141413]">
                    {table.name}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#57534E]">
                    {table.summary}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E7E5E0] pt-2.5 font-mono text-[11px] text-[#57534E] tabular-nums">
                  <span>{table.columns.length} campos</span>
                  <span>{fkCount} FK</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Detailed Table Inspector + Oral Defense Guide */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E7E5E0] bg-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-4">
            <div className="flex items-center gap-2.5">
              <Database className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
              <h2 className="font-mono text-xl font-medium text-[#141413]">
                {selectedTable.name}
              </h2>
            </div>
            <span className="text-xs text-[#57534E]">
              {selectedTable.domain} ·{' '}
              <span className="font-mono tabular-nums">
                {getRowCount(selectedTable.name)}{' '}
                {getRowCount(selectedTable.name) === 1 ? 'registro' : 'registros'}
              </span>
            </span>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#292524]">
            {selectedTable.summary}
          </p>

          <div className="mt-5 overflow-hidden rounded-lg border border-[#E7E5E0]">
            <div className="overflow-x-auto px-3">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-[#57534E]">
                  <th className="py-2 pr-3 font-medium">Campo</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 pr-3 font-medium">Clave / Restricción</th>
                  <th className="py-2 font-medium">Propósito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0]">
                {columnsPagination.items.map((col) => (
                  <tr key={col.name}>
                    <td className="py-2.5 pr-3 font-mono font-medium text-[#141413]">
                      {col.name}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#57534E]">{col.sqlType}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#1B4332]">
                      {col.isPrimaryKey
                        ? 'PK'
                        : col.isForeignKey
                          ? `FK → ${col.references}`
                          : col.unique
                            ? 'UNIQUE'
                            : col.nullable
                              ? 'NULLABLE'
                              : 'NOT NULL'}
                    </td>
                    <td className="py-2.5 text-[#292524]">{col.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <TablePagination
              totalItems={columnsPagination.totalItems}
              startItem={columnsPagination.startItem}
              endItem={columnsPagination.endItem}
              currentPage={columnsPagination.currentPage}
              totalPages={columnsPagination.totalPages}
              pageSize={columnsPagination.pageSize}
              onPageChange={columnsPagination.setPage}
              onPageSizeChange={columnsPagination.setPageSize}
              itemLabel="campos"
            />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Cómo explicarlo en tu presentación oral
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[#292524]">
              {selectedTable.oralDefenseTip}
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#141413]">
              Relaciones de <span className="font-mono text-base">{selectedTable.name}</span>
            </h3>
            <ul className="mt-3 divide-y divide-[#E7E5E0] text-sm">
              {selectedTable.relations.map((rel) => (
                <li key={`${rel.targetTable}-${rel.via}`} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTableName(rel.targetTable)}
                      className="font-mono text-xs font-medium text-[#1B4332] hover:underline"
                    >
                      {rel.targetTable} ({rel.cardinality})
                    </button>
                    <span className="font-mono text-[11px] text-[#57534E]">{rel.via}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#57534E]">{rel.explanation}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Copyable SQL DDL Script */}
      <section className="rounded-xl border border-[#E7E5E0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141413]">
              Script DDL Completo (CREATE TABLE)
            </h2>
            <p className="text-xs text-[#57534E]">
              Listo para anexar al documento de tesis o migrar a PostgreSQL / MySQL.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
          >
            {copiedSql ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#1B4332]" aria-hidden="true" />
                SQL copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copiar DDL SQL
              </>
            )}
          </button>
        </div>

        <pre className="mt-4 max-h-80 overflow-auto rounded-lg bg-[#141413] p-4 font-mono text-xs leading-relaxed text-[#E7E5E0]">
          {fullSqlDdl}
        </pre>
      </section>
    </div>
  );
}
