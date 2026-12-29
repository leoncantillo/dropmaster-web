/**
 * Unit price after the discount, in whole pesos (Dropi only accepts those).
 * Same rule as applyDiscount in dropmaster-api: freight is never discounted.
 */
export function applyDiscount(unitPrice: number, discountPercentage: number): number {
  return discountPercentage > 0 ? Math.round(unitPrice * (1 - discountPercentage)) : unitPrice;
}
