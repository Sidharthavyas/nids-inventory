// Shared input validation for all collections.

import { text, toNumber, round2 } from '@/lib/helpers';
import { UNIT_KEYS } from '@/lib/categories';
import { CUSTOMER_STATUSES, PAYMENT_MODES, dateFromISO, toISODate } from '@/lib/customers';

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

    if (materialLines.some((line) => line.materialId === materialId)) {
      return { error: 'The same material is listed twice. Put it in one row instead.' };
    }

    // A material can be used by amount (pieces, grams, metres) or as a percentage of what is left.
    if (row.usageMode === 'percent') {
      const percentageUsed = toNumber(row.percentageUsed);
      if (Number.isNaN(percentageUsed) || percentageUsed <= 0 || percentageUsed > 100) {
        return { error: 'Every material used by percentage needs a value between 0 and 100.' };
      }
      materialLines.push({ materialId, usageMode: 'percent', percentageUsed: round2(percentageUsed) });
    } else {
      const quantityUsed = toNumber(row.quantityUsed);
      if (Number.isNaN(quantityUsed) || quantityUsed <= 0) {
        return { error: 'Every material needs an amount above 0.' };
      }
      materialLines.push({ materialId, usageMode: 'amount', quantityUsed: round2(quantityUsed) });
    }
  }

  return { data: { yarnLines, materialLines } };
}

export function validateYarn(body) {
  const name = text(body.name);
  const type = text(body.type);
  const color = text(body.color);
  const category = text(body.category);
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
      category,
      weight: round2(weight),
      price: round2(price),
      quantity: round2(quantity),
    },
  };
}

export function validateMaterial(body) {
  const name = text(body.name);
  const type = text(body.type);
  const unit = text(body.unit) || 'pcs';
  const quantity = toNumber(body.quantity);
  const price = toNumber(body.price);
  const packSize = body.packSize === '' || body.packSize === undefined ? 1 : toNumber(body.packSize);

  if (!name) return { error: 'Material name is required.' };
  if (!type) return { error: 'Choose a category, or create a new one.' };
  if (!UNIT_KEYS.includes(unit)) return { error: 'Choose how this material is measured.' };
  if (Number.isNaN(quantity) || quantity < 0) return { error: 'Stock cannot be negative.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Price cannot be negative.' };
  if (Number.isNaN(packSize) || packSize <= 0) return { error: 'The price must be for an amount above 0.' };

  return {
    data: {
      name,
      type,
      unit,
      quantity: round2(quantity),
      price: round2(price),
      packSize: round2(packSize),
    },
  };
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

export const EXPENSE_CATEGORIES = ['Yarn', 'Material', 'Packaging', 'Shipping', 'Other'];

// One purchase. Either a single amount, or a list of items (name, type, quantity, price each)
// whose total becomes the amount.
export function validateExpense(body) {
  const category = text(body.category) || 'Other';
  const purchasedAtText = text(body.purchasedAt);
  const note = text(body.note);
  const shop = text(body.shop);
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (category.length > 60) return { error: 'Keep the category under 60 characters.' };
  if (rawItems.length > 100) return { error: 'Add at most 100 items to one expense.' };

  const items = [];
  for (let i = 0; i < rawItems.length; i += 1) {
    const row = rawItems[i] || {};
    const name = text(row.name);
    const type = text(row.type);
    const quantityText = row.quantity === '' || row.quantity === undefined || row.quantity === null ? '1' : row.quantity;
    const quantity = toNumber(quantityText);
    const unit = text(row.unit) || 'pcs';
    const unitPrice = toNumber(row.unitPrice);
    // Skip completely empty rows the form may leave behind.
    if (!name && !type && (row.unitPrice === '' || row.unitPrice === undefined)) continue;
    const label = 'Item ' + (i + 1) + ': ';
    if (!name) return { error: label + 'enter what it is.' };
    if (Number.isNaN(quantity) || quantity <= 0) return { error: label + 'quantity must be more than 0.' };
    if (Number.isNaN(unitPrice) || unitPrice < 0) return { error: label + 'enter the price (0 or more).' };
    items.push({ name, type, quantity: round2(quantity), unit, unitPrice: round2(unitPrice), amount: round2(quantity * unitPrice) });
  }

  const amount = items.length ? round2(items.reduce((sum, item) => sum + item.amount, 0)) : toNumber(body.amount);
  const description =
    text(body.description) ||
    (items.length ? items.map((item) => item.name).slice(0, 3).join(', ') + (items.length > 3 ? ' +' + (items.length - 3) + ' more' : '') : '');

  if (!description) return { error: 'Say what you bought, or add at least one item.' };
  if (Number.isNaN(amount) || amount <= 0) return { error: 'Expense amount must be more than 0.' };

  const purchasedAt = purchasedAtText ? dateFromISO(purchasedAtText) : new Date();
  if (Number.isNaN(purchasedAt.getTime())) return { error: 'Choose a valid purchase date.' };

  return {
    data: {
      category,
      description,
      amount: round2(amount),
      purchasedAt,
      note,
      shop,
      items,
    },
  };
}

// Blank → null, otherwise yyyy-mm-dd → Date. Returns undefined when the text is not a date.
function optionalDate(value) {
  const iso = text(value);
  if (!iso) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const date = dateFromISO(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function optionalMoney(value) {
  return value === '' || value === undefined || value === null ? 0 : toNumber(value);
}

export function validateCustomer(body) {
  const name = text(body.name);
  const itemName = text(body.itemName);
  const phone = text(body.phone);
  const address = text(body.address);
  const status = text(body.status) || 'Pending';
  const price = toNumber(body.price);
  const advancePaid = optionalMoney(body.advancePaid);
  const deliveryCharge = optionalMoney(body.deliveryCharge);
  const packaging = optionalMoney(body.packaging);
  const crocheter = text(body.crocheter);
  const crocheterPhone = crocheter ? text(body.crocheterPhone) : '';
  const crocheterAddress = crocheter ? text(body.crocheterAddress) : '';
  const crocheterPay = crocheter ? optionalMoney(body.crocheterPay) : 0;
  const orderDate = optionalDate(body.orderDate);
  const dueDate = optionalDate(body.dueDate);
  const completionDate = optionalDate(body.completionDate);
  const deliveryDate = optionalDate(body.deliveryDate);
  const paymentMode = text(body.paymentMode).toUpperCase() || 'PREPAID';
  const productIds = Array.isArray(body.productIds) ? [...new Set(body.productIds.map((id) => String(id)))] : [];

  if (!name) return { error: 'Customer name is required.' };
  if (!itemName) return { error: 'Item name is required.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Enter the price (0 or more).' };
  if (Number.isNaN(advancePaid) || advancePaid < 0) return { error: 'Amount paid cannot be negative.' };
  if (Number.isNaN(deliveryCharge) || deliveryCharge < 0) return { error: 'Shipping cost cannot be negative.' };
  // Shipping and packaging are our own costs, so the customer never pays more than the price.
  if (advancePaid > round2(price)) {
    return { error: 'Amount paid cannot be more than the price. Shipping and packaging are your costs and are not added to it.' };
  }
  if (Number.isNaN(packaging) || packaging < 0) return { error: 'Packaging cannot be negative.' };
  if (Number.isNaN(crocheterPay) || crocheterPay < 0) return { error: "The crocheter's pay cannot be negative." };
  if (crocheter.length > 80) return { error: "Keep the crocheter's name under 80 characters." };
  if (orderDate === undefined) return { error: 'Choose a valid order date.' };
  if (dueDate === undefined) return { error: 'Choose a valid due date.' };
  if (completionDate === undefined) return { error: 'Choose a valid aim-to-finish date.' };
  if (deliveryDate === undefined) return { error: 'Choose a valid delivery date.' };
  if (!CUSTOMER_STATUSES.includes(status)) return { error: 'Choose a valid status.' };
  if (!PAYMENT_MODES.includes(paymentMode)) return { error: 'Choose Prepaid or COD as the payment mode.' };
  if (productIds.some((id) => !/^[a-f0-9]{24}$/i.test(id))) return { error: 'One of the linked products is not valid.' };
  if (productIds.length > 50) return { error: 'Link at most 50 products to one order.' };
  // A delivery date only means something once the order is delivered.
  const keptDeliveryDate = status === 'Delivered' ? deliveryDate : null;
  if (keptDeliveryDate && orderDate && toISODate(keptDeliveryDate) < toISODate(orderDate)) {
    return { error: 'Delivery date cannot be before the order date.' };
  }

  return {
    data: {
      orderDate,
      name,
      itemName,
      phone,
      address,
      price: round2(price),
      advancePaid: round2(advancePaid),
      deliveryCharge: round2(deliveryCharge),
      packaging: round2(packaging),
      crocheter,
      crocheterPhone,
      crocheterAddress,
      crocheterPay: round2(crocheterPay),
      paymentMode,
      dueDate,
      completionDate,
      deliveryDate: keptDeliveryDate,
      status,
      productIds,
    },
  };
}
