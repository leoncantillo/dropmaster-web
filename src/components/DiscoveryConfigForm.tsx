import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getDiscoveryConfig, updateDiscoveryConfig } from '../api/discovery';
import type { DiscoveryConfig } from '../api/discovery';
import type { TrustLevel } from '../api/suppliers';
import { getErrorMessage } from '../api/client';

const inputClass =
  'w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';

const LEVELS: Array<{ value: TrustLevel; label: string }> = [
  { value: 'VERIFICADO', label: 'Verificado' },
  { value: 'PREMIUM', label: 'Premium' },
  { value: 'PREMIUM_EXCLUSIVO', label: 'Premium exclusivo' },
];

const NUMBERS = [
  { key: 'minimumStock', label: 'Stock mínimo', min: 0, max: 1_000_000 },
  { key: 'maxPagesPerRun', label: 'Páginas por barrido', min: 1, max: 50 },
  { key: 'maxImportsPerRun', label: 'Máximo a importar', min: 1, max: 100 },
] as const;

/** Filters applied by every sweep. */
export default function DiscoveryConfigForm() {
  const [config, setConfig] = useState<DiscoveryConfig | null>(null);
  const [categories, setCategories] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDiscoveryConfig()
      .then((value) => {
        if (cancelled) return;
        setConfig(value);
        setCategories(value.allowedCategories.join(', '));
      })
      .catch((err) => {
        if (!cancelled) {
          setMessage({
            text: getErrorMessage(err, 'No se pudieron cargar los filtros.'),
            isError: true,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config) return;
    setSaving(true);
    setMessage(null);
    try {
      const saved = await updateDiscoveryConfig({
        ...config,
        allowedCategories: categories
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      });
      setConfig(saved);
      setCategories(saved.allowedCategories.join(', '));
      setMessage({ text: 'Filtros guardados.', isError: false });
    } catch (err) {
      setMessage({
        text: getErrorMessage(err, 'No se pudieron guardar los filtros.'),
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  }

  function toggleLevel(level: TrustLevel) {
    setConfig((prev) =>
      prev && {
        ...prev,
        allowedTrustLevels: prev.allowedTrustLevels.includes(level)
          ? prev.allowedTrustLevels.filter((item) => item !== level)
          : [...prev.allowedTrustLevels, level],
      }
    );
  }

  return (
    <details className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-medium text-slate-900">
        Filtros del barrido
      </summary>
      {message && (
        <p
          role="status"
          className={`mt-3 text-sm ${message.isError ? 'text-red-700' : 'text-green-700'}`}
        >
          {message.text}
        </p>
      )}
      {config && (
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {NUMBERS.map(({ key, label, min, max }) => (
              <label key={key} className="text-sm font-medium text-slate-700">
                {label}
                <input
                  type="number"
                  required
                  min={min}
                  max={max}
                  value={Number.isNaN(config[key]) ? '' : config[key]}
                  onChange={(e) =>
                    setConfig({ ...config, [key]: e.target.valueAsNumber })
                  }
                  className={`mt-1 ${inputClass}`}
                />
              </label>
            ))}
          </div>
          <label className="text-sm font-medium text-slate-700">
            Categorías permitidas{' '}
            <span className="text-slate-400">
              (separadas por comas; vacío = todas)
            </span>
            <input
              type="text"
              value={categories}
              onChange={(e) => setCategories(e.target.value)}
              className={`mt-1 ${inputClass}`}
            />
          </label>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-slate-700">
              Aceptar sin aprobar cada proveedor
            </legend>
            <div className="flex flex-wrap gap-4">
              {LEVELS.map(({ value, label }) => (
                <label key={value} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={config.allowedTrustLevels.includes(value)}
                    onChange={() => toggleLevel(value)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Sin marcar ninguna, solo se importa de proveedores aprobados.
            </p>
          </fieldset>
          <div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
            >
              {saving ? 'Guardando…' : 'Guardar filtros'}
            </button>
          </div>
        </form>
      )}
    </details>
  );
}
