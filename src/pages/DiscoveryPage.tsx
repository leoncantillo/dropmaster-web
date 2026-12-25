import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  getDiscoveryRun,
  listDiscoveryRuns,
  startDiscoveryRun,
} from '../api/discovery';
import type { DiscoveryRun, DiscoveryRunDetail } from '../api/discovery';
import { getErrorMessage } from '../api/client';
import DiscoveryConfigForm from '../components/DiscoveryConfigForm';
import DiscoveryRunPanel from '../components/DiscoveryRunPanel';

const POLL_MS = 3000;

const STATUS_LABELS = {
  RUNNING: 'En curso',
  COMPLETED: 'Completado',
  FAILED: 'Fallido',
} as const;

const inputClass =
  'rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';
const headerCellClass =
  'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
const cellClass = 'px-4 py-3 text-sm text-slate-700';

export default function DiscoveryPage() {
  const [runs, setRuns] = useState<DiscoveryRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DiscoveryRunDetail | null>(null);
  const [keywords, setKeywords] = useState('');
  const [category, setCategory] = useState('');
  const [restart, setRestart] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDiscoveryRuns()
      .then((items) => {
        if (cancelled) return;
        setRuns(items);
        setSelectedId((current) => current ?? items[0]?.id ?? null);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'No se pudieron cargar los barridos.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Loads the selected run and, while it is running, keeps polling it.
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    let timer: number | undefined;

    async function load(id: string) {
      let keepPolling = true;
      try {
        const detail = await getDiscoveryRun(id);
        if (cancelled) return;
        setSelected(detail);
        setRuns((prev) => prev.map((run) => (run.id === id ? { ...run, ...detail } : run)));
        setError(null);
        keepPolling = detail.status === 'RUNNING';
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, 'No se pudo consultar el barrido. Reintentando…'));
      }
      if (keepPolling) timer = window.setTimeout(() => void load(id), POLL_MS);
    }

    void load(selectedId);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedId]);

  const running = runs.some((run) => run.status === 'RUNNING');

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStarting(true);
    setError(null);
    try {
      const id = await startDiscoveryRun({
        keywords: keywords.trim() || undefined,
        category: category.trim() || undefined,
        restart,
      });
      setRestart(false);
      setSelected(null);
      setSelectedId(id);
      setRuns(await listDiscoveryRuns());
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo iniciar el barrido.'));
    } finally {
      setStarting(false);
    }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold text-slate-900">Descubrimiento</h1>
      <p className="mb-6 text-sm text-slate-600">
        Recorre el catálogo de Dropi, descarta lo que no pasa los filtros o ya
        tienes, e importa el resto para que lo revises.
      </p>

      <form onSubmit={handleStart} className="mb-6 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          maxLength={80}
          placeholder="Palabra clave (opcional)"
          aria-label="Palabra clave"
          className={inputClass}
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          maxLength={80}
          placeholder="Categoría (opcional)"
          aria-label="Categoría"
          className={inputClass}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={restart}
            onChange={(e) => setRestart(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
          />
          Desde el principio
        </label>
        <button
          type="submit"
          disabled={starting || running}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {running ? 'Barrido en curso…' : 'Ejecutar barrido'}
        </button>
      </form>

      {error && (
        <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <DiscoveryConfigForm />

      {selected && selected.id === selectedId && (
        <DiscoveryRunPanel key={selected.id} run={selected} />
      )}

      <h2 className="mb-2 text-lg font-semibold text-slate-900">Últimos barridos</h2>
      {loading ? (
        <p className="text-slate-500">Cargando barridos…</p>
      ) : runs.length === 0 ? (
        <p className="text-sm text-slate-500">Todavía no hay barridos.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className={headerCellClass}>Fecha</th>
                <th className={headerCellClass}>Búsqueda</th>
                <th className={headerCellClass}>Fuente</th>
                <th className={headerCellClass}>Estado</th>
                <th className={headerCellClass}>Encontrados</th>
                <th className={headerCellClass}>Importados</th>
                <th className={headerCellClass} aria-label="Acciones" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {runs.map((run) => (
                <tr key={run.id} className={run.id === selectedId ? 'bg-slate-50' : undefined}>
                  <td className={cellClass}>{new Date(run.startedAt).toLocaleString('es-CO')}</td>
                  <td className={cellClass}>
                    {[run.filtersJson.keywords, run.filtersJson.category]
                      .filter(Boolean)
                      .join(' · ') || 'Todo el catálogo'}
                  </td>
                  <td className={cellClass}>{run.source}</td>
                  <td className={cellClass}>{STATUS_LABELS[run.status]}</td>
                  <td className={cellClass}>{run.statsJson.found}</td>
                  <td className={cellClass}>{run.statsJson.imported}</td>
                  <td className={`${cellClass} text-right`}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(run.id)}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
