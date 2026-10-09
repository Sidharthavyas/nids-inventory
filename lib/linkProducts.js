// Turns the product ids chosen in the order form into the stored { productId, name, cost } list.
import Product from '@/models/Product';
import { round2 } from '@/lib/helpers';

export async function withLinkedProducts(data) {
  const { productIds = [], ...rest } = data;
  if (productIds.length === 0) return { ...rest, products: [] };

  const found = await Product.find({ _id: { $in: productIds } }).select('name totalCost').lean();
  const byId = new Map(found.map((p) => [String(p._id), p]));
  const products = productIds
    .filter((id) => byId.has(id))
    .map((id) => ({ productId: id, name: byId.get(id).name, cost: round2(byId.get(id).totalCost || 0) }));
  return { ...rest, products };
}
