import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  deleteIntegrationToken,
  getIntegrationTokenStatus,
  saveIntegrationToken,
} from '../api/discovery';
import type { IntegrationTokenStatus } from '../api/discovery';
import { getErrorMessage } from '../api/client';

/** Dropi integration token, used only to read the catalog. Never shown back. */
export default function IntegrationTokenForm() {
  const [status, setStatus] = useState<IntegrationTokenStatus | null>(null);
  const [token, setToken] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getIntegrationTokenStatus()
      .then((value) => {
        if (!cancelled) setStatus(value);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(getErrorMessage(err, 'No se pudo consultar el token.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(action: () => Promise<IntegrationTokenStatus>) {
    setWorking(true);
    setError(null);
    try {
      setStatus(await action());
      setToken('');
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el cambio.'));
    } finally {
      setWorking(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => saveIntegrationToken(token.trim()));
  }

  return (
    <section className="mt-8">
      <h2 className="mb-2 text-xl font-medium text-slate-800">
        Token de integración (catálogo)
      </h2>
      <p className="mb-4 text-sm text-slate-600">
        El descubrimiento lo usa para leer el catálogo de Dropi. Se guarda
        cifrado y no se vuelve a mostrar. Sin token se usa la conexión de arriba.
      </p>
      {status && (
        <p className="mb-3 text-sm text-slate-700">
          {status.configured && status.updatedAt
            ? `Token guardado el ${new Date(status.updatedAt).toLocaleString('es-CO')}`
            : 'No hay token guardado.'}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <input
          type="password"
          autoComplete="off"
          aria-label="Token de integración"
          placeholder={status?.configured ? 'Pega un token nuevo' : 'Pega el token'}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={working || !token.trim()}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Guardar
        </button>
        {status?.configured && (
          <button
            type="button"
            disabled={working}
            onClick={() => void run(deleteIntegrationToken)}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            Quitar
          </button>
        )}
      </form>
    </section>
  );
}
