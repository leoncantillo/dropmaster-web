const DROPI_APP_ORIGIN = 'https://app.dropi.co';

/**
 * Builds the same URL slug Dropi uses for product detail links:
 * lowercase, no diacritics/symbols, spaces replaced with hyphens.
 */
export function buildDropiProductSlug(name: string | null | undefined): string {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

/**
 * Direct link to a product in the Dropi app.
 * Dropi routes product details by ID; the trailing slug is cosmetic.
 */
export function buildDropiProductUrl(
  dropiId: string,
  name?: string | null
): string {
  const id = dropiId.trim();
  const slug = buildDropiProductSlug(name) || 'producto';
  return `${DROPI_APP_ORIGIN}/dashboard/product-details/${encodeURIComponent(id)}/${encodeURIComponent(slug)}`;
}
