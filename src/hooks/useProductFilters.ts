import { useMemo, useState } from 'react';
import type { ProductFilterParams } from '../api/products';

export type StockStatus = ProductFilterParams['stockStatus'];

/**
 * Catalog filter state plus the API params derived from it. `listParams` is
 * the single source for every product list request and only changes identity
 * when a filter changes, so it is safe to use as an effect dependency.
 */
export function useProductFilters() {
  const [search, setSearch] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [stockStatus, setStockStatus] = useState<StockStatus>('all');
  const [showInactive, setShowInactive] = useState(false);

  const listParams = useMemo<ProductFilterParams>(
    () => ({
      search: search.trim() || undefined,
      supplierId: supplierId || undefined,
      stockStatus,
      includeInactive: showInactive || stockStatus === 'out_of_stock',
    }),
    [search, supplierId, stockStatus, showInactive]
  );

  const filtersActive =
    search.trim() !== '' ||
    supplierId !== '' ||
    stockStatus !== 'all' ||
    showInactive;

  function clearFilters() {
    setSearch('');
    setSupplierId('');
    setStockStatus('all');
    setShowInactive(false);
  }

  return {
    search,
    setSearch,
    supplierId,
    setSupplierId,
    stockStatus,
    setStockStatus,
    showInactive,
    setShowInactive,
    listParams,
    filtersActive,
    clearFilters,
  };
}
