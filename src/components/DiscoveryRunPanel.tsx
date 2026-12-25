import { useState } from 'react';
import type { DiscardReason, DiscoveryRunDetail, DiscoveryStats } from '../api/discovery';
import { approveDropiSupplier } from '../api/suppliers';
import type { TrustLevel } from '../api/suppliers';
import { getErrorMessage } from '../api/client';
import TrustBadge from './TrustBadge';

const REASONS: Array<{ reason: DiscardReason; stat: keyof DiscoveryStats; label: string }> = [
  { reason: 'NO_STOCK', stat: 'noStock', label: 'Stock insuficiente' },
  { reason: 'NO_IMAGE', stat: 'noImage', label: 'Sin imagen' },
  { reason: 'INVALID_PRICE', stat: 'invalidPrice', label: 'Precio inválido' },
  { reason: 'CATEGORY_NOT_ALLOWED', stat: 'categoryNotAllowed', label: 'Categoría no permitida' },
  { reason: 'SUPPLIER_NOT_TRUSTED', stat: 'supplierNotTrusted', label: 'Proveedor sin aprobar' },
  { reason: 'DUPLICATE_ID', stat: 'dupId', label: 'Ya está en el catálogo' },
  { reason: 'DUPLICATE_NAME', stat: 'dupName', label: 'Nombre repetido' },
  { reason: 'DUPLICATE_IMAGE', stat: 'dupImage', label: 'Imagen repetida' },
  { reason: 'DETAIL_UNAVAILABLE', stat: 'detailUnavailable', label: 'Detalle no disponible' },
];

const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

function pendingSuppliers(run: DiscoveryRunDetail) {
  const byId = new Map<number, { id: number; trustLevel: TrustLevel; products: number }>();
  for (const item of run.discardedJson) {
    if (item.reason !== 'SUPPLIER_NOT_TRUSTED' || !item.supplierId) continue;
    const entry = byId.get(item.supplierId) ?? {
      id: item.supplierId,
      trustLevel: item.trustLevel ?? 'UNKNOWN',
      products: 0,
    };
    entry.products++;
    byId.set(item.supplierId, entry);
  }
  return [...byId.values()].sort((a, b) => b.products - a.products);
}

/** Funnel and results of one sweep. */
export default function DiscoveryRunPanel({ run }: { run: DiscoveryRunDetail }) {
  const [approved, setApproved] = useState<number[]>([]);
  const [approving, setApproving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stats = run.statsJson;
  const suppliers = pendingSuppliers(run);

  async function handleApprove(id: number, trustLevel: TrustLevel) {
    setApproving(id);
    setError(null);
    try {
      await approveDropiSupplier(id, trustLevel);
      setApproved((prev) => [...prev, id]);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo aprobar el proveedor.'));
    } finally {
      setApproving(null);
    }
  }

  return (
    <section
      aria-label="Resultado del barrido"
      className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
        <h2 className="text-lg font-semibold text-slate-900">
          {run.status === 'RUNNING'
            ? 'Barrido en curso…'
            : run.status === 'FAILED'
              ? 'Barrido fallido'
              : 'Resultado del barrido'}
        </h2>
        <span>Fuente: {run.source === 'API' ? 'API de Dropi' : 'MCP de Dropi'}</span>
        <span>
          Posición {run.offsetUsed} → {run.status === 'COMPLETED' ? run.nextOffset : '…'}
        </span>
      </div>

      {run.error && (
        <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {run.error}
        </p>
      )}
      {stats.fallbackReason && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Se usó el MCP porque la API no estaba disponible: {stats.fallbackReason}
        </p>
      )}
      {stats.overlapCount > 0 && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {stats.overlapCount} productos ya se habían visto en el barrido anterior.
          Dropi pudo cambiar el orden del catálogo.
        </p>
      )}

      <dl className="mb-4 max-w-md divide-y divide-slate-100 text-sm">
        <div className="flex justify-between py-1.5 font-medium text-slate-900">
          <dt>Encontrados</dt>
          <dd>{stats.found}</dd>
        </div>
        {REASONS.map(({ stat, label }) => (
          <div key={stat} className="flex justify-between py-1.5 text-slate-600">
            <dt>{label}</dt>
            <dd>{stats[stat] ? `−${String(stats[stat])}` : 0}</dd>
          </div>
        ))}
        {stats.unreadable > 0 && (
          <div className="flex justify-between py-1.5 text-slate-600">
            <dt>Datos ilegibles</dt>
            <dd>−{stats.unreadable}</dd>
          </div>
        )}
        <div className="flex justify-between py-1.5 font-semibold text-green-800">
          <dt>Importados</dt>
          <dd>{run.status === 'RUNNING' ? 'al terminar' : stats.imported}</dd>
        </div>
      </dl>

      {stats.importedWithoutHash > 0 && (
        <p className="mb-4 text-sm text-slate-600">
          {stats.importedWithoutHash} se importaron sin comparar su imagen porque
          no se pudo leer.
        </p>
      )}
      {run.status === 'COMPLETED' && stats.reachedEnd && (
        <p className="mb-4 text-sm text-slate-600">
          Se llegó al final del catálogo. El próximo barrido empieza desde el principio.
        </p>
      )}

      {suppliers.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900">
            Proveedores sin aprobar
          </h3>
          <p className="mb-2 text-sm text-slate-600">
            Tras aprobarlos, usa «Desde el principio» para volver a ver sus productos.
          </p>
          {error && (
            <p role="alert" className="mb-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm">
            {suppliers.map((supplier) => (
              <li key={supplier.id} className="flex items-center gap-3 py-2">
                <span className="text-slate-900">Proveedor {supplier.id}</span>
                <TrustBadge level={supplier.trustLevel} />
                <span className="text-slate-500">
                  {supplier.products} {supplier.products === 1 ? 'producto' : 'productos'}
                </span>
                <button
                  type="button"
                  disabled={approving !== null || approved.includes(supplier.id)}
                  onClick={() => void handleApprove(supplier.id, supplier.trustLevel)}
                  className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  {approved.includes(supplier.id) ? 'Aprobado' : 'Aprobar'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {run.products.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Productos importados</h3>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {run.products.map((product) => (
              <li key={product.id} className="flex gap-3 rounded-md border border-slate-200 p-2 text-sm">
                {product.referenceImageUrl && (
                  <img
                    src={product.referenceImageUrl}
                    alt=""
                    loading="lazy"
                    className="h-16 w-16 flex-none rounded object-cover"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900" title={product.name}>
                    {product.name}
                  </p>
                  <p className="text-slate-600">
                    {cop.format(Number(product.supplierPrice))} · {Number(product.stockQuantity)} uds.
                  </p>
                  <p className="truncate text-slate-500">{product.supplier.name}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {run.discardedJson.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-slate-700">
            Ver descartados ({run.discardedJson.length})
          </summary>
          <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto text-sm">
            {run.discardedJson.map((item, index) => (
              <li key={`${item.dropiId}-${index}`} className="flex justify-between gap-4 py-1.5">
                <span className="min-w-0 truncate text-slate-700">{item.name}</span>
                <span className="flex-none text-slate-500">
                  {REASONS.find(({ reason }) => reason === item.reason)?.label}
                  {item.matchedWith && `: ${item.matchedWith.slice(0, 40)}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
