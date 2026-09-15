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

    const totalYarnGrams = yarns.reduce((sum, y) => sum + y.quantity, 0);
    const yarnValue = yarns.reduce((sum, y) => sum + (y.quantity * y.price) / y.weight, 0);
    const materialUnits = materials.reduce((sum, m) => sum + m.quantity, 0);
    const materialValue = materials.reduce((sum, m) => sum + m.quantity * m.price, 0);

    const yarnUsed = products.reduce((sum, p) => sum + p.yarnQuantityUsed, 0);
    const hours = products.reduce((sum, p) => sum + p.hours, 0);
    const productYarnCost = products.reduce((sum, p) => sum + p.yarnCost, 0);

    // Top five baskets by grams left — drawn as simple bars on the dashboard.
    const topYarns = [...yarns]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5)
      .map((y) => ({ id: String(y._id), name: y.name, color: y.color, quantity: round2(y.quantity) }));

    return Response.json({
      yarn: {
        totalGrams: round2(totalYarnGrams),
        entries: yarns.length,
        types: new Set(yarns.map((y) => y.type.toLowerCase())).size,
        value: round2(yarnValue),
        lowStock: yarns.filter((y) => y.quantity < 50).length,
        top: topYarns,
      },
      materials: {
        entries: materials.length,
        units: round2(materialUnits),
        value: round2(materialValue),
      },
      products: {
        total: products.length,
        yarnUsed: round2(yarnUsed),
        hours: round2(hours),
        yarnCost: round2(productYarnCost),
        recent: products.slice(0, 5).map((p) => ({
          id: String(p._id),
          name: p.name,
          yarnName: p.yarnName,
          yarnQuantityUsed: round2(p.yarnQuantityUsed),
          yarnCost: round2(p.yarnCost),
          hours: p.hours,
          createdAt: p.createdAt,
        })),
      },
    });
  } catch (error) {
    return serverError(error, 'Could not load your dashboard. Check your database connection and try again.');
  }
}
