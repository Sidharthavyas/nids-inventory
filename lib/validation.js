// Shared input validation for all collections.

import { text, toNumber, round2 } from '@/lib/helpers';

const objectIdPattern = /^[a-f\d]{24}$/i;

function validObjectId(value) {
  return objectIdPattern.test(value);
}

function validateStockLines(body, { requireYarn = false } = {}) {
  const yarnLines = [];
  for (const row of Array.isArray(body.yarns) ? body.yarns : []) {
    const yarnId = text(row.yarnId);
    if (!yarnId) continue;
    if (!validObjectId(yarnId)) return { error: 'One of the selected yarns is invalid.' };

    const percentageUsed = toNumber(row.percentageUsed);
    if (Number.isNaN(percentageUsed) || percentageUsed <= 0 || percentageUsed > 100) {
      return { error: 'Every yarn needs a percentage between 0 and 100.' };
    }
    if (yarnLines.some((line) => line.yarnId === yarnId)) {
      return { error: 'The same yarn is listed twice. Put it in one row instead.' };
    }
    yarnLines.push({ yarnId, percentageUsed: round2(percentageUsed) });
  }

  if (requireYarn && yarnLines.length === 0) {
    return { error: 'Choose at least one yarn for this product.' };
  }

  const materialLines = [];
  for (const row of Array.isArray(body.materials) ? body.materials : []) {
    const materialId = text(row.materialId);
    if (!materialId) continue;
    if (!validObjectId(materialId)) return { error: 'One of the selected materials is invalid.' };

    const quantityUsed = toNumber(row.quantityUsed);
    if (Number.isNaN(quantityUsed) || quantityUsed <= 0) {
      return { error: 'Every material needs a quantity above 0.' };
    }
    if (materialLines.some((line) => line.materialId === materialId)) {
      return { error: 'The same material is listed twice. Put it in one row instead.' };
    }
    materialLines.push({ materialId, quantityUsed: round2(quantityUsed) });
  }

  return { data: { yarnLines, materialLines } };
}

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

export function validateProduct(body) {
  const name = text(body.name);
  const hours = toNumber(body.hours);

  if (!name) return { error: 'Product name is required.' };
  if (Number.isNaN(hours) || hours < 0) return { error: 'Hours cannot be negative.' };

  const stock = validateStockLines(body, { requireYarn: true });
  if (stock.error) return stock;

  return {
    data: {
      name,
      hours: round2(hours),
      yarnLines: stock.data.yarnLines,
      materialLines: stock.data.materialLines,
    },
  };
}

export function validateOngoing(body) {
  const customerName = text(body.customerName);
  const address = text(body.address);
  const productName = text(body.productName);
  const status = text(body.status) || 'Making';
  const orderAmount = toNumber(body.orderAmount);
  const amountPaid = toNumber(body.amountPaid);
  const hours = body.hours === '' || body.hours === undefined ? 0 : toNumber(body.hours);
  const updateNote = text(body.updateNote);

  if (!customerName) return { error: 'Customer name is required.' };
  if (!address) return { error: 'Address is required.' };
  if (!productName) return { error: 'Product name is required.' };
  if (!['Making', 'Waiting', 'Ready'].includes(status)) return { error: 'Choose a valid status.' };
  if (Number.isNaN(orderAmount) || orderAmount < 0) return { error: 'Order amount cannot be negative.' };
  if (Number.isNaN(amountPaid) || amountPaid < 0) return { error: 'Amount paid cannot be negative.' };
  if (amountPaid > orderAmount) return { error: 'Amount paid cannot be more than the order amount.' };
  if (Number.isNaN(hours) || hours < 0) return { error: 'Hours cannot be negative.' };

  const stock = validateStockLines(body);
  if (stock.error) return stock;

  return {
    data: {
      customerName,
      address,
      productName,
      status,
      orderAmount: round2(orderAmount),
      amountPaid: round2(amountPaid),
      hours: round2(hours),
      updateNote,
      yarnLines: stock.data.yarnLines,
      materialLines: stock.data.materialLines,
    },
  };
}

export function validateExpense(body) {
  const category = text(body.category) || 'Other';
  const description = text(body.description);
  const amount = toNumber(body.amount);
  const purchasedAtText = text(body.purchasedAt);
  const note = text(body.note);

  if (!['Yarn', 'Material', 'Other'].includes(category)) return { error: 'Choose a valid expense category.' };
  if (!description) return { error: 'Expense description is required.' };
  if (Number.isNaN(amount) || amount <= 0) return { error: 'Expense amount must be more than 0.' };

  const purchasedAt = purchasedAtText ? new Date(purchasedAtText + 'T12:00:00') : new Date();
  if (Number.isNaN(purchasedAt.getTime())) return { error: 'Choose a valid purchase date.' };

  return {
    data: {
      category,
      description,
      amount: round2(amount),
      purchasedAt,
      note,
    },
  };
}
