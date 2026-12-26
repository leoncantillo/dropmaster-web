import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import { getPreparationConfig, updatePreparationConfig } from '../api/preparation';

/** WhatsApp number written in every listing. */
export default function WhatsappForm() {
  const [number, setNumber] = useState('');
  const [working, setWorking] = useState(true);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getPreparationConfig()
      .then((config) => {
        if (!cancelled) setNumber(config.whatsappNumber ?? '');
      })
      .catch((err) => {
        if (!cancelled) setMessage({ ok: false, text: getErrorMessage(err, 'No se pudo consultar el número.') });
      })
      .finally(() => {
        if (!cancelled) setWorking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    try {
      const saved = await updatePreparationConfig(number.trim() || null);
      setNumber(saved.whatsappNumber ?? '');
      setMessage({ ok: true, text: 'Número guardado.' });
    } catch (err) {
      setMessage({ ok: false, text: getErrorMessage(err, 'No se pudo guardar el número.') });
    }
    setWorking(false);
  }

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-medium text-slate-800">WhatsApp de los anuncios</h2>
      <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <label htmlFor="whatsapp" className="mb-1 block text-sm font-medium text-slate-700">
          Número que verán los compradores
        </label>
        <div className="flex gap-2">
          <input
            id="whatsapp"
            type="tel"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="300 123 4567"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <button
            type="submit"
            disabled={working}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
          >
            Guardar
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Si lo cambias, tendrás que actualizar los anuncios ya escritos.
        </p>
        {message && (
          <p role="status" className={`mt-2 text-sm ${message.ok ? 'text-green-700' : 'text-red-700'}`}>
            {message.text}
          </p>
        )}
      </form>
    </section>
  );
}
