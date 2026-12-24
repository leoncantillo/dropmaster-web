import { useEffect, useState } from 'react';
import {
  searchDropiCatalog,
  importFromDropi,
} from '../api/products';
import type { DropiImportResult, DropiProduct, DropiProductVariation } from '../api/products';
import { listSuppliers } from '../api/suppliers';
import type { Supplier } from '../api/suppliers';
import { getErrorMessage } from '../api/client';
import { formatCOP } from '../utils/format';
import { buildDropiProductUrl } from '../utils/dropi';
import { LinkIcon } from './icons';

/** Formats a price, or the variations' range when they have their own prices. */
function formatPriceRange(parentPrice: number, variationPrices: Array<number | undefined>): string {
  const prices = variationPrices.filter((p): p is number => p !== undefined && p > 0);
  if (prices.length === 0) return parentPrice > 0 ? formatCOP(parentPrice) : '—';
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? formatCOP(low) : `${formatCOP(low)} – ${formatCOP(high)}`;
}

function formatCost(product: DropiProduct): string {
  return formatPriceRange(product.salePrice, product.variations.map((v) => v.salePrice));
}

function formatSuggested(product: DropiProduct): string {
  return formatPriceRange(product.suggestedPrice, product.variations.map((v) => v.suggestedPrice));
}

interface DropiCatalogImportModalProps {
  onClose: () => void;
  onSuccess: (result: DropiImportResult) => void;
}

const inputClass =
  'w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none';

export default function DropiCatalogImportModal({
  onClose,
  onSuccess,
}: DropiCatalogImportModalProps) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [suppliersError, setSuppliersError] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<DropiProduct[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  // Import state
  const [newSupplierName, setNewSupplierName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Load suppliers on mount
  useEffect(() => {
    let cancelled = false;
    setLoadingSuppliers(true);
    listSuppliers(true)
      .then((items) => {
        if (!cancelled) setSuppliers(items);
      })
      .catch(() => {
        if (!cancelled) setSuppliersError(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingSuppliers(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const min = minPrice === '' ? undefined : Number(minPrice);
  const max = maxPrice === '' ? undefined : Number(maxPrice);
  const invalidRange = min !== undefined && max !== undefined && min > max;

  // Debounced search
  useEffect(() => {
    const search = searchQuery.trim();
    setSearchError(null);
    if (!search || invalidRange) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    // Ignores responses that arrive after the search or the filters changed
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchDropiCatalog({ search, minPrice: min, maxPrice: max, pageSize: 20 })
        .then((results) => {
          if (!cancelled) setSearchResults(results);
        })
        .catch(() => {
          if (cancelled) return;
          setSearchError('No se pudo buscar en el catálogo de Dropi.');
          setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, min, max, invalidRange]);

  function getVariationDisplayName(v: DropiProductVariation): string {
    if (v.attributes && Object.keys(v.attributes).length > 0) {
      return Object.entries(v.attributes)
        .map(([k, val]) => `${k}: ${val}`)
        .join(' / ');
    }
    return `Variante ${v.id}`;
  }

  function getVariationPrice(v: DropiProductVariation): string {
    return formatCOP(v.salePrice);
  }

  function getVariationStock(v: DropiProductVariation): string {
    return v.stock <= 0 ? 'Agotado' : v.stock < 5 ? `Stock Bajo (${v.stock})` : `Disponible (${v.stock})`;
  }

  function getVariationStockClass(v: DropiProductVariation): string {
    return v.stock <= 0
      ? 'bg-red-100 text-red-800 border-red-200'
      : v.stock < 5
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }

  async function handleImport() {
    if (!selectedProductId) return;

    setImporting(true);
    setImportError(null);
    try {
      const result = await importFromDropi(
        String(selectedProductId),
        isNewSupplier ? newSupplierName.trim() : undefined
      );
      onSuccess(result);
      onClose();
    } catch (err) {
      setImportError(getErrorMessage(err, 'No se pudo importar el producto.'));
    } finally {
      setImporting(false);
    }
  }

  const selectedProduct = searchResults.find((p) => p.id === selectedProductId);
  const supplier = selectedProduct
    ? suppliers.find((s) => s.dropiSupplierId === selectedProduct.supplierId)
    : undefined;
  const isNewSupplier =
    selectedProduct !== undefined && !supplier && !loadingSuppliers && !suppliersError;

  function selectProduct(id: number) {
    setSelectedProductId(id);
    setNewSupplierName('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-lg bg-white p-6 shadow-xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <h2 className="text-xl font-bold text-slate-900">Importar desde Catálogo Dropi</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 text-2xl leading-none"
          >
            ✕
          </button>
        </div>

        {importError && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {importError}
          </div>
        )}

        {/* SEARCH SECTION */}
        <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/50 mb-6">
          <h3 className="font-semibold text-slate-900 text-sm mb-3">1. Buscar Producto en Dropi</h3>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Buscar por nombre o ID
              </label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej: camisa, 2394423..."
                className={inputClass}
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Precio mín. (COP)
              </label>
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className={inputClass}
                placeholder="0"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Precio máx. (COP)
              </label>
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className={inputClass}
                placeholder="0"
              />
            </div>
          </div>

          {searching && (
            <div className="flex items-center justify-center py-4 text-slate-500">
              <svg className="animate-spin -ml-1 mr-2 h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Buscando en Dropi...
            </div>
          )}

          {invalidRange && (
            <div className="mt-2 text-sm text-red-600">
              El precio mínimo no puede ser mayor que el máximo.
            </div>
          )}

          {searchError && (
            <div className="mt-2 text-sm text-red-600">{searchError}</div>
          )}

          {searchResults.length > 0 && (
            <div className="mt-3 max-h-64 overflow-y-auto rounded border border-slate-200 bg-white">
              <table className="min-w-full divide-y divide-slate-100 text-xs">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Sel.</th>
                    <th className="px-2 py-1.5 text-left">Nombre</th>
                    <th className="px-2 py-1.5 text-left">SKU / ID</th>
                    <th className="px-2 py-1.5 text-right">Precio Costo</th>
                    <th className="px-2 py-1.5 text-right">P. Sugerido</th>
                    <th className="px-2 py-1.5 text-center">Stock</th>
                    <th className="px-2 py-1.5 text-center">Variantes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {searchResults.map((product) => (
                    <tr
                      key={product.id}
                      className={`hover:bg-slate-50 cursor-pointer ${
                        selectedProductId === product.id ? 'bg-sky-50' : ''
                      }`}
                      onClick={() => selectProduct(product.id)}
                    >
                      <td className="px-2 py-1.5 text-center">
                        <input
                          type="radio"
                          name="dropi-product"
                          checked={selectedProductId === product.id}
                          onChange={() => selectProduct(product.id)}
                          className="text-sky-600"
                        />
                      </td>
                      <td className="px-2 py-1.5 font-medium text-slate-900">{product.name}</td>
                      <td className="px-2 py-1.5 text-slate-600">
                        {product.sku} / {product.id}
                      </td>
                      <td className="px-2 py-1.5 text-right text-slate-700">
                        {formatCost(product)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-medium text-slate-900">
                        {formatSuggested(product)}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <span
                          className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                            product.stock <= 0
                              ? 'bg-red-100 text-red-800 border-red-200'
                              : product.stock < 5
                              ? 'bg-amber-100 text-amber-800 border-amber-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {product.stock <= 0 ? 'Agotado' : product.stock < 5 ? `Bajo (${product.stock})` : `${product.stock}`}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-center text-slate-500">
                        {product.variations.length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {searchQuery.trim() && searchResults.length === 0 && !searching && !searchError && !invalidRange && (
            <div className="mt-3 text-center text-sm text-slate-500 py-4">
              No se encontraron productos con esa búsqueda.
            </div>
          )}
        </div>

        {/* PRODUCT DETAIL SECTION */}
        {selectedProduct && (
          <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 mb-6">
            <h3 className="font-semibold text-slate-900 text-sm mb-3">2. Detalle del Producto Seleccionado</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nombre</label>
                <p className="font-medium text-slate-900">{selectedProduct.name}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">ID Dropi / SKU</label>
                <p className="flex items-center gap-1.5 text-slate-700">
                  <span>{selectedProduct.id} / {selectedProduct.sku}</span>
                  <a
                    href={buildDropiProductUrl(
                      String(selectedProduct.id),
                      selectedProduct.name
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir en Dropi"
                    aria-label={`Abrir ${selectedProduct.name} en Dropi`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-sky-300 text-sky-700 hover:bg-sky-50"
                  >
                    <LinkIcon className="h-3.5 w-3.5" />
                  </a>
                </p>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Categorías</label>
                <p className="text-slate-700">{selectedProduct.categories.join(', ') || '—'}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Precio Costo (COP)</label>
                <p className="font-medium text-slate-900">{formatCost(selectedProduct)}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Precio Sugerido (COP)</label>
                <p className="font-semibold text-emerald-700">{formatSuggested(selectedProduct)}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Stock Total</label>
                <p className="text-slate-700">{selectedProduct.stock}</p>
              </div>
            </div>

            {/* VARIATIONS */}
            {selectedProduct.variations.length > 0 && (
              <div className="border-t border-sky-200 pt-3">
                <label className="block text-xs font-medium text-slate-600 mb-2">
                  Variantes ({selectedProduct.variations.length})
                </label>
                <div className="overflow-x-auto rounded border border-slate-200 bg-white max-h-40 overflow-y-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-[11px]">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="px-2 py-1 text-left">Nombre / Atributos</th>
                        <th className="px-2 py-1 text-left">SKU</th>
                        <th className="px-2 py-1 text-right">P. Costo</th>
                        <th className="px-2 py-1 text-right">P. Sugerido</th>
                        <th className="px-2 py-1 text-center">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {selectedProduct.variations.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="px-2 py-1 font-medium text-slate-900">
                            {getVariationDisplayName(v)}
                          </td>
                          <td className="px-2 py-1 text-slate-600">{v.sku || '—'}</td>
                          <td className="px-2 py-1 text-right text-slate-700">
                            {getVariationPrice(v)}
                          </td>
                          <td className="px-2 py-1 text-right text-slate-700">
                            {v.suggestedPrice ? formatCOP(v.suggestedPrice) : '—'}
                          </td>
                          <td className="px-2 py-1 text-center">
                            <span
                              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${getVariationStockClass(v)}`}
                            >
                              {getVariationStock(v)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* IMPORT SECTION */}
        {selectedProduct && (
          <div className="rounded-lg border border-emerald-200 p-4 bg-emerald-50/40 mb-6">
            <h3 className="font-semibold text-emerald-950 text-sm mb-3">3. Importar a Dropmaster</h3>

            {supplier && supplier.isActive && (
              <p className="mb-3 text-sm text-slate-700">
                Proveedor: <span className="font-semibold">{supplier.name}</span> (ya registrado)
              </p>
            )}

            {supplier && !supplier.isActive && (
              <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                El proveedor {supplier.name} está inactivo. Actívalo en Proveedores para importar sus productos.
              </div>
            )}

            {suppliersError && (
              <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                No se pudo comprobar si el proveedor ya está registrado. Si no lo está, se registrará al importar.
              </div>
            )}

            {isNewSupplier && (
              <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
                <p className="mb-2">
                  <span className="font-semibold">Se registrará un proveedor nuevo</span> (ID de Dropi {selectedProduct.supplierId}).
                </p>
                <label htmlFor="new-supplier-name" className="block text-xs font-medium mb-1">
                  Nombre del proveedor (opcional)
                </label>
                <input
                  id="new-supplier-name"
                  type="text"
                  maxLength={150}
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  placeholder={`Proveedor Dropi ${selectedProduct.supplierId}`}
                  className={`${inputClass} max-w-md bg-white`}
                />
                <p className="mt-1 text-xs">
                  Dropi no nos da el nombre. Si ya lo tienes registrado, escríbelo igual y se vinculará.
                </p>
              </div>
            )}

            <div className="text-xs text-slate-500 mb-3">
              Se crearán {selectedProduct.variations.length} variante{selectedProduct.variations.length === 1 ? '' : 's'} con sus precios y stock de Dropi.
            </div>

            {importError && (
              <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {importError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedProductId(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cambiar Selección
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || loadingSuppliers || supplier?.isActive === false}
                className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {importing ? 'Importando…' : 'Importar Producto a Dropmaster'}
              </button>
            </div>
          </div>
        )}

        {!selectedProduct && (
          <div className="text-center text-slate-500 py-8">
            Busca un producto arriba y selecciónalo para ver el detalle e importarlo.
          </div>
        )}
      </div>
    </div>
  );
}