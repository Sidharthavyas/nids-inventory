import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import Product from '@/models/Product';
import { fail, serverError, text, toNumber, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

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

export async function GET() {
  try {
    await connectDB();
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    return Response.json(products);
  } catch (error) {
    return serverError(error, 'Could not load your products. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateProduct(body);
    if (error) return fail(error);

    await connectDB();

    const result = await deductForProduct(data);
    if (result.error) return fail(result.error);

    try {
      const product = await Product.create({
        name: data.name,
        yarns: result.yarns,
        materials: result.materials,
        yarnCost: result.yarnCost,
        materialCost: result.materialCost,
        totalCost: result.totalCost,
        hours: data.hours,
      });
      return Response.json(product, { status: 201 });
    } catch (createError) {
      await result.undo(); // the product did not save, so give the stock back
      throw createError;
    }
  } catch (error) {
    return serverError(error, 'Could not save this product. Your stock was not changed.');
  }
}