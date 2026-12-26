import { apiClient } from './client';
import type { ApiResponse } from './client';

export type LifecycleStatus =
  | 'DISCOVERED'
  | 'SELECTED'
  | 'PREPARING'
  | 'READY'
  | 'REJECTED'
  | 'FAILED';
export type PriceMode = 'PERCENTAGE' | 'FIXED' | 'MANUAL';

export interface ProductPricing {
  supplierPrice: number;
  profitMarginTarget: number;
  calculatedProfit: number;
  suggestedSalePrice: number;
  priceMode: PriceMode;
  belowCost: boolean;
  lowProfit: boolean;
  aboveSuggested: boolean;
}

export interface ProductSupplier {
  id: string;
  name: string;
  contactInfo: string | null;
}

export interface ProductVariation {
  id: string;
  productId: string;
  dropiVariationId: string | null;
  sku: string | null;
  name: string;
  attributes: Record<string, string> | null;
  stockQuantity: number;
  supplierPrice: number | null;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  isActive: boolean;
  pricing: ProductPricing;
  createdAt: string;
  updatedAt: string;
}

export type ProductInactiveReason = 'OUT_OF_STOCK' | 'DROPI_MISSING' | 'MANUAL';

export interface Product {
  id: string;
  supplierId: string;
  name: string;
  supplierPrice: number;
  dropiId: string | null;
  details: string | null;
  stockQuantity: number;
  inStock: boolean;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  isActive: boolean;
  inactiveReason: ProductInactiveReason | null;
  dropiMissingAt: string | null;
  lifecycleStatus: LifecycleStatus;
  /** Price suggested by Dropi (reference). */
  suggestedPrice: number | null;
  /** Photos of the product in Dropi. */
  imageUrls: string[];
  pricing: ProductPricing;
  variations: ProductVariation[];
  supplier?: ProductSupplier;
  createdAt: string;
  updatedAt: string;
}

export interface MissingDropiProduct {
  id: string;
  name: string;
  dropiId: string;
}

export interface ProductVariationInput {
  id?: string;
  dropiVariationId?: string | null;
  sku?: string | null;
  name: string;
  attributes?: Record<string, string> | null;
  stockQuantity?: number;
  supplierPrice?: number | null;
  isActive?: boolean;
}

export interface CreateProductDTO {
  supplierId: string;
  name: string;
  supplierPrice: number;
  dropiId?: string | null;
  details?: string | null;
  stockQuantity?: number;
  isActive?: boolean;
  variations?: ProductVariationInput[];
}

export interface ProductFilterParams {
  search?: string;
  supplierId?: string;
  stockStatus?: 'all' | 'in_stock' | 'out_of_stock';
  includeInactive?: boolean;
}

export interface UpdateProductDTO {
  supplierId?: string;
  name?: string;
  supplierPrice?: number;
  dropiId?: string | null;
  details?: string | null;
  stockQuantity?: number;
  isActive?: boolean;
  variations?: ProductVariationInput[];
}

export async function listProducts(
  params?: ProductFilterParams
): Promise<Product[]> {
  const res = await apiClient.get<ApiResponse<Product[]>>('/products', {
    params,
  });
  return res.data.data;
}

export async function createProduct(dto: CreateProductDTO): Promise<Product> {
  const res = await apiClient.post<ApiResponse<Product>>('/products', dto);
  return res.data.data;
}

export async function toggleStock(productId: string): Promise<Product> {
  const res = await apiClient.patch<ApiResponse<Product>>(
    `/products/${productId}/toggle-stock`
  );
  return res.data.data;
}

export async function deactivateProduct(
  productId: string,
  reason: 'MANUAL' | 'DROPI_MISSING' = 'MANUAL'
): Promise<Product> {
  const res = await apiClient.patch<ApiResponse<Product>>(
    `/products/${productId}/deactivate`,
    { reason }
  );
  return res.data.data;
}

export interface StockSyncSummary {
  totalProcessed: number;
  updatedCount: number;
  failedCount: number;
  outOfStockCount: number;
  lowStockCount: number;
  deactivatedCount: number;
  reactivatedCount: number;
  missingProducts: MissingDropiProduct[];
}

export async function syncProductStock(productId: string): Promise<Product> {
  const res = await apiClient.post<ApiResponse<Product>>(`/products/${productId}/sync-stock`);
  return res.data.data;
}

export async function syncAllProductsStock(): Promise<StockSyncSummary> {
  const res = await apiClient.post<ApiResponse<StockSyncSummary>>('/products/sync-all-stock');
  return res.data.data;
}

export async function updateProduct(
  productId: string,
  dto: UpdateProductDTO
): Promise<Product> {
  const res = await apiClient.put<ApiResponse<Product>>(
    `/products/${productId}`,
    dto
  );
  return res.data.data;
}

export async function deleteProduct(productId: string): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(`/products/${productId}`);
}

export async function exportProductsCsv(): Promise<Blob> {
  const res = await apiClient.get('/products/export/csv', {
    responseType: 'blob',
  });
  return res.data;
}

// ─── Dropi Catalog Types ─────────────────────────────────────────────────────

export interface DropiProductVariation {
  id: number;
  sku: string;
  stock: number;
  salePrice: number;
  suggestedPrice?: number;
  attributes: Record<string, string> | null;
}

export interface DropiProduct {
  id: number;
  sku: string;
  name: string;
  salePrice: number;
  suggestedPrice: number;
  stock: number;
  supplierId: number;
  categories: string[];
  galleryUrls: string[];
  variations: DropiProductVariation[];
}

export async function searchDropiCatalog(params: {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  pageSize?: number;
  startData?: number;
}): Promise<DropiProduct[]> {
  const res = await apiClient.get<ApiResponse<DropiProduct[]>>('/products/dropi/search', {
    params,
  });
  return res.data.data;
}

export type DropiSupplierMatch = 'existing' | 'linked' | 'created';

export interface DropiImportResult {
  product: Product;
  supplierMatch: DropiSupplierMatch;
}

/** Imports a product; the API assigns (or registers) its Dropi supplier. */
export async function importFromDropi(
  dropiId: string,
  supplierName?: string
): Promise<DropiImportResult> {
  const res = await apiClient.post<
    ApiResponse<Product> & { supplierMatch: DropiSupplierMatch }
  >(
    '/products/dropi/import',
    { dropiId, ...(supplierName && { supplierName }) },
    { headers: { 'X-Admin-Key': import.meta.env.VITE_ADMIN_API_KEY ?? '' } }
  );
  return { product: res.data.data, supplierMatch: res.data.supplierMatch };
}
