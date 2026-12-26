import { apiClient } from './client';
import type { ApiResponse } from './client';
import type { LifecycleStatus, Product, ProductPricing } from './products';

export type Funnel = Record<LifecycleStatus, number>;
export type ImageType = 'CONTEXT' | 'BEFORE_AFTER' | 'STOCK' | 'UNBOXING';

export interface PriceOptions {
  current: ProductPricing;
  percentage: ProductPricing;
  fixed: ProductPricing;
  fixedProfitAmount: number | null;
  fixedProfitAmountDefault: number;
  manualPrice: number | null;
  suggestedPrice: number | null;
}

export interface Listing {
  id: string;
  /** null for the general listing. */
  cityId: string | null;
  cityName: string | null;
  title: string;
  description: string;
  category: string;
  tags: string[];
  price: number;
  version: number;
}

export interface SaveListingDTO {
  title: string;
  description: string;
  category: string;
  tags: string[];
  price?: number;
  version?: number;
}

export interface ImageAsset {
  id: string;
  type: ImageType;
  checksumSha256: string;
  fileSize: number;
  status: 'PENDING' | 'VERIFIED' | 'INVALID';
}

export interface ReadyCheck {
  issues: string[];
  warnings: string[];
}

export interface PreparationDetail {
  product: Product;
  prices: PriceOptions;
  listings: Listing[];
  assets: ImageAsset[];
  check: ReadyCheck;
  history: Array<{
    id: string;
    fromStatus: LifecycleStatus;
    toStatus: LifecycleStatus;
    reason: string | null;
    createdAt: string;
  }>;
  whatsappNumber: string | null;
}

export type SetPricingDTO =
  | { priceMode: 'PERCENTAGE' }
  | { priceMode: 'FIXED'; fixedProfitAmount: number | null }
  | { priceMode: 'MANUAL'; manualPrice: number };

async function get<T>(url: string): Promise<T> {
  return (await apiClient.get<ApiResponse<T>>(url)).data.data;
}
async function post<T>(url: string, body: unknown = {}): Promise<T> {
  return (await apiClient.post<ApiResponse<T>>(url, body)).data.data;
}
async function put<T>(url: string, body: unknown): Promise<T> {
  return (await apiClient.put<ApiResponse<T>>(url, body)).data.data;
}

export const getFunnel = () => get<Funnel>('/products/funnel');
export const listProductsByStatus = (statuses: LifecycleStatus[]) =>
  get<Product[]>(`/products/by-status?status=${statuses.join(',')}`);

export const selectProduct = (id: string, reason?: string) =>
  post<Product>(`/products/${id}/select`, reason ? { reason } : {});
export const rejectProduct = (id: string, reason: string) =>
  post<Product>(`/products/${id}/reject`, { reason });
export const retryProduct = (id: string) => post<Product>(`/products/${id}/retry`);

export const getPreparation = (id: string) =>
  get<PreparationDetail>(`/products/${id}/preparation`);
export const setProductPricing = (id: string, dto: SetPricingDTO) =>
  put<Product>(`/products/${id}/pricing`, dto);
export const validateReady = (id: string) =>
  post<ReadyCheck & { ready: boolean }>(`/products/${id}/validate-ready`);

const listingUrl = (id: string, cityId: string | null) =>
  `/products/${id}/listing${cityId ? `/city/${cityId}` : ''}`;
export const saveListing = (id: string, cityId: string | null, dto: SaveListingDTO) =>
  post<Listing>(listingUrl(id, cityId), dto);
export async function deleteCityListing(id: string, cityId: string): Promise<void> {
  await apiClient.delete(listingUrl(id, cityId));
}

export async function uploadImage(id: string, type: ImageType, file: File): Promise<void> {
  await apiClient.post(`/products/${id}/assets/ingest`, file, {
    params: { type },
    headers: { 'Content-Type': 'application/octet-stream' },
  });
}
/** The checksum changes the address when the image is replaced. */
export const imageUrl = (productId: string, asset: ImageAsset) =>
  `${apiClient.defaults.baseURL}/products/${productId}/assets/${asset.id}/file?v=${asset.checksumSha256.slice(0, 12)}`;

export const listCategories = () => get<string[]>('/preparation/categories');
export const getPreparationConfig = () =>
  get<{ whatsappNumber: string | null }>('/preparation/config');
export const updatePreparationConfig = (whatsappNumber: string | null) =>
  put<{ whatsappNumber: string | null }>('/preparation/config', { whatsappNumber });
