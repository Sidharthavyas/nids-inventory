import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import Product from '@/models/Product';
import Ongoing from '@/models/Ongoing';
import Expense from '@/models/Expense';
import Customer from '@/models/Customer';
import { serverError, round2 } from '@/lib/helpers';
import { YARN_GROUPS, yarnGroup, unitPrice, lowStockLimit } from '@/lib/categories';
import { balance, dueInfo, toISODate, daysBetween, completedSummary, isOpenOrder, groupByPerson } from '@/lib/customers';
import { moneySummary, monthKey } from '@/lib/money';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();

    const [yarns, materials, products, ongoing, expenses, customers] = await Promise.all([
      Yarn.find().lean(),
      Material.find().lean(),
      Product.find().sort({ createdAt: -1 }).lean(),
      Ongoing.find().sort({ updatedAt: -1 }).lean(),
      Expense.find().sort({ purchasedAt: -1 }).lean(),
      Customer.find().lean(),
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
          category: yarn.category || '',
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
          unit: material.unit || 'pcs',
          left: round2(material.quantity),
          used: round2(used.units),
          started: round2(material.quantity + used.units),
          uses: used.finished + used.ongoing,
          finishedUses: used.finished,
          ongoingUses: used.ongoing,
          value: round2(material.quantity * unitPrice(material)),
        };
      })
      .sort((a, b) => a.left - b.left);

    const totalYarnLeft = yarnRows.reduce((sum, row) => sum + row.left, 0);
    const totalYarnUsed = yarnRows.reduce((sum, row) => sum + row.used, 0);
    const now = new Date();
    // Dates are compared in India time, whatever time zone the server runs in.
    const today = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const openCustomers = customers.filter(isOpenOrder);
    // This month in India time (the server runs on UTC).
    const monthExpenses = expenses.filter((expense) => monthKey(expense.purchasedAt) === monthKey(now));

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
        groups: YARN_GROUPS.map((group) => {
          const rows = yarns.filter((y) => yarnGroup(y.type) === group.key);
          return {
            key: group.key,
            label: group.label,
            entries: rows.length,
            left: round2(rows.reduce((sum, y) => sum + y.quantity, 0)),
          };
        }).filter((group) => group.entries > 0),
      },
      materials: {
        entries: materials.length,
        left: round2(materialRows.reduce((sum, row) => sum + row.left, 0)),
        used: round2(materialRows.reduce((sum, row) => sum + row.used, 0)),
        value: round2(materialRows.reduce((sum, row) => sum + row.value, 0)),
        lowStock: materialRows.filter((row) => row.left < lowStockLimit(row.unit)).length,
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
      // Pending orders whose dates need a look today: overdue, due today/tomorrow, aim-to-finish today.
      attention: (() => {
        const rows = [];
        for (const c of customers) {
          if (c.status !== 'Pending') continue;
          const item = String(c.itemName || '').split('\n')[0];
          const due = toISODate(c.dueDate);
          const aim = toISODate(c.completionDate);
          if (due) {
            const days = daysBetween(today, due);
            if (days < 0) rows.push({ id: String(c._id), name: c.name, item, tone: 'late', label: 'Overdue ' + -days + (days === -1 ? ' day' : ' days'), days });
            else if (days === 0) rows.push({ id: String(c._id), name: c.name, item, tone: 'soon', label: 'Due today', days });
            else if (days === 1) rows.push({ id: String(c._id), name: c.name, item, tone: 'soon', label: 'Due tomorrow', days });
          }
          if (aim && (!due || daysBetween(today, due) > 1)) {
            const days = daysBetween(today, aim);
            if (days === 0) rows.push({ id: String(c._id), name: c.name, item, tone: 'plain', label: 'Aim to finish today', days });
            else if (days === 1) rows.push({ id: String(c._id), name: c.name, item, tone: 'plain', label: 'Aim to finish tomorrow', days });
          }
        }
        return rows.sort((a, b) => a.days - b.days).slice(0, 8);
      })(),
      customers: {
        open: openCustomers.length,
        toCollect: round2(openCustomers.reduce((sum, c) => sum + balance(c), 0)),
        overdue: openCustomers.filter((c) => dueInfo(c, today).tone === 'late').length,
        dueThisWeek: openCustomers.filter((c) => {
          const due = toISODate(c.dueDate);
          if (!due) return false;
          const days = daysBetween(today, due);
          return days >= 0 && days <= 7;
        }).length,
        upcoming: openCustomers
          .filter((c) => toISODate(c.dueDate))
          .sort((a, b) => toISODate(a.dueDate).localeCompare(toISODate(b.dueDate)))
          .slice(0, 5)
          .map((c) => ({
            id: String(c._id),
            name: c.name,
            itemName: c.itemName,
            status: c.status,
            dueDate: c.dueDate,
            completionDate: c.completionDate,
            due: dueInfo(c, today),
            balance: balance(c),
          })),
      },
      completed: completedSummary(customers),
      money: moneySummary(customers, expenses, now),
      regulars: (() => {
        const people = groupByPerson(customers);
        return {
          people: people.length,
          repeat: people.filter((p) => p.count >= 2).length,
          top: people.slice(0, 3).map((p) => ({ key: p.key, name: p.name, count: p.count, spent: p.spent })),
        };
      })(),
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
