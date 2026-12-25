import { apiClient } from './client';
import type { ApiResponse } from './client';
import type { TrustLevel } from './suppliers';

const adminHeaders = {
  headers: { 'X-Admin-Key': import.meta.env.VITE_ADMIN_API_KEY ?? '' },
};

export type DiscoveryRunStatus = 'RUNNING' | 'COMPLETED' | 'FAILED';

export type DiscardReason =
  | 'NO_STOCK'
  | 'NO_IMAGE'
  | 'INVALID_PRICE'
  | 'CATEGORY_NOT_ALLOWED'
  | 'SUPPLIER_NOT_TRUSTED'
  | 'DUPLICATE_ID'
  | 'DUPLICATE_NAME'
  | 'DUPLICATE_IMAGE'
  | 'DETAIL_UNAVAILABLE';

export interface DiscoveryStats {
  pages: number;
  found: number;
  noStock: number;
  noImage: number;
  invalidPrice: number;
  categoryNotAllowed: number;
  supplierNotTrusted: number;
  dupId: number;
  dupName: number;
  dupImage: number;
  detailUnavailable: number;
  unreadable: number;
  imported: number;
  importedWithoutHash: number;
  overlapCount: number;
  rateLimitWaits: number;
  reachedEnd: boolean;
  fallbackReason: string | null;
}

export interface DiscoveryRun {
  id: string;
  source: 'API' | 'MCP';
  status: DiscoveryRunStatus;
  filtersJson: { keywords: string | null; category: string | null };
  offsetUsed: number;
  nextOffset: number;
  statsJson: DiscoveryStats;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface DiscardedProduct {
  dropiId: string;
  name: string;
  reason: DiscardReason;
  matchedWith?: string;
  supplierId?: number | null;
  trustLevel?: TrustLevel | null;
}

export interface DiscoveredProduct {
  id: string;
  dropiId: string | null;
  name: string;
  /** Decimals are serialized as strings. */
  supplierPrice: string;
  stockQuantity: string;
  referenceImageUrl: string | null;
  supplier: { id: string; name: string };
}

export interface DiscoveryRunDetail extends DiscoveryRun {
  discardedJson: DiscardedProduct[];
  products: DiscoveredProduct[];
}

export interface DiscoveryConfig {
  minimumStock: number;
  allowedCategories: string[];
  allowedTrustLevels: TrustLevel[];
  maxPagesPerRun: number;
  maxImportsPerRun: number;
}

export interface StartDiscoveryInput {
  keywords?: string;
  category?: string;
  restart?: boolean;
}

export async function listDiscoveryRuns(): Promise<DiscoveryRun[]> {
  const res = await apiClient.get<ApiResponse<DiscoveryRun[]>>('/discovery/runs');
  return res.data.data;
}

export async function getDiscoveryRun(id: string): Promise<DiscoveryRunDetail> {
  const res = await apiClient.get<ApiResponse<DiscoveryRunDetail>>(
    `/discovery/runs/${id}`
  );
  return res.data.data;
}

/** Starts a sweep in the background and returns its id. */
export async function startDiscoveryRun(input: StartDiscoveryInput): Promise<string> {
  const res = await apiClient.post<ApiResponse<{ id: string }>>(
    '/discovery/runs',
    input,
    adminHeaders
  );
  return res.data.data.id;
}

export async function getDiscoveryConfig(): Promise<DiscoveryConfig> {
  const res = await apiClient.get<ApiResponse<DiscoveryConfig>>('/discovery/config');
  return res.data.data;
}

export async function updateDiscoveryConfig(
  config: DiscoveryConfig
): Promise<DiscoveryConfig> {
  const res = await apiClient.put<ApiResponse<DiscoveryConfig>>(
    '/discovery/config',
    config,
    adminHeaders
  );
  return res.data.data;
}

export interface IntegrationTokenStatus {
  configured: boolean;
  updatedAt: string | null;
}

export async function getIntegrationTokenStatus(): Promise<IntegrationTokenStatus> {
  const res = await apiClient.get<ApiResponse<IntegrationTokenStatus>>(
    '/dropi/integration-token',
    adminHeaders
  );
  return res.data.data;
}

export async function saveIntegrationToken(token: string): Promise<IntegrationTokenStatus> {
  const res = await apiClient.put<ApiResponse<IntegrationTokenStatus>>(
    '/dropi/integration-token',
    { token },
    adminHeaders
  );
  return res.data.data;
}

export async function deleteIntegrationToken(): Promise<IntegrationTokenStatus> {
  const res = await apiClient.delete<ApiResponse<IntegrationTokenStatus>>(
    '/dropi/integration-token',
    adminHeaders
  );
  return res.data.data;
}
