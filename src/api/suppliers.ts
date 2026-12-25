import { apiClient } from './client';
import type { ApiResponse } from './client';

/** Supplier badge in Dropi. */
export type TrustLevel = 'UNKNOWN' | 'VERIFICADO' | 'PREMIUM' | 'PREMIUM_EXCLUSIVO';

export interface Supplier {
  id: string;
  name: string;
  contactInfo: string | null;
  notes?: string | null;
  dropiSupplierId?: number | null;
  /** Approved for discovery. */
  isTrusted: boolean;
  trustLevel: TrustLevel;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierInput {
  name: string;
  contactInfo?: string | null;
  notes?: string | null;
  isActive?: boolean;
}

export interface UpdateSupplierInput {
  name?: string;
  contactInfo?: string | null;
  notes?: string | null;
  isActive?: boolean;
}

export async function listSuppliers(
  includeInactive?: boolean
): Promise<Supplier[]> {
  const params = includeInactive ? { includeInactive: true } : undefined;
  const res = await apiClient.get<ApiResponse<Supplier[]>>('/suppliers', {
    params,
  });
  return res.data.data;
}

export async function createSupplier(
  input: CreateSupplierInput
): Promise<Supplier> {
  const res = await apiClient.post<ApiResponse<Supplier>>('/suppliers', input);
  return res.data.data;
}

export async function updateSupplier(
  id: string,
  input: UpdateSupplierInput
): Promise<Supplier> {
  const res = await apiClient.put<ApiResponse<Supplier>>(
    `/suppliers/${id}`,
    input
  );
  return res.data.data;
}

const adminHeaders = {
  headers: { 'X-Admin-Key': import.meta.env.VITE_ADMIN_API_KEY ?? '' },
};

export async function setSupplierTrusted(
  id: string,
  isTrusted: boolean
): Promise<Supplier> {
  const res = await apiClient.patch<ApiResponse<Supplier>>(
    `/suppliers/${id}/trust`,
    { isTrusted },
    adminHeaders
  );
  return res.data.data;
}

/** Approves a supplier found by discovery, registering it when missing. */
export async function approveDropiSupplier(
  dropiSupplierId: number,
  trustLevel?: TrustLevel | null
): Promise<Supplier> {
  const res = await apiClient.post<ApiResponse<Supplier>>(
    `/suppliers/dropi/${dropiSupplierId}/approve`,
    trustLevel ? { trustLevel } : {},
    adminHeaders
  );
  return res.data.data;
}

export async function deleteSupplier(id: string): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(`/suppliers/${id}`);
}
