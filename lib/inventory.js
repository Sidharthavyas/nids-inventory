// Everything that moves stock in or out lives here, so the create, edit and
// delete routes all behave the same way.

import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import { round2 } from '@/lib/helpers';

/**
 * Takes the yarn and the materials out of stock, one row at a time.
 * If any row cannot be covered, everything already taken is put straight back
 * and an error is returned — so a product is never half-deducted.
 */
export async function deductForProduct(data) {
  const applied = [];

  async function undo() {
    for (const step of applied) {
      const Model = step.model === 'yarn' ? Yarn : Material;
      await Model.updateOne({ _id: step.id }, { $inc: { quantity: step.amount } });
    }
  }

  const yarnDocs = await Yarn.find({ _id: { $in: data.yarnLines.map((l) => l.yarnId) } });
  if (yarnDocs.length !== data.yarnLines.length) {
    return { error: 'One of those yarns no longer exists. Pick another one.' };
  }

  const materialDocs = await Material.find({
    _id: { $in: data.materialLines.map((l) => l.materialId) },
  });
  if (materialDocs.length !== data.materialLines.length) {
    return { error: 'One of those materials no longer exists. Pick another one.' };
  }

  const yarns = [];
  for (const line of data.yarnLines) {
    const yarn = yarnDocs.find((doc) => String(doc._id) === line.yarnId);

    // The percentage is of what is left in that basket right now.
    const quantityUsed = round2((line.percentageUsed / 100) * yarn.quantity);
    if (quantityUsed <= 0) {
      await undo();
      return { error: 'There is no ' + yarn.name + ' left in stock.' };
    }

    // The guard means two requests can never take the same grams twice.
    const updated = await Yarn.findOneAndUpdate(
      { _id: yarn._id, quantity: { $gte: quantityUsed } },
      { $inc: { quantity: -quantityUsed } }
    );
    if (!updated) {
      await undo();
      return {
        error: 'Not enough ' + yarn.name + ' left. Only ' + round2(yarn.quantity) + ' g available.',
      };
    }

    applied.push({ model: 'yarn', id: yarn._id, amount: quantityUsed });
    yarns.push({
      yarnId: yarn._id,
      yarnName: yarn.name,
      yarnType: yarn.type,
      percentageUsed: line.percentageUsed,
      quantityUsed,
      // One ball costs `price` and weighs `weight`, so a gram costs price / weight.
      cost: round2((quantityUsed * yarn.price) / yarn.weight),
    });
  }

  const materials = [];
  for (const line of data.materialLines) {
    const material = materialDocs.find((doc) => String(doc._id) === line.materialId);

    const updated = await Material.findOneAndUpdate(
      { _id: material._id, quantity: { $gte: line.quantityUsed } },
      { $inc: { quantity: -line.quantityUsed } }
    );
    if (!updated) {
      await undo();
      return {
        error:
          'Not enough ' + material.name + ' left. Only ' + round2(material.quantity) + ' available.',
      };
    }

    applied.push({ model: 'material', id: material._id, amount: line.quantityUsed });
    materials.push({
      materialId: material._id,
      materialName: material.name,
      quantityUsed: line.quantityUsed,
      cost: round2(line.quantityUsed * material.price),
    });
  }

  const yarnCost = round2(yarns.reduce((sum, line) => sum + line.cost, 0));
  const materialCost = round2(materials.reduce((sum, line) => sum + line.cost, 0));

  return {
    yarns,
    materials,
    yarnCost,
    materialCost,
    totalCost: round2(yarnCost + materialCost),
    undo,
  };
}

// Puts a product's yarn and materials back into stock.
export async function restoreProduct(product) {
  for (const line of product.yarns || []) {
    await Yarn.updateOne({ _id: line.yarnId }, { $inc: { quantity: line.quantityUsed } });
  }
  for (const line of product.materials || []) {
    await Material.updateOne({ _id: line.materialId }, { $inc: { quantity: line.quantityUsed } });
  }
}

// Takes a product's stored amounts back out again — used to rewind a failed edit.
export async function reapplyProduct(product) {
  for (const line of product.yarns || []) {
    await Yarn.updateOne({ _id: line.yarnId }, { $inc: { quantity: -line.quantityUsed } });
  }
  for (const line of product.materials || []) {
    await Material.updateOne({ _id: line.materialId }, { $inc: { quantity: -line.quantityUsed } });
  }
}