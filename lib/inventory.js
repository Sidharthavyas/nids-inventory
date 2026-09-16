// Everything that moves stock in or out lives here, so finished products and
// ongoing work both use exactly the same inventory rules.

import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import { round2 } from '@/lib/helpers';

/**
 * Takes yarn and materials out of stock, one row at a time.
 * If any row cannot be covered, everything already taken is put straight back.
 */
export async function deductStock(data) {
  const applied = [];

  async function undo() {
    for (const step of applied) {
      const Model = step.model === 'yarn' ? Yarn : Material;
      await Model.updateOne({ _id: step.id }, { $inc: { quantity: step.amount } });
    }
  }

  const yarnIds = data.yarnLines.map((line) => line.yarnId);
  const materialIds = data.materialLines.map((line) => line.materialId);

  const yarnDocs = yarnIds.length ? await Yarn.find({ _id: { $in: yarnIds } }) : [];
  if (yarnDocs.length !== yarnIds.length) {
    return { error: 'One of those yarns no longer exists. Pick another one.' };
  }

  const materialDocs = materialIds.length
    ? await Material.find({ _id: { $in: materialIds } })
    : [];
  if (materialDocs.length !== materialIds.length) {
    return { error: 'One of those materials no longer exists. Pick another one.' };
  }

  const yarns = [];
  for (const line of data.yarnLines) {
    const yarn = yarnDocs.find((doc) => String(doc._id) === line.yarnId);
    const quantityUsed = round2((line.percentageUsed / 100) * yarn.quantity);

    if (quantityUsed <= 0) {
      await undo();
      return { error: 'There is no ' + yarn.name + ' left in stock.' };
    }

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

export async function restoreStock(record) {
  for (const line of record.yarns || []) {
    await Yarn.updateOne({ _id: line.yarnId }, { $inc: { quantity: line.quantityUsed } });
  }
  for (const line of record.materials || []) {
    await Material.updateOne({ _id: line.materialId }, { $inc: { quantity: line.quantityUsed } });
  }
}

export async function reapplyStock(record) {
  for (const line of record.yarns || []) {
    await Yarn.updateOne({ _id: line.yarnId }, { $inc: { quantity: -line.quantityUsed } });
  }
  for (const line of record.materials || []) {
    await Material.updateOne({ _id: line.materialId }, { $inc: { quantity: -line.quantityUsed } });
  }
}

// Keep the old product exports so existing product routes continue to work.
export const deductForProduct = deductStock;
export const restoreProduct = restoreStock;
export const reapplyProduct = reapplyStock;
