import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { getFunnel, listProductsByStatus, rejectProduct, selectProduct } from '../api/preparation';
import type { Funnel } from '../api/preparation';
import type { LifecycleStatus, Product } from '../api/products';
import { buildDropiProductUrl } from '../utils/dropi';
import { formatCOP } from '../utils/format';
import { LIFECYCLE } from '../utils/lifecycle';

const STAGES: Array<{ status: LifecycleStatus; label: string; empty: string }> = [
  {
    status: 'DISCOVERED',
    label: 'Por revisar',
    empty: 'No hay productos por revisar. Lanza un barrido en Descubrimiento para encontrar candidatos.',
  },
  { status: 'SELECTED', label: 'Seleccionados', empty: 'No hay productos seleccionados sin preparar.' },
  { status: 'PREPARING', label: 'En preparación', empty: 'No hay productos en preparación.' },
  { status: 'READY', label: 'Listos', empty: 'Todavía no hay productos listos para publicar.' },
  { status: 'FAILED', label: 'Con error', empty: 'No hay productos con error.' },
  { status: 'REJECTED', label: 'Rechazados', empty: 'No has rechazado productos.' },
];

const primaryButton =
  'rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60';
const secondaryButton =
  'rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';

interface CardProps {
  product: Product;
  onSelect: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

function ProductCard({ product, onSelect, onReject }: CardProps) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [working, setWorking] = useState(false);
  const status = product.lifecycleStatus;
  const { pricing } = product;

  async function run(action: () => Promise<void>) {
    setWorking(true);
    await action();
    setWorking(false);
  }

  function handleReject(event: FormEvent) {
    event.preventDefault();
    void run(() => onReject(reason.trim()));
  }

  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex h-44 items-center justify-center bg-slate-50">
        {product.imageUrls[0] ? (
          <img src={product.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-contain" />
        ) : (
          <span className="text-sm text-slate-400">Sin foto</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="font-medium text-slate-900">{product.name}</h2>
          <p className="text-xs text-slate-500">
            {product.supplier?.name ?? 'Sin proveedor'} · {product.stockQuantity} unidades
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Costo</dt>
            <dd className="text-slate-900">{formatCOP(pricing.supplierPrice)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Precio de venta</dt>
            <dd className="font-semibold text-slate-900">{formatCOP(pricing.suggestedSalePrice)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Ganancia bruta</dt>
            <dd className="text-slate-900">{formatCOP(pricing.calculatedProfit)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Sugerido por Dropi</dt>
            <dd className="text-slate-900">
              {product.suggestedPrice === null ? 'Sin dato' : formatCOP(product.suggestedPrice)}
            </dd>
          </div>
        </dl>
        {pricing.aboveSuggested && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Tu precio supera el sugerido por Dropi.
          </p>
        )}
        {product.dropiId && (
          <a
            href={buildDropiProductUrl(product.dropiId, product.name)}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-blue-700 hover:underline"
          >
            Ver en Dropi
          </a>
        )}

        <div className="mt-auto pt-1">
          {rejecting ? (
            <form onSubmit={handleReject}>
              <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor={`reason-${product.id}`}>
                ¿Por qué lo rechazas?
              </label>
              <input
                id={`reason-${product.id}`}
                autoFocus
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mb-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mb-2 text-xs text-slate-500">Un producto rechazado no se puede recuperar.</p>
              <div className="flex gap-2">
                <button type="submit" disabled={working || !reason.trim()} className={primaryButton}>
                  Rechazar
                </button>
                <button type="button" onClick={() => setRejecting(false)} className={secondaryButton}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {status === 'DISCOVERED' && (
                <button type="button" disabled={working} onClick={() => void run(onSelect)} className={primaryButton}>
                  Seleccionar
                </button>
              )}
              {status !== 'DISCOVERED' && status !== 'REJECTED' && (
                <Link to={`/products/${product.id}/preparation`} className={primaryButton}>
                  {status === 'READY' ? 'Ver' : 'Preparar'}
                </Link>
              )}
              {(status === 'DISCOVERED' || status === 'SELECTED') && (
                <button type="button" disabled={working} onClick={() => setRejecting(true)} className={secondaryButton}>
                  Rechazar
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export default function ShortlistPage() {
  const [params, setParams] = useSearchParams();
  const stage = STAGES.find((item) => item.status === params.get('stage')) ?? STAGES[0];
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [loaded, setLoaded] = useState<{ status: LifecycleStatus; products: Product[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getFunnel(), listProductsByStatus([stage.status])])
      .then(([counts, products]) => {
        if (cancelled) return;
        setFunnel(counts);
        setLoaded({ status: stage.status, products });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'No se pudieron cargar los productos.'));
      });
    return () => {
      cancelled = true;
    };
  }, [stage.status, reload]);

  async function change(action: () => Promise<Product>) {
    setError(null);
    setNotice(null);
    try {
      const product = await action();
      setNotice(`«${product.name}» pasó a ${LIFECYCLE[product.lifecycleStatus].label.toLowerCase()}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cambiar el producto.'));
    }
    setReload((value) => value + 1);
  }

  const products = loaded?.status === stage.status ? loaded.products : null;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Selección</h1>

      <nav aria-label="Etapas" className="mb-6 flex flex-wrap gap-2">
        {STAGES.map((item) => (
          <button
            key={item.status}
            type="button"
            aria-current={item.status === stage.status ? 'page' : undefined}
            onClick={() => {
              setNotice(null);
              setError(null);
              setParams({ stage: item.status });
            }}
            className={`rounded-md border px-4 py-2 text-sm font-medium ${
              item.status === stage.status
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label} <span className="tabular-nums opacity-70">{funnel?.[item.status] ?? '–'}</span>
          </button>
        ))}
      </nav>

      <div aria-live="polite">
        {error && (
          <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}
        {notice && (
          <p className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</p>
        )}
      </div>

      {!products && !error && <p className="text-slate-500">Cargando productos…</p>}
      {products?.length === 0 && (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">{stage.empty}</p>
      )}
      {products && products.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelect={() => change(() => selectProduct(product.id))}
              onReject={(reason) => change(() => rejectProduct(product.id, reason))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
