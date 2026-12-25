import { useEffect, useState } from 'react';
import {
  deleteSupplier,
  listSuppliers,
  setSupplierTrusted,
} from '../api/suppliers';
import type { Supplier } from '../api/suppliers';
import { getErrorMessage } from '../api/client';
import NewSupplierModal from '../components/NewSupplierModal';
import EditSupplierModal from '../components/EditSupplierModal';
import TrustBadge from '../components/TrustBadge';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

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

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [savingTrustId, setSavingTrustId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    listSuppliers(includeInactive)
      .then((items) => {
        if (!cancelled) setSuppliers(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            getErrorMessage(
              err,
              'No se pudieron cargar los proveedores. Intenta nuevamente.'
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [includeInactive, reloadToken]);

  function handleSupplierCreated(supplier: Supplier) {
    if (includeInactive || supplier.isActive) {
      setSuppliers((prev) => [supplier, ...prev]);
    }
  }

  function handleSupplierUpdated(supplier: Supplier) {
    setSuppliers((prev) => {
      if (!includeInactive && !supplier.isActive) {
        return prev.filter((item) => item.id !== supplier.id);
      }
      return prev.map((item) =>
        item.id === supplier.id ? supplier : item
      );
    });
  }

  async function handleTrustChange(supplier: Supplier) {
    setSavingTrustId(supplier.id);
    setError(null);
    try {
      handleSupplierUpdated(
        await setSupplierTrusted(supplier.id, !supplier.isTrusted)
      );
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cambiar la aprobación.'));
    } finally {
      setSavingTrustId(null);
    }
  }

  async function handleDeleteSupplier() {
    if (!deleting) return;
    await deleteSupplier(deleting.id);
    setSuppliers((prev) => prev.filter((item) => item.id !== deleting.id));
  }

  function handleIncludeInactiveChange(value: boolean) {
    setLoading(true);
    setError(null);
    setIncludeInactive(value);
  }

  function handleRetry() {
    setLoading(true);
    setError(null);
    setReloadToken((token) => token + 1);
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Proveedores</h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          + Nuevo Proveedor
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => handleIncludeInactiveChange(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
          />
          Mostrar inactivos
        </label>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="ml-4 rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Cargando proveedores…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className={headerCellClass}>Nombre</th>
                <th className={headerCellClass}>Contacto</th>
                <th className={headerCellClass}>Notas</th>
                <th className={headerCellClass}>Insignia Dropi</th>
                <th className={headerCellClass}>Descubrimiento</th>
                <th className={headerCellClass}>Estado</th>
                <th className={headerCellClass}>Fecha de Registro</th>
                <th className={headerCellClass} aria-label="Acciones" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((supplier) => (
                <tr key={supplier.id} className="hover:bg-slate-50">
                  <td className={`${cellClass} font-medium text-slate-900`}>
                    {supplier.name}
                  </td>
                  <td className={cellClass}>{supplier.contactInfo ?? '—'}</td>
                  <td className={`${cellClass} max-w-xs truncate`}>
                    {supplier.notes ?? '—'}
                  </td>
                  <td className={cellClass}>
                    <TrustBadge level={supplier.trustLevel} />
                  </td>
                  <td className={cellClass}>
                    {supplier.dropiSupplierId ? (
                      <label className="flex items-center gap-2 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={supplier.isTrusted}
                          disabled={savingTrustId === supplier.id}
                          onChange={() => void handleTrustChange(supplier)}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                        />
                        Aprobado
                      </label>
                    ) : (
                      <span className="text-slate-400">Sin vincular a Dropi</span>
                    )}
                  </td>
                  <td className={cellClass}>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        supplier.isActive
                          ? 'bg-green-100 text-green-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {supplier.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className={cellClass}>
                    {formatDateTime(supplier.createdAt)}
                  </td>
                  <td className={`${cellClass} text-right`}>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(supplier)}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(supplier)}
                        className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {suppliers.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    <div className="flex flex-col items-center gap-3">
                      <p>
                        {includeInactive
                          ? 'No hay proveedores registrados.'
                          : 'No hay proveedores activos registrados.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setModalOpen(true)}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        + Registrar el primero
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <NewSupplierModal
          onClose={() => setModalOpen(false)}
          onSuccess={handleSupplierCreated}
        />
      )}

      {editing && (
        <EditSupplierModal
          supplier={editing}
          onClose={() => setEditing(null)}
          onSuccess={handleSupplierUpdated}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          title="Eliminar Proveedor"
          message={
            <>
              ¿Eliminar el proveedor{' '}
              <span className="font-medium text-slate-900">
                {deleting.name}
              </span>
              ? Esta acción no se puede deshacer.
            </>
          }
          onClose={() => setDeleting(null)}
          onConfirm={handleDeleteSupplier}
        />
      )}
    </div>
  );
}
