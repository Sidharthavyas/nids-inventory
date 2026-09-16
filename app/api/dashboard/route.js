import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import Product from '@/models/Product';
import Ongoing from '@/models/Ongoing';
import Expense from '@/models/Expense';
import { serverError, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();

    const [yarns, materials, products, ongoing, expenses] = await Promise.all([
      Yarn.find().lean(),
      Material.find().lean(),
      Product.find().sort({ createdAt: -1 }).lean(),
      Ongoing.find().sort({ updatedAt: -1 }).lean(),
      Expense.find().sort({ purchasedAt: -1 }).lean(),
    ]);

    const yarnUsage = new Map();
    const materialUsage = new Map();

    function addUsage(record, kind) {
      for (const line of record.yarns || []) {
        const key = String(line.yarnId);
        const row = yarnUsage.get(key) || { grams: 0, cost: 0, finished: 0, ongoing: 0 };
        row.grams += line.quantityUsed;
        row.cost += line.cost;
        row[kind] += 1;
        yarnUsage.set(key, row);
      }
      for (const line of record.materials || []) {
        const key = String(line.materialId);
        const row = materialUsage.get(key) || { units: 0, cost: 0, finished: 0, ongoing: 0 };
        row.units += line.quantityUsed;
        row.cost += line.cost;
        row[kind] += 1;
        materialUsage.set(key, row);
      }
    }

    for (const product of products) addUsage(product, 'finished');
    for (const work of ongoing) addUsage(work, 'ongoing');

    const yarnRows = yarns
      .map((yarn) => {
        const used = yarnUsage.get(String(yarn._id)) || { grams: 0, cost: 0, finished: 0, ongoing: 0 };
        return {
          id: String(yarn._id),
          name: yarn.name,
          color: yarn.color,
          type: yarn.type,
          left: round2(yarn.quantity),
          used: round2(used.grams),
          started: round2(yarn.quantity + used.grams),
          uses: used.finished + used.ongoing,
          finishedUses: used.finished,
          ongoingUses: used.ongoing,
          value: round2((yarn.quantity * yarn.price) / yarn.weight),
        };
      })
      .sort((a, b) => a.left - b.left);

    const materialRows = materials
      .map((material) => {
        const used = materialUsage.get(String(material._id)) || {
          units: 0,
          cost: 0,
          finished: 0,
          ongoing: 0,
        };
        return {
          id: String(material._id),
          name: material.name,
          type: material.type,
          left: round2(material.quantity),
          used: round2(used.units),
          started: round2(material.quantity + used.units),
          uses: used.finished + used.ongoing,
          finishedUses: used.finished,
          ongoingUses: used.ongoing,
          value: round2(material.quantity * material.price),
        };
      })
      .sort((a, b) => a.left - b.left);

    const totalYarnLeft = yarnRows.reduce((sum, row) => sum + row.left, 0);
    const totalYarnUsed = yarnRows.reduce((sum, row) => sum + row.used, 0);
    const orderValue = round2(ongoing.reduce((sum, row) => sum + (row.orderAmount || 0), 0));
    const amountPaid = round2(ongoing.reduce((sum, row) => sum + (row.amountPaid || 0), 0));
    const now = new Date();
    const monthExpenses = expenses.filter((expense) => {
      const date = new Date(expense.purchasedAt);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    });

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
      ongoing: {
        total: ongoing.length,
        orderValue,
        amountPaid,
        amountLeft: round2(orderValue - amountPaid),
        totalCost: round2(ongoing.reduce((sum, row) => sum + (row.totalCost || 0), 0)),
        yarnCost: round2(ongoing.reduce((sum, row) => sum + (row.yarnCost || 0), 0)),
        materialCost: round2(ongoing.reduce((sum, row) => sum + (row.materialCost || 0), 0)),
        recent: ongoing.slice(0, 5).map((row) => ({
          id: String(row._id),
          customerName: row.customerName,
          productName: row.productName,
          status: row.status,
          orderAmount: row.orderAmount,
          amountPaid: row.amountPaid,
          amountLeft: round2((row.orderAmount || 0) - (row.amountPaid || 0)),
          updatedAt: row.updatedAt,
        })),
      },
      expenses: {
        total: round2(expenses.reduce((sum, row) => sum + (row.amount || 0), 0)),
        thisMonth: round2(monthExpenses.reduce((sum, row) => sum + (row.amount || 0), 0)),
        entries: expenses.length,
      },
    });
  } catch (error) {
    return serverError(error, 'Could not load your dashboard. Check your database connection and try again.');
  }
}
