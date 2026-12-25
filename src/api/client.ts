import axios from 'axios';

/**
 * Base URL for the Dropmaster API, configured via VITE_API_URL.
 * The backend runs with permissive CORS, so no dev-server proxy is required.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json',
    // Required by the orders API and by every request that changes data.
    'X-Admin-Key': import.meta.env.VITE_ADMIN_API_KEY ?? '',
  },
});

/**
 * Standard response envelope used by every dropmaster-api endpoint.
 */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
}

/**
 * Extracts a human-readable message from a failed API request, falling back
 * to the provided default when the backend did not return one.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  const maybe = error as
    | { response?: { data?: { message?: unknown } } }
    | undefined;
  const message = maybe?.response?.data?.message;
  return typeof message === 'string' && message.length > 0
    ? message
    : fallback;
}

/**
 * Returns the machine-readable error code sent by the API (for example
 * DROPI_PRODUCT_NOT_FOUND), when present.
 */
export function getApiErrorCode(error: unknown): string | undefined {
  const maybe = error as
    | { response?: { data?: { code?: unknown } } }
    | undefined;
  const code = maybe?.response?.data?.code;
  return typeof code === 'string' && code.length > 0 ? code : undefined;
}
