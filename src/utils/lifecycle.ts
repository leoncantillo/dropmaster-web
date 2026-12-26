import type { LifecycleStatus } from '../api/products';

export const LIFECYCLE: Record<LifecycleStatus, { label: string; className: string }> = {
  DISCOVERED: { label: 'Descubierto', className: 'bg-blue-100 text-blue-800' },
  SELECTED: { label: 'Seleccionado', className: 'bg-slate-200 text-slate-700' },
  PREPARING: { label: 'En preparación', className: 'bg-amber-100 text-amber-800' },
  READY: { label: 'Listo', className: 'bg-green-100 text-green-800' },
  FAILED: { label: 'Con error', className: 'bg-red-100 text-red-800' },
  REJECTED: { label: 'Rechazado', className: 'bg-slate-100 text-slate-500' },
};
