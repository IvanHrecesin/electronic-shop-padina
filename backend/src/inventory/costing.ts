import { Prisma } from '@prisma/client';

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

/** Net unit cost after the supplier line discount, rounded to 4 decimals. */
export function netUnitCost(unitCost: Prisma.Decimal.Value, discountPercent: Prisma.Decimal.Value = 0): Prisma.Decimal {
  return D(unitCost).mul(D(100).minus(discountPercent)).div(100).toDecimalPlaces(4);
}

/**
 * Weighted average cost after receiving `qty` units at `cost`.
 * If the current quantity is zero or negative the incoming cost becomes the average.
 */
export function weightedAverageCost(
  currentQty: number,
  currentAvg: Prisma.Decimal.Value,
  qty: number,
  cost: Prisma.Decimal.Value,
): Prisma.Decimal {
  if (qty <= 0) throw new Error('qty must be positive');
  if (currentQty <= 0) return D(cost).toDecimalPlaces(4);
  return D(currentAvg).mul(currentQty).plus(D(cost).mul(qty)).div(currentQty + qty).toDecimalPlaces(4);
}

/** Normalises serial numbers: trims, uppercases, removes blanks; returns duplicates separately. */
export function normaliseSerials(input: string[] | undefined) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const serials: string[] = [];
  for (const raw of input ?? []) {
    const s = raw.trim().toUpperCase();
    if (!s) continue;
    if (seen.has(s)) duplicates.add(s);
    else {
      seen.add(s);
      serials.push(s);
    }
  }
  return { serials, duplicates: [...duplicates] };
}
