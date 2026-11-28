import { AttributeDataType, Prisma } from '@prisma/client';

export interface AttributeDefinitionLike {
  id: string;
  code: string;
  categoryId: string;
  dataType: AttributeDataType;
  options: Prisma.JsonValue | null;
  isRequired: boolean;
}

export interface AttributeInput {
  definitionId: string;
  value?: string | number | boolean | null;
}

export interface AttributeRow {
  definitionId: string;
  valueText: string | null;
  valueNumber: Prisma.Decimal | null;
  valueBoolean: boolean | null;
}

export class AttributeValidationError extends Error {
  constructor(public readonly errors: { code: string; error: string }[]) {
    super('attributes.invalid');
  }
}

interface CategoryNode {
  id: string;
  parentId: string | null;
}

/** Returns the category id followed by all its ancestors (root last). Cycle-safe. */
export function categoryChain(categoryId: string, categories: CategoryNode[]): string[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain: string[] = [];
  let current = byId.get(categoryId);
  while (current && !chain.includes(current.id)) {
    chain.push(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
}

/** Returns the category id and all of its descendants. */
export function categoryDescendants(categoryId: string, categories: CategoryNode[]): string[] {
  const result = new Set<string>([categoryId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of categories) {
      if (c.parentId && result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id);
        changed = true;
      }
    }
  }
  return [...result];
}

/**
 * Validates user input against the effective attribute definitions of a category
 * and converts it into typed database rows. Empty values are dropped.
 */
export function buildAttributeRows(
  definitions: AttributeDefinitionLike[],
  inputs: AttributeInput[],
): AttributeRow[] {
  const errors: { code: string; error: string }[] = [];
  const byId = new Map(definitions.map((d) => [d.id, d]));
  const provided = new Map<string, AttributeInput['value']>();

  for (const input of inputs) {
    if (!byId.has(input.definitionId)) {
      errors.push({ code: input.definitionId, error: 'unknownAttribute' });
      continue;
    }
    provided.set(input.definitionId, input.value);
  }

  const rows: AttributeRow[] = [];
  for (const def of definitions) {
    const raw = provided.get(def.id);
    const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
    if (empty) {
      if (def.isRequired) errors.push({ code: def.code, error: 'required' });
      continue;
    }
    const row: AttributeRow = { definitionId: def.id, valueText: null, valueNumber: null, valueBoolean: null };
    switch (def.dataType) {
      case 'NUMBER': {
        const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
        if (!Number.isFinite(n)) {
          errors.push({ code: def.code, error: 'notNumber' });
          continue;
        }
        row.valueNumber = new Prisma.Decimal(n);
        break;
      }
      case 'BOOLEAN': {
        if (typeof raw === 'boolean') row.valueBoolean = raw;
        else if (raw === 'true' || raw === 'false') row.valueBoolean = raw === 'true';
        else {
          errors.push({ code: def.code, error: 'notBoolean' });
          continue;
        }
        break;
      }
      case 'SELECT': {
        const options = Array.isArray(def.options) ? def.options.map(String) : [];
        const v = String(raw);
        if (!options.includes(v)) {
          errors.push({ code: def.code, error: 'invalidOption' });
          continue;
        }
        row.valueText = v;
        break;
      }
      default:
        row.valueText = String(raw).trim().slice(0, 500);
    }
    rows.push(row);
  }

  if (errors.length) throw new AttributeValidationError(errors);
  return rows;
}
