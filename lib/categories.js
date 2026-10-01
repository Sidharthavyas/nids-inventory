// Yarn groups and material units, shared by pages and API routes.

import { round2 } from '@/lib/helpers';

// ---------- yarn ----------

export const YARN_GROUPS = [
  { key: 'acrylic', label: 'Acrylic', type: 'Acrylic' },
  { key: 'cotton', label: 'Cotton', type: 'Cotton' },
  { key: 'tshirt', label: 'T-shirt yarn', type: 'T-shirt yarn' },
  { key: 'other', label: 'Other', type: '' },
];

// Works out which section a yarn belongs to from its type text, so older
// entries like "milk cotton" or "tshirt" still land in the right place.
export function yarnGroup(type) {
  const t = String(type || '').toLowerCase().replace(/[^a-z]/g, '');
  if (t.includes('tshirt')) return 'tshirt';
  if (t.includes('acrylic')) return 'acrylic';
  if (t.includes('cotton')) return 'cotton';
  return 'other';
}

export function yarnGroupLabel(key) {
  const group = YARN_GROUPS.find((g) => g.key === key);
  return group ? group.label : 'Other';
}

// Splits a yarn list into the groups, in the fixed order above.
export function groupYarns(yarns) {
  return YARN_GROUPS.map((group) => ({
    ...group,
    items: yarns.filter((yarn) => yarnGroup(yarn.type) === group.key),
  }));
}

// Yarn categories are your own labels (Chunky, Baby, Bouquet…), separate from the
// fibre type above. The list is built from the categories your yarn already uses.
export const NO_YARN_CATEGORY = 'Uncategorised';

export function yarnCategories(yarns) {
  const seen = new Map();
  for (const yarn of yarns || []) {
    const name = String(yarn.category || '').trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function yarnCategoryLabel(yarn) {
  return String((yarn && yarn.category) || '').trim() || NO_YARN_CATEGORY;
}

// ---------- materials ----------

export const MATERIAL_UNITS = [
  { key: 'pcs', label: 'Pieces', short: 'pcs' },
  { key: 'g', label: 'Grams', short: 'g' },
  { key: 'm', label: 'Metres', short: 'm' },
  { key: 'cm', label: 'Centimetres', short: 'cm' },
];

export const UNIT_KEYS = MATERIAL_UNITS.map((u) => u.key);

export const DEFAULT_MATERIAL_CATEGORIES = [
  'Safety eyes',
  'Keychain rings',
  'Wire',
  'Stuffing',
  'Ribbon',
  'Accessory',
];

export const OTHER_CATEGORY = 'Other';

export function unitShort(unit) {
  const found = MATERIAL_UNITS.find((u) => u.key === unit);
  return found ? found.short : 'pcs';
}

// "12 pcs", "250 g", "3.5 m"
export function amount(value, unit) {
  const n = Number(value || 0);
  const shown = Number.isInteger(n) ? n : round2(n);
  return shown + ' ' + unitShort(unit || 'pcs');
}

// Price of one piece / gram / metre. Older materials have no packSize, which means 1.
export function unitPrice(material) {
  const pack = Number(material && material.packSize) > 0 ? Number(material.packSize) : 1;
  return Number(material && material.price ? material.price : 0) / pack;
}

// Every category in use plus the starting list, with "Other" always last.
export function materialCategories(materials) {
  const seen = new Map();
  for (const name of DEFAULT_MATERIAL_CATEGORIES) seen.set(name.toLowerCase(), name);
  for (const material of materials || []) {
    const name = String(material.type || '').trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  seen.delete(OTHER_CATEGORY.toLowerCase());
  return [...seen.values()].sort((a, b) => a.localeCompare(b)).concat(OTHER_CATEGORY);
}

// Below this much left, a material counts as running low.
export function lowStockLimit(unit) {
  if (unit === 'g') return 50;
  if (unit === 'm') return 1;
  if (unit === 'cm') return 50;
  return 5;
}
