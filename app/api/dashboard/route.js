import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import Product from '@/models/Product';
import { serverError, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();

    const [yarns, materials, products] = await Promise.all([
      Yarn.find().lean(),
      Material.find().lean(),
      Product.find().sort({ createdAt: -1 }).lean(),
    ]);

    // Walk every product once and tally what each yarn and material has given.
    const yarnUsage = new Map(); // yarnId -> { grams, cost, products }
    const materialUsage = new Map(); // materialId -> { units, cost, products }

    for (const product of products) {
      for (const line of product.yarns || []) {
        const key = String(line.yarnId);
        const row = yarnUsage.get(key) || { grams: 0, cost: 0, products: 0 };
        row.grams += line.quantityUsed;
        row.cost += line.cost;
        row.products += 1;
        yarnUsage.set(key, row);
      }
      for (const line of product.materials || []) {
        const key = String(line.materialId);
        const row = materialUsage.get(key) || { units: 0, cost: 0, products: 0 };
        row.units += line.quantityUsed;
        row.cost += line.cost;
        row.products += 1;
        materialUsage.set(key, row);
      }
    }

    // One row per yarn: what is left, what products already took, and the
    // starting amount those two add up to. The bar on the dashboard uses this.
    const yarnRows = yarns
      .map((yarn) => {
        const used = yarnUsage.get(String(yarn._id)) || { grams: 0, cost: 0, products: 0 };
        return {
          id: String(yarn._id),
          name: yarn.name,
          color: yarn.color,
          type: yarn.type,
          left: round2(yarn.quantity),
          used: round2(used.grams),
          started: round2(yarn.quantity + used.grams),
          products: used.products,
          value: round2((yarn.quantity * yarn.price) / yarn.weight),
        };
      })
      .sort((a, b) => a.left - b.left); // least left first, so restocking is obvious

    const materialRows = materials
      .map((material) => {
        const used = materialUsage.get(String(material._id)) || { units: 0, cost: 0, products: 0 };
        return {
          id: String(material._id),
          name: material.name,
          type: material.type,
          left: round2(material.quantity),
          used: round2(used.units),
          started: round2(material.quantity + used.units),
          products: used.products,
          value: round2(material.quantity * material.price),
        };
      })
      .sort((a, b) => a.left - b.left);

    const totalYarnLeft = yarnRows.reduce((sum, row) => sum + row.left, 0);
    const totalYarnUsed = yarnRows.reduce((sum, row) => sum + row.used, 0);

    return Response.json({
      yarn: {
        left: round2(totalYarnLeft),
        used: round2(totalYarnUsed),
        started: round2(totalYarnLeft + totalYarnUsed),
        entries: yarns.length,
        types: new Set(yarns.map((y) => y.type.toLowerCase())).size,
        value: round2(yarnRows.reduce((sum, row) => sum + row.value, 0)),
        lowStock: yarnRows.filter((row) => row.left < 50).length,
        rows: yarnRows,
      },
      materials: {
        entries: materials.length,
        left: round2(materialRows.reduce((sum, row) => sum + row.left, 0)),
        used: round2(materialRows.reduce((sum, row) => sum + row.used, 0)),
        value: round2(materialRows.reduce((sum, row) => sum + row.value, 0)),
        lowStock: materialRows.filter((row) => row.left < 5).length,
        rows: materialRows,
      },
      products: {
        total: products.length,
        hours: round2(products.reduce((sum, p) => sum + p.hours, 0)),
        yarnCost: round2(products.reduce((sum, p) => sum + (p.yarnCost || 0), 0)),
        materialCost: round2(products.reduce((sum, p) => sum + (p.materialCost || 0), 0)),
        totalCost: round2(products.reduce((sum, p) => sum + (p.totalCost || 0), 0)),
        recent: products.slice(0, 5).map((p) => ({
          id: String(p._id),
          name: p.name,
          yarnNames: (p.yarns || []).map((line) => line.yarnName),
          grams: round2((p.yarns || []).reduce((sum, line) => sum + line.quantityUsed, 0)),
          materials: (p.materials || []).length,
          totalCost: round2(p.totalCost || 0),
          hours: p.hours,
          createdAt: p.createdAt,
        })),
      },
    });
  } catch (error) {
    return serverError(error, 'Could not load your dashboard. Check your database connection and try again.');
  }
}