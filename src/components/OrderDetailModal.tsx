import type { Order } from '../api/orders';
import { formatCOP } from '../utils/format';

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  PENDING_CONFIRMATION: { label: 'Pendiente por Confirmar', className: 'bg-yellow-100 text-yellow-800' },
  CONFIRMED_DROPI:      { label: 'Confirmada en Dropi',     className: 'bg-emerald-100 text-emerald-800' },
  PENDING_DROPI:        { label: 'Pendiente de Despacho',   className: 'bg-orange-100 text-orange-800' },
  PENDING:              { label: 'Pendiente',                className: 'bg-blue-100 text-blue-800' },
  SHIPPED:              { label: 'Enviada',                  className: 'bg-sky-100 text-sky-800' },
  DELIVERED:            { label: 'Entregada',                className: 'bg-green-100 text-green-800' },
  CANCELLED:            { label: 'Cancelada',                className: 'bg-red-100 text-red-700' },
  RETURNED:             { label: 'Devuelta',                 className: 'bg-purple-100 text-purple-800' },
  ERROR_DROPI_DISPATCH: { label: 'Error al Despachar',      className: 'bg-red-100 text-red-700' },
  DISPATCHING:          { label: 'Enviando a Dropi',        className: 'bg-blue-100 text-blue-800' },
  DISPATCH_UNKNOWN:     { label: 'Envío sin confirmar',     className: 'bg-amber-100 text-amber-800' },
  LOCAL_ONLY:           { label: 'Solo Local',               className: 'bg-slate-100 text-slate-600' },
};

interface OrderDetailModalProps {
  order: Order;
  onClose: () => void;
}

export default function OrderDetailModal({ order, onClose }: OrderDetailModalProps) {
  const statusCfg = STATUS_MAP[order.status] ?? { label: order.status, className: 'bg-slate-100 text-slate-600' };
  const discountPercent = Number(((order.discountPercentage ?? 0) * 100).toFixed(2));
  // Taken from the stored prices: orders created before discounts changed the total give 0.
  const discountAmount = Math.round(
    (order.items ?? []).reduce(
      (sum, i) => sum + (i.originalUnitPrice + i.shippingSharePerUnit - i.adjustedUnitPrice) * i.quantity,
      0
    )
  );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Detalle de Orden — {order.dropiOrderId || order.id.slice(0, 8)}
            </h2>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium mt-1 ${statusCfg.className}`}
            >
              {statusCfg.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {order.status === 'DISPATCH_UNKNOWN' && (
          <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            No se sabe si Dropi creó este pedido. Usa «Verificar en Dropi» en la lista antes de enviarlo de nuevo.
          </p>
        )}
        {order.dispatchError && (
          <p className="mb-4 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-semibold">Último envío:</span> {order.dispatchError}
          </p>
        )}

        {/* Customer & Logistics Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 rounded-md bg-slate-50 p-4 text-sm text-slate-700">
          <div>
            <p className="font-semibold text-slate-900 mb-1">Datos del Cliente</p>
            <p><span className="text-slate-500">Nombre:</span> {order.customerName || '—'}</p>
            <p><span className="text-slate-500">Teléfono:</span> {order.customerPhone || '—'}</p>
            <p><span className="text-slate-500">Dirección:</span> {order.customerAddress || '—'}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 mb-1">Destino y Logística</p>
            <p><span className="text-slate-500">Ciudad:</span> {order.destinationCity || '—'}</p>
            <p><span className="text-slate-500">Transportadora:</span> {order.carrierName || '—'}</p>
            <p><span className="text-slate-500">Flete Cobrado:</span> {formatCOP(order.shippingFee)}</p>
            <p><span className="text-slate-500">Descuento Aplicado:</span> {discountPercent}%</p>
          </div>
        </div>

        {/* Traceability Table of Items */}
        <h3 className="font-semibold text-slate-900 text-sm mb-2">
          Trazabilidad de Precios por Producto (Original vs Ajustado Dropi)
        </h3>
        <div className="overflow-x-auto rounded-md border border-slate-200 mb-4">
          <table className="min-w-full divide-y divide-slate-200 text-xs text-slate-700">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Producto / Variante</th>
                <th className="px-3 py-2 text-center font-semibold">Cant.</th>
                <th className="px-3 py-2 text-right font-semibold">Precio Original</th>
                <th className="px-3 py-2 text-right font-semibold">Flete / Unidad</th>
                <th className="px-3 py-2 text-right font-semibold">Precio en Dropi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items && order.items.length > 0 ? (
                order.items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {item.productName}
                      {item.variationName && (
                        <span className="ml-1 text-slate-500">[{item.variationName}]</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">{item.quantity}</td>
                    <td className="px-3 py-2 text-right">{formatCOP(item.originalUnitPrice)}</td>
                    <td className="px-3 py-2 text-right text-sky-700 font-medium">
                      +{formatCOP(item.shippingSharePerUnit)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                      {formatCOP(item.adjustedUnitPrice)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                    No hay desglose de ítems guardado para esta orden.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Totals Summary */}
        <div className="flex flex-col items-end gap-1 border-t border-slate-100 pt-3 text-sm">
          {order.subtotalOriginal !== null && (
            <div className="flex justify-between w-64 text-slate-600">
              <span>Subtotal Productos:</span>
              <span>{formatCOP(order.subtotalOriginal)}</span>
            </div>
          )}
          <div className="flex justify-between w-64 text-slate-600">
            <span>Flete Redondeado:</span>
            <span>{formatCOP(order.shippingFee)}</span>
          </div>
          <div className="flex justify-between w-64 text-slate-600">
            <span>Descuento Aplicado:</span>
            <span className={discountPercent > 0 ? 'font-medium text-amber-700' : ''}>
              {discountPercent}%{discountAmount > 0 && ` (-${formatCOP(discountAmount)})`}
            </span>
          </div>
          <div className="flex justify-between w-64 font-bold text-slate-900 text-base pt-1 border-t border-slate-200">
            <span>Total Recaudado:</span>
            <span>{formatCOP(order.totalAmount ?? order.shippingFee)}</span>
          </div>
        </div>

        {order.notes && (
          <div className="mt-4 rounded bg-slate-50 p-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-700">Notas:</span> {order.notes}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
