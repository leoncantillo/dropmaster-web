import { apiClient } from './client';
import type { ApiResponse } from './client';

export interface OrderItem {
  id: string;
  productId: string | null;
  productVariationId: string | null;
  productName: string;
  variationName: string | null;
  quantity: number;
  originalUnitPrice: number;
  shippingSharePerUnit: number;
  adjustedUnitPrice: number;
  dropiProductId: string | null;
  dropiVariationId: string | null;
}

export interface Order {
  id: string;
  dropiOrderId: string | null;
  status: string;
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  destinationCity: string | null;
  destinationDane: string | null;
  carrierName: string | null;
  quotedShippingFee: number | null;
  shippingFee: number;
  subtotalOriginal: number | null;
  totalAmount: number | null;
  discountPercentage: number; // decimal (0.1 = 10%)
  notes: string | null;
  dispatchError: string | null;
  items?: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderDTO {
  dropiOrderId: string;
  shippingFee: number;
  discountPercentage?: number;
  notes?: string | null;
}

export interface UpdateOrderDTO {
  shippingFee?: number;
  discountPercentage?: number;
  notes?: string | null;
}

export interface DepartmentItem {
  id: string;
  name: string;
  daneCode: string;
}

export interface CityItem {
  id: number;
  cityDbId?: string;
  name: string;
  daneCode: string;
  department?: string;
  departmentId?: string;
  zipCode?: string;
}

export interface CarrierQuote {
  carrierId: number;
  carrierName: string;
  shippingCost: number;
  insuranceCost: number;
  totalCost: number;
  deliveryDays?: number;
}

export interface QuoteOrderItemInput {
  productId: string;
  variationId?: string | null;
  quantity: number;
}

export interface QuoteShippingDTO {
  cityId: number;
  daneCode: string;
  cityName: string;
  items: QuoteOrderItemInput[];
}

/**
 * QUOTED: live Dropi quote. Any other status means the fee is the configured
 * average freight (an estimate) and the status/message say why.
 */
export type ShippingQuoteStatus =
  | 'QUOTED'
  | 'NO_CARRIERS'
  | 'CITY_NOT_RESOLVED'
  | 'DROPI_ERROR'
  | 'NOT_CONNECTED'
  | 'NO_DROPI_PRODUCTS';

export interface UnavailableCarrier {
  carrierName: string;
  reason: string;
}

export interface QuoteShippingResult {
  originalShippingFee: number;
  roundedShippingFee: number;
  subtotalOriginal: number;
  totalAmount: number;
  items: Array<{
    productId: string;
    variationId: string | null;
    name: string;
    variationName: string | null;
    quantity: number;
    originalUnitPrice: number;
    shippingSharePerUnit: number;
    adjustedUnitPrice: number;
    dropiProductId: string | null;
    dropiVariationId: string | null;
  }>;
  customerMessage: string;
  carrierQuotes: CarrierQuote[];
  unavailableCarriers: UnavailableCarrier[];
  quoteStatus: ShippingQuoteStatus;
  quoteMessage: string | null;
}

export interface CreateAndDispatchOrderDTO {
  /** Same value when retrying, so the API does not create a second order. */
  requestId: string;
  customerName: string;
  customerSurname?: string;
  customerPhone: string;
  customerAddress: string;
  destinationCity: string;
  destinationDane: string;
  destinationState?: string;
  cityId?: number;
  carrierId?: number;
  carrierName?: string;
  quotedShippingFee?: number;
  shippingFee?: number;
  discountPercentage?: number;
  notes?: string | null;
  items: QuoteOrderItemInput[];
}

export async function listOrders(search?: string): Promise<Order[]> {
  const params =
    search && search.trim().length > 0 ? { search: search.trim() } : undefined;
  const res = await apiClient.get<ApiResponse<Order[]>>('/orders', { params });
  return res.data.data;
}

export async function getOrder(id: string): Promise<Order> {
  const res = await apiClient.get<ApiResponse<Order>>(`/orders/${id}`);
  return res.data.data;
}

export async function createOrder(dto: CreateOrderDTO): Promise<Order> {
  const res = await apiClient.post<ApiResponse<Order>>('/orders', dto);
  return res.data.data;
}

export async function quoteOrderShipping(dto: QuoteShippingDTO): Promise<QuoteShippingResult> {
  const res = await apiClient.post<ApiResponse<QuoteShippingResult>>('/orders/quote', dto);
  return res.data.data;
}

export async function listDepartments(): Promise<DepartmentItem[]> {
  const res = await apiClient.get<ApiResponse<DepartmentItem[]>>('/orders/departments');
  return res.data.data;
}

export async function listCities(departmentId?: string, query?: string): Promise<CityItem[]> {
  const params: Record<string, string> = {};
  if (departmentId) params.departmentId = departmentId;
  if (query && query.trim()) params.query = query.trim();
  const res = await apiClient.get<ApiResponse<CityItem[]>>('/orders/cities', { params });
  return res.data.data;
}

export async function searchCities(query: string): Promise<CityItem[]> {
  return listCities(undefined, query);
}

export async function createAndDispatchOrder(dto: CreateAndDispatchOrderDTO): Promise<Order> {
  const res = await apiClient.post<ApiResponse<Order>>('/orders/dispatch', dto);
  return res.data.data;
}

export async function updateOrder(
  id: string,
  dto: UpdateOrderDTO
): Promise<Order> {
  const res = await apiClient.put<ApiResponse<Order>>(`/orders/${id}`, dto);
  return res.data.data;
}

export async function deleteOrder(id: string): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(`/orders/${id}`);
}

export async function syncOrderFromDropi(id: string): Promise<Order> {
  const res = await apiClient.post<ApiResponse<Order>>(`/orders/${id}/sync-dropi`, {});
  return res.data.data;
}

export async function dispatchOrderToDropi(id: string): Promise<Order> {
  const res = await apiClient.post<ApiResponse<Order>>(`/orders/${id}/dispatch-dropi`, {});
  return res.data.data;
}

export interface CustomerFingerprintProfile {
  /** Labels written by Dropi: show them as they come, never branch on them. */
  buyerType: string;
  riskLabel: string;
  /** Percentages from 0 to 100. The rest up to 100 is still in transit. */
  deliveryProbability: number;
  returnProbability: number;
}

/** Null when Dropi has no profile for the phone. */
export async function getCustomerFingerprintProfile(
  phone: string
): Promise<CustomerFingerprintProfile | null> {
  const res = await apiClient.get<ApiResponse<CustomerFingerprintProfile | null>>('/orders/customer-fingerprint', {
    params: { phone },
  });
  return res.data.data;
}
