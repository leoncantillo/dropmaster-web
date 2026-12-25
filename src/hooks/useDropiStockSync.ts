import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { getApiErrorCode, getErrorMessage } from '../api/client';
import {
  deactivateProduct,
  deleteProduct,
  listProducts,
  syncAllProductsStock,
  syncProductStock,
} from '../api/products';
import type {
  MissingDropiProduct,
  Product,
  ProductFilterParams,
} from '../api/products';

interface UseDropiStockSyncOptions {
  products: Product[];
  setProducts: Dispatch<SetStateAction<Product[]>>;
  listParams: ProductFilterParams;
  showInactive: boolean;
  onError: (message: string | null) => void;
  onNotice: (message: string) => void;
}

/**
 * Stock synchronization with Dropi and resolution of the products that no
 * longer exist there. The product list stays owned by the caller.
 */
export function useDropiStockSync({
  products,
  setProducts,
  listParams,
  showInactive,
  onError,
  onNotice,
}: UseDropiStockSyncOptions) {
  const [syncingProductId, setSyncingProductId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [missingProducts, setMissingProducts] = useState<MissingDropiProduct[]>([]);

  async function handleSyncProduct(productId: string) {
    setSyncingProductId(productId);
    onError(null);
    try {
      const updated = await syncProductStock(productId);
      setProducts((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        return showInactive || updated.isActive
          ? next
          : next.filter((item) => item.id !== updated.id);
      });
      if (!updated.isActive && updated.inactiveReason === 'OUT_OF_STOCK') {
        onNotice('Producto agotado en Dropi. Se desactivó automáticamente.');
      }
    } catch (err) {
      if (getApiErrorCode(err) === 'DROPI_PRODUCT_NOT_FOUND') {
        const product = products.find((item) => item.id === productId);
        setProducts((prev) =>
          prev.map((item) =>
            item.id === productId
              ? { ...item, dropiMissingAt: new Date().toISOString() }
              : item
          )
        );
        setMissingProducts([
          {
            id: productId,
            name: product?.name ?? 'Producto',
            dropiId: product?.dropiId ?? '',
          },
        ]);
      } else {
        onError(
          getErrorMessage(
            err,
            'No se pudo sincronizar el stock del producto con Dropi.'
          )
        );
      }
    } finally {
      setSyncingProductId(null);
    }
  }

  async function handleSyncAll() {
    setSyncingAll(true);
    onError(null);
    try {
      const summary = await syncAllProductsStock();
      const available =
        summary.updatedCount -
        summary.lowStockCount -
        summary.outOfStockCount;
      const parts = [
        `${available} disponibles`,
        `${summary.lowStockCount} con stock bajo`,
        `${summary.outOfStockCount} agotados`,
      ];
      if (summary.deactivatedCount > 0) {
        parts.push(`${summary.deactivatedCount} desactivados por agotarse`);
      }
      if (summary.reactivatedCount > 0) {
        parts.push(`${summary.reactivatedCount} reactivados`);
      }
      if (summary.missingProducts.length > 0) {
        parts.push(`${summary.missingProducts.length} no existen en Dropi`);
      }
      onNotice(`Inventario actualizado: ${parts.join(', ')}.`);

      const items = await listProducts(listParams);
      setProducts(items);
      if (summary.missingProducts.length > 0) {
        setMissingProducts(summary.missingProducts);
      }
    } catch (err) {
      onError(
        getErrorMessage(err, 'No se pudo sincronizar el inventario con Dropi.')
      );
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleDeleteMissingProduct(product: MissingDropiProduct) {
    await deleteProduct(product.id);
    setProducts((prev) => prev.filter((item) => item.id !== product.id));
    setMissingProducts((prev) => prev.filter((item) => item.id !== product.id));
  }

  async function handleDeactivateMissingProduct(product: MissingDropiProduct) {
    const updated = await deactivateProduct(product.id, 'DROPI_MISSING');
    setProducts((prev) => {
      const next = prev.map((item) => (item.id === updated.id ? updated : item));
      return showInactive ? next : next.filter((item) => item.id !== updated.id);
    });
    setMissingProducts((prev) => prev.filter((item) => item.id !== product.id));
  }

  async function handleResolveAllMissing(action: 'delete' | 'deactivate') {
    const current = [...missingProducts];
    const resolved = new Map<string, Product | null>();
    try {
      for (const product of current) {
        if (action === 'delete') {
          await deleteProduct(product.id);
          resolved.set(product.id, null);
        } else {
          const updated = await deactivateProduct(product.id, 'DROPI_MISSING');
          resolved.set(product.id, updated);
        }
      }
    } finally {
      if (resolved.size > 0) {
        setProducts((prev) =>
          prev.flatMap((item) => {
            if (!resolved.has(item.id)) return [item];
            const updated = resolved.get(item.id);
            if (!updated) return [];
            return showInactive ? [updated] : updated.isActive ? [updated] : [];
          })
        );
        setMissingProducts((prev) =>
          prev.filter((item) => !resolved.has(item.id))
        );
      }
    }
  }

  return {
    syncingProductId,
    syncingAll,
    missingProducts,
    setMissingProducts,
    handleSyncProduct,
    handleSyncAll,
    handleDeleteMissingProduct,
    handleDeactivateMissingProduct,
    handleResolveAllMissing,
  };
}
