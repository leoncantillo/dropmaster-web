import { useState } from 'react';
import type { MissingDropiProduct } from '../api/products';
import { getErrorMessage } from '../api/client';

interface ResolveMissingProductsModalProps {
  products: MissingDropiProduct[];
  onClose: () => void;
  onDelete: (product: MissingDropiProduct) => Promise<void>;
  onDeactivate: (product: MissingDropiProduct) => Promise<void>;
  onResolveAll: (action: 'delete' | 'deactivate') => Promise<void>;
}

type PendingAction = string | 'delete-all' | 'deactivate-all' | null;

export default function ResolveMissingProductsModal({
  products,
  onClose,
  onDelete,
  onDeactivate,
  onResolveAll,
}: ResolveMissingProductsModalProps) {
  const [pending, setPending] = useState<PendingAction>(null);
  const [error, setError] = useState<string | null>(null);

  const isMultiple = products.length > 1;
  const busy = pending !== null;

  async function runAction(actionId: string, fn: () => Promise<void>, fallback: string) {
    setPending(actionId);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(getErrorMessage(err, fallback));
    } finally {
      setPending(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-3 text-lg font-semibold text-slate-900">
          {isMultiple
            ? `${products.length} productos no existen en Dropi`
            : 'Este producto no existe en Dropi'}
        </h2>

        <p className="text-sm text-slate-600">
          {isMultiple
            ? 'Estos productos han sido eliminados o movidos de lugar en Dropi. Puedes eliminarlos del catálogo o desactivarlos para conservarlos ocultos.'
            : 'Este producto ha sido eliminado o movido de lugar en Dropi. ¿Deseas eliminarlo del catálogo o desactivarlo para conservarlo oculto?'}
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-2">
          {products.map((product) => (
            <div
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {product.name}
                </p>
                <p className="text-xs text-slate-500">Dropi ID: {product.dropiId}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      `deactivate-${product.id}`,
                      () => onDeactivate(product),
                      'No se pudo desactivar el producto.'
                    )
                  }
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending === `deactivate-${product.id}` ? 'Desactivando…' : 'Desactivar'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      `delete-${product.id}`,
                      () => onDelete(product),
                      'No se pudo eliminar el producto.'
                    )
                  }
                  className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending === `delete-${product.id}` ? 'Eliminando…' : 'Eliminar'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          {isMultiple && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    'deactivate-all',
                    () => onResolveAll('deactivate'),
                    'No se pudieron desactivar los productos.'
                  )
                }
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending === 'deactivate-all' ? 'Desactivando…' : 'Desactivar todos'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    'delete-all',
                    () => onResolveAll('delete'),
                    'No se pudieron eliminar los productos.'
                  )
                }
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending === 'delete-all' ? 'Eliminando…' : 'Eliminar todos'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
