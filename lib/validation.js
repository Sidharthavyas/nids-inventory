// All the input checking for the three collections, in one place.
// Route handlers import from here, so no route ever imports another route.

import { text, toNumber, round2 } from '@/lib/helpers';

export function validateYarn(body) {
  const name = text(body.name);
  const type = text(body.type);
  const color = text(body.color);
  const weight = toNumber(body.weight);
  const price = toNumber(body.price);
  const quantity = toNumber(body.quantity);

  if (!name) return { error: 'Yarn name is required.' };
  if (!type) return { error: 'Yarn type is required.' };
  if (!color) return { error: 'Colour is required.' };
  if (Number.isNaN(weight) || weight <= 0) return { error: 'Ball weight must be more than 0 g.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Price cannot be negative.' };
  if (Number.isNaN(quantity) || quantity < 0) return { error: 'Quantity cannot be negative.' };

  return {
    data: {
      name,
      type,
      color,
      weight: round2(weight),
      price: round2(price),
      quantity: round2(quantity),
    },
  };
}

export function validateMaterial(body) {
  const name = text(body.name);
  const type = text(body.type);
  const quantity = toNumber(body.quantity);
  const price = toNumber(body.price);

  if (!name) return { error: 'Material name is required.' };
  if (!type) return { error: 'Material type is required.' };
  if (Number.isNaN(quantity) || quantity < 0) return { error: 'Quantity cannot be negative.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Price cannot be negative.' };

  return { data: { name, type, quantity: round2(quantity), price: round2(price) } };
}

/**
 * Checks what came from the product form.
 * Expects: { name, hours, yarns: [{ yarnId, percentageUsed }], materials: [{ materialId, quantityUsed }] }
 */
export function validateProduct(body) {
  const name = text(body.name);
  const hours = toNumber(body.hours);

  if (!name) return { error: 'Product name is required.' };
  if (Number.isNaN(hours) || hours < 0) return { error: 'Hours cannot be negative.' };

  const yarnLines = [];
  for (const row of Array.isArray(body.yarns) ? body.yarns : []) {
    const yarnId = text(row.yarnId);
    if (!yarnId) continue; // an empty row the form left behind
    const percentageUsed = toNumber(row.percentageUsed);
    if (Number.isNaN(percentageUsed) || percentageUsed <= 0 || percentageUsed > 100) {
      return { error: 'Every yarn needs a percentage between 0 and 100.' };
    }
    if (yarnLines.some((line) => line.yarnId === yarnId)) {
      return { error: 'The same yarn is listed twice. Put it in one row instead.' };
    }
    yarnLines.push({ yarnId, percentageUsed: round2(percentageUsed) });
  }
  if (yarnLines.length === 0) return { error: 'Choose at least one yarn for this product.' };

  const materialLines = [];
  for (const row of Array.isArray(body.materials) ? body.materials : []) {
    const materialId = text(row.materialId);
    if (!materialId) continue;
    const quantityUsed = toNumber(row.quantityUsed);
    if (Number.isNaN(quantityUsed) || quantityUsed <= 0) {
      return { error: 'Every material needs a quantity above 0.' };
    }
    if (materialLines.some((line) => line.materialId === materialId)) {
      return { error: 'The same material is listed twice. Put it in one row instead.' };
    }
    materialLines.push({ materialId, quantityUsed: round2(quantityUsed) });
  }

  return { data: { name, hours: round2(hours), yarnLines, materialLines } };
}