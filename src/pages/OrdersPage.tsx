import { useEffect, useState } from 'react';
import { deleteOrder, dispatchOrderToDropi, listOrders, syncOrderFromDropi } from '../api/orders';
import type { Order } from '../api/orders';
import { getErrorMessage } from '../api/client';
import { formatCOP } from '../utils/format';
import NewOrderModal from '../components/NewOrderModal';
import EditOrderModal from '../components/EditOrderModal';
import OrderDetailModal from '../components/OrderDetailModal';

const headerCellClass =
  'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
const cellClass = 'px-4 py-3 text-sm text-slate-700';

/** Formats an ISO timestamp as a readable local date and time. */
function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface StatusBadgeProps {
  status: string;
}

function StatusBadge({ status }: StatusBadgeProps) {
  const map: Record<string, { label: string; className: string }> = {
    PENDING_CONFIRMATION: { label: 'Pend. Confirmación', className: 'bg-yellow-100 text-yellow-800' },
    CONFIRMED_DROPI:      { label: 'En Dropi',           className: 'bg-emerald-100 text-emerald-800' },
    PENDING_DROPI:        { label: 'Pendiente Dropi',    className: 'bg-orange-100 text-orange-800' },
    PENDING:              { label: 'Pendiente',           className: 'bg-blue-100 text-blue-800' },
    SHIPPED:              { label: 'Enviado',             className: 'bg-sky-100 text-sky-800' },
    DELIVERED:            { label: 'Entregado',           className: 'bg-green-100 text-green-800' },
    CANCELLED:            { label: 'Cancelado',           className: 'bg-red-100 text-red-700' },
    RETURNED:             { label: 'Devuelto',            className: 'bg-purple-100 text-purple-800' },
    ERROR_DROPI_DISPATCH: { label: 'Error Dropi',        className: 'bg-red-100 text-red-700' },
    DISPATCHING:          { label: 'Enviando a Dropi',   className: 'bg-blue-100 text-blue-800' },
    DISPATCH_UNKNOWN:     { label: 'Sin confirmar',      className: 'bg-amber-100 text-amber-800' },
    LOCAL_ONLY:           { label: 'Solo Local',          className: 'bg-slate-100 text-slate-600' },
  };
  const cfg = map[status] ?? { label: status, className: 'bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-block w-fit text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<Order | null>(null);
  const [viewingDetail, setViewingDetail] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState<Order | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<string | null>(null); // order id being synced
  const [dispatching, setDispatching] = useState<string | null>(null); // order id being dispatched
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      listOrders(search)
        .then((items) => {
          if (!cancelled) setOrders(items);
        })
        .catch(() => {
          if (!cancelled) {
            setError('No se pudieron cargar las órdenes.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, reloadToken]);

  async function handleDelete(order: Order) {
    const label = order.dropiOrderId || order.customerName || order.id.slice(0, 8);
    const confirmed = window.confirm(
      `¿Eliminar la orden ${label}? Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setDeleting(order);
    setDeleteError(null);
    try {
      await deleteOrder(order.id);
      setOrders((prev) => prev.filter((item) => item.id !== order.id));
    } catch (err) {
      setDeleteError(
        getErrorMessage(err, 'No se pudo eliminar la orden. Intenta nuevamente.')
      );
    } finally {
      setDeleting(null);
    }
  }

  async function handleSync(order: Order) {
    setSyncing(order.id);
    setSyncError(null);
    try {
      const updated = await syncOrderFromDropi(order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      // If the detail modal is open for this order, refresh it too
      setViewingDetail((prev) => (prev?.id === updated.id ? updated : prev));
    } catch (err) {
      setSyncError(
        getErrorMessage(err, 'No se pudo sincronizar la orden con Dropi.')
      );
    } finally {
      setSyncing(null);
    }
  }

  /** Returns true if the order has a real Dropi numeric ID and can be synced. */
  function canSync(order: Order): boolean {
    return Boolean(order.dropiOrderId && /^\d+$/.test(order.dropiOrderId));
  }

  /** The order may already exist in Dropi: it has to be checked there before sending it again. */
  function needsCheck(order: Order): boolean {
    return order.status === 'DISPATCH_UNKNOWN' || order.status === 'DISPATCHING';
  }

  /** Returns true if the order is pending dispatch or failed dispatch and can be sent to Dropi. */
  function canDispatch(order: Order): boolean {
    return order.status === 'PENDING_DROPI' || order.status === 'ERROR_DROPI_DISPATCH';
  }

  async function handleDispatch(order: Order) {
    setDispatching(order.id);
    setSyncError(null);
    try {
      const updated = await dispatchOrderToDropi(order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setViewingDetail((prev) => (prev?.id === updated.id ? updated : prev));
    } catch (err) {
      setSyncError(
        getErrorMessage(err, 'No se pudo enviar la orden a Dropi.')
      );
    } finally {
      setDispatching(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Órdenes de Venta</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona, cotiza y despacha pedidos en Dropi con flete incorporado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 shadow-sm"
        >
          + Nueva Orden
        </button>
      </div>

      <div className="mb-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por cliente, destino, ID de Dropi o notas…"
          className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
        />
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadToken((token) => token + 1)}
            className="ml-4 rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      {deleteError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {deleteError}
        </div>
      )}

      {syncError && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-700">
          <span>{syncError}</span>
          <button type="button" onClick={() => setSyncError(null)} className="ml-4 text-orange-600 hover:text-orange-800 font-bold">✕</button>
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Cargando órdenes…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className={headerCellClass}>ID Dropi / Estado</th>
                <th className={headerCellClass}>Cliente / Destino</th>
                <th className={headerCellClass}>Total Venta</th>
                <th className={headerCellClass}>Flete Cobrado</th>
                <th className={headerCellClass}>Transportadora</th>
                <th className={headerCellClass}>Descuento</th>
                <th className={headerCellClass}>Fecha</th>
                <th className={`${headerCellClass} text-right`} aria-label="Acciones">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order) => {
                const totalDisplay = order.totalAmount ?? order.shippingFee;
                return (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className={`${cellClass} font-medium text-slate-900`}>
                      <div className="flex flex-col gap-0.5">
                        <span>{order.dropiOrderId || 'Borrador'}</span>
                        <StatusBadge status={order.status} />
                      </div>
                    </td>
                    <td className={cellClass}>
                      <div className="flex flex-col">
                        <span className="font-medium text-slate-900">
                          {order.customerName || '—'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {order.destinationCity || '—'}
                        </span>
                      </div>
                    </td>
                    <td className={`${cellClass} font-semibold text-slate-900`}>
                      {formatCOP(totalDisplay)}
                    </td>
                    <td className={cellClass}>
                      {formatCOP(order.shippingFee)}
                    </td>
                    <td className={cellClass}>
                      {order.carrierName || '—'}
                    </td>
                    <td className={cellClass}>
                      {order.discountPercentage != null && order.discountPercentage > 0 ? (
                        <>
                          <span className={`font-medium ${
                            order.discountPercentage > 0.2 ? 'text-red-600' : 'text-slate-900'
                          }`}>
                            {(order.discountPercentage * 100).toFixed(1)}%
                          </span>
                          {order.discountPercentage > 0.2 && (
                            <span className="ml-1 inline-block text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-800">
                              ¡Alto!
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className={`${cellClass} text-xs text-slate-500`}>
                      {formatDateTime(order.createdAt)}
                    </td>
                    <td className={`${cellClass} text-right`}>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingDetail(order)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ver Detalle
                        </button>
                        {order.dropiOrderId && /^\d+$/.test(order.dropiOrderId) && (
                          <a
                            href={`https://app.dropi.co/orders/${order.dropiOrderId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Ver en Dropi"
                            className="rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 inline-flex items-center"
                          >
                            🔗 Dropi
                          </a>
                        )}
                        {(canDispatch(order) || needsCheck(order)) && (
                          <button
                            type="button"
                            onClick={() => handleDispatch(order)}
                            disabled={dispatching === order.id}
                            title={
                              order.dispatchError ??
                              (needsCheck(order) ? 'Comprobar si el pedido ya existe en Dropi' : 'Enviar orden a Dropi')
                            }
                            className="rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800 hover:bg-orange-100 disabled:opacity-50"
                          >
                            {needsCheck(order)
                              ? dispatching === order.id ? 'Verificando…' : 'Verificar en Dropi'
                              : dispatching === order.id ? 'Enviando…' : 'Enviar a Dropi'}
                          </button>
                        )}
                        {canSync(order) && (
                          <button
                            type="button"
                            onClick={() => handleSync(order)}
                            disabled={syncing === order.id}
                            title="Sincronizar datos desde Dropi"
                            className="rounded-md border border-sky-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                          >
                            {syncing === order.id ? '…' : '↻ Sync'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditing(order)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(order)}
                          disabled={deleting?.id === order.id}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deleting?.id === order.id ? '…' : 'Eliminar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {orders.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No hay órdenes registradas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {newOpen && (
        <NewOrderModal
          onClose={() => setNewOpen(false)}
          onSuccess={(order) => setOrders((prev) => [order, ...prev])}
        />
      )}

      {viewingDetail && (
        <OrderDetailModal
          order={viewingDetail}
          onClose={() => setViewingDetail(null)}
        />
      )}

      {editing && (
        <EditOrderModal
          order={editing}
          onClose={() => setEditing(null)}
          onSuccess={(updated) =>
            setOrders((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item))
            )
          }
        />
      )}
    </div>
  );
}
