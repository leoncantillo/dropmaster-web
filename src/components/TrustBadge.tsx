import type { TrustLevel } from '../api/suppliers';

const BADGES: Record<TrustLevel, { label: string; className: string }> = {
  UNKNOWN: { label: 'Sin insignia', className: 'bg-slate-100 text-slate-600' },
  VERIFICADO: { label: 'Verificado', className: 'bg-blue-100 text-blue-800' },
  PREMIUM: { label: 'Premium', className: 'bg-amber-100 text-amber-800' },
  PREMIUM_EXCLUSIVO: {
    label: 'Premium exclusivo',
    className: 'bg-purple-100 text-purple-800',
  },
};

/** Supplier badge as reported by Dropi. */
export default function TrustBadge({ level }: { level: TrustLevel }) {
  const { label, className } = BADGES[level];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
