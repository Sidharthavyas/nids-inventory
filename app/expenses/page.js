'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import Fab, { PlusIcon } from '@/components/Fab';
import CategoryField from '@/components/CategoryField';
import ExportButton from '@/components/ExportButton';
import { api } from '@/lib/api';
import { money, round2 } from '@/lib/helpers';
import { EXPENSE_CATEGORIES } from '@/lib/validation';
import { monthKey, monthLabel } from '@/lib/money';

// Item kinds offered before you have created any of your own. Type anything else to make a new one.
const STARTER_TYPES = [
  'Safety eyes',
  'Bouquet wrapping sheet',
  'Stuffing',
  'Ribbon',
  'Keychain ring',
  'Gift box',
  'Thank-you card',
  'Courier bag',
  'Crochet hook',
  'Stitch markers',
];

const UNITS = ['pcs', 'pack', 'sheet', 'm', 'cm', 'g', 'kg', 'roll'];

function todayValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function blankItem() {
  return { name: '', type: '', quantity: '1', unit: 'pcs', unitPrice: '' };
}

function blankForm() {
  return { category: 'Material', description: '', amount: '', purchasedAt: todayValue(), note: '', shop: '', itemized: true, items: [blankItem()] };
}

function lineAmount(item) {
  const q = Number(item.quantity || 0);
  const p = Number(item.unitPrice || 0);
  return Number.isFinite(q * p) ? round2(q * p) : 0;
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankForm());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [month, setMonth] = useState('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      setExpenses(await api('/api/expenses'));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Categories and item kinds you have used before come back as choices.
  const categories = useMemo(() => {
    const seen = new Map(EXPENSE_CATEGORIES.map((c) => [c.toLowerCase(), c]));
    for (const e of expenses) if (e.category && !seen.has(e.category.toLowerCase())) seen.set(e.category.toLowerCase(), e.category);
    return [...seen.values()];
  }, [expenses]);

  const itemTypes = useMemo(() => {
    const seen = new Map();
    for (const e of expenses) for (const item of e.items || []) if (item.type) seen.set(item.type.toLowerCase(), item.type);
    for (const t of STARTER_TYPES) if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
    return [...seen.values()];
  }, [expenses]);

  const itemNames = useMemo(() => {
    const seen = new Map();
    for (const e of expenses) for (const item of e.items || []) if (item.name) seen.set(item.name.toLowerCase(), item.name);
    return [...seen.values()];
  }, [expenses]);

  const months = useMemo(() => {
    const keys = new Set(expenses.map((e) => monthKey(e.purchasedAt)).filter(Boolean));
    return [...keys].sort().reverse();
  }, [expenses]);

  const query = search.trim().toLowerCase();
  const shown = expenses.filter((e) => {
    if (month !== 'all' && monthKey(e.purchasedAt) !== month) return false;
    if (category !== 'all' && e.category !== category) return false;
    if (!query) return true;
    const haystack = [e.description, e.note, e.shop, e.category, ...(e.items || []).flatMap((i) => [i.name, i.type])];
    return haystack.some((v) => String(v || '').toLowerCase().includes(query));
  });

  const totals = useMemo(() => {
    const thisMonth = monthKey(new Date());
    let total = 0;
    let current = 0;
    for (const e of expenses) {
      const amount = Number(e.amount || 0);
      total += amount;
      if (monthKey(e.purchasedAt) === thisMonth) current += amount;
    }
    return { total: round2(total), month: round2(current) };
  }, [expenses]);

  const shownTotal = round2(shown.reduce((sum, e) => sum + Number(e.amount || 0), 0));

  function openAdd() {
    setEditing(null);
    setForm(blankForm());
    setFormError('');
    setOpen(true);
  }

  function openEdit(expense) {
    const date = new Date(expense.purchasedAt);
    const dateValue = Number.isNaN(date.getTime()) ? todayValue() : date.toISOString().slice(0, 10);
    const items = (expense.items || []).map((i) => ({
      name: i.name || '',
      type: i.type || '',
      quantity: String(i.quantity ?? 1),
      unit: i.unit || 'pcs',
      unitPrice: String(i.unitPrice ?? ''),
    }));
    setEditing(expense);
    setForm({
      category: expense.category || 'Other',
      description: expense.description || '',
      amount: String(expense.amount || ''),
      purchasedAt: dateValue,
      note: expense.note || '',
      shop: expense.shop || '',
      itemized: items.length > 0,
      items: items.length ? items : [blankItem()],
    });
    setFormError('');
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateItem(index, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  }

  function addItem() {
    setForm((current) => ({ ...current, items: [...current.items, blankItem()] }));
  }

  function removeItem(index) {
    setForm((current) => {
      const items = current.items.filter((_, i) => i !== index);
      return { ...current, items: items.length ? items : [blankItem()] };
    });
  }

  const itemsTotal = round2(form.items.reduce((sum, item) => sum + lineAmount(item), 0));

  async function save() {
    setSaving(true);
    setFormError('');
    const body = {
      category: form.category,
      description: form.description,
      purchasedAt: form.purchasedAt,
      note: form.note,
      shop: form.shop,
      amount: form.itemized ? itemsTotal : form.amount,
      items: form.itemized ? form.items : [],
    };
    try {
      if (editing) {
        await api('/api/expenses/' + editing._id, { method: 'PUT', body: JSON.stringify(body) });
        setToast('Expense updated');
      } else {
        await api('/api/expenses', { method: 'POST', body: JSON.stringify(body) });
        setToast('Expense added');
      }
      setOpen(false);
      load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(expense) {
    if (!window.confirm('Delete this expense entry? This will not change stock.')) return;
    try {
      await api('/api/expenses/' + expense._id, { method: 'DELETE' });
      setToast('Expense deleted');
      load();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Expenses</h1>
        <p>Every purchase, item by item.</p>
      </div>

      <div className="action-row">
        <button className="btn btn-primary desktop-add" onClick={openAdd}>
          <PlusIcon /> Add expense
        </button>
        <ExportButton what="expenses" label="Export" />
        <ExportButton what="expense-items" label="Export items" />
      </div>

      {pageError && <div className="notice">{pageError}</div>}

      {!loading && (
        <div className="tiles" style={{ marginBottom: 18 }}>
          <div className="tile">
            <p className="tile-label">This month</p>
            <p className="tile-value">{money(totals.month)}</p>
          </div>
          <div className="tile">
            <p className="tile-label">All time</p>
            <p className="tile-value">{money(totals.total)}</p>
            <p className="tile-note">{expenses.length} entries</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="stack">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}

      {!loading && expenses.length === 0 && !pageError && (
        <div className="empty">
          <h3>No expenses yet</h3>
          <p>Add a purchase with each thing you bought — safety eyes, wrapping sheets, anything. New yarn and materials are recorded here automatically too.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>Add expense</button>
        </div>
      )}

      {!loading && expenses.length > 0 && (
        <>
          <input
            className="input search"
            type="search"
            value={search}
            placeholder="Search item, shop or note"
            aria-label="Search expenses"
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="filter-row">
            <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
              <option value="all">All months</option>
              {months.map((key) => (
                <option key={key} value={key}>{monthLabel(key)}</option>
              ))}
            </select>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          {(month !== 'all' || category !== 'all' || query) && (
            <p className="filter-total">
              {shown.length} {shown.length === 1 ? 'entry' : 'entries'} · <strong>{money(shownTotal)}</strong>
            </p>
          )}
          {shown.length === 0 && (
            <div className="empty slim">
              <p>Nothing matches.</p>
            </div>
          )}
        </>
      )}

      <div className="stack list-grid">
        {shown.map((expense) => (
          <article className="item" key={expense._id}>
            <div className="item-top">
              <div className="item-head">
                <h3 className="item-name">{expense.description}</h3>
                <p className="item-sub">
                  {expense.category} ·{' '}
                  {new Date(expense.purchasedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  {expense.shop ? ' · ' + expense.shop : ''}
                  {expense.sourceType !== 'manual' ? ' · auto' : ''}
                </p>
              </div>
              <span className="tag amount-tag">{money(expense.amount)}</span>
            </div>

            {(expense.items || []).length > 0 && (
              <ul className="expense-items">
                {expense.items.map((item, i) => (
                  <li key={i}>
                    <span>
                      <strong>{item.name}</strong>
                      {item.type && <em> · {item.type}</em>}
                      <small>
                        {item.quantity} {item.unit} × {money(item.unitPrice)}
                      </small>
                    </span>
                    <span>{money(item.amount)}</span>
                  </li>
                ))}
              </ul>
            )}

            {expense.note && <p className="expense-note">{expense.note}</p>}

            <div className="item-actions">
              <button className="btn btn-quiet" onClick={() => openEdit(expense)}>Edit</button>
              <button className="btn btn-danger" onClick={() => remove(expense)}>Delete</button>
            </div>
          </article>
        ))}
      </div>

      <Fab onClick={openAdd} label="Add expense" />

      {open && (
        <Sheet title={editing ? 'Edit expense' : 'Add expense'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field-row">
            <CategoryField
              id="expense-category"
              value={form.category}
              onChange={(v) => update('category', v)}
              categories={categories}
              placeholder="New category, e.g. Gifting"
            />
            <div className="field">
              <label htmlFor="expense-date">Purchase date</label>
              <input id="expense-date" className="input" type="date" value={form.purchasedAt} onChange={(e) => update('purchasedAt', e.target.value)} />
            </div>
          </div>

          <div className="segmented small" role="tablist" aria-label="How to enter">
            <button type="button" role="tab" aria-selected={form.itemized} className={form.itemized ? 'on' : ''} onClick={() => update('itemized', true)}>
              Item by item
            </button>
            <button type="button" role="tab" aria-selected={!form.itemized} className={!form.itemized ? 'on' : ''} onClick={() => update('itemized', false)}>
              One amount
            </button>
          </div>

          {form.itemized ? (
            <>
              <datalist id="expense-item-types">
                {itemTypes.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <datalist id="expense-item-names">
                {itemNames.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              {form.items.map((item, index) => (
                <div className="line" key={index}>
                  <div className="field">
                    <label htmlFor={'item-name-' + index}>Item {index + 1}</label>
                    <input
                      id={'item-name-' + index}
                      className="input"
                      list="expense-item-names"
                      value={item.name}
                      placeholder="Safety eyes 12 mm"
                      onChange={(e) => updateItem(index, 'name', e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={'item-type-' + index}>Kind (pick or type a new one)</label>
                    <input
                      id={'item-type-' + index}
                      className="input"
                      list="expense-item-types"
                      value={item.type}
                      placeholder="Safety eyes, Bouquet wrapping sheet…"
                      onChange={(e) => updateItem(index, 'type', e.target.value)}
                    />
                  </div>
                  <div className="field-row three">
                    <div className="field">
                      <label htmlFor={'item-qty-' + index}>Qty</label>
                      <input id={'item-qty-' + index} className="input" type="number" inputMode="decimal" min="0" value={item.quantity} onChange={(e) => updateItem(index, 'quantity', e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor={'item-unit-' + index}>Unit</label>
                      <select id={'item-unit-' + index} className="input" value={item.unit} onChange={(e) => updateItem(index, 'unit', e.target.value)}>
                        {(UNITS.includes(item.unit) ? UNITS : [item.unit, ...UNITS]).map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={'item-price-' + index}>₹ each</label>
                      <input id={'item-price-' + index} className="input" type="number" inputMode="decimal" min="0" value={item.unitPrice} placeholder="2" onChange={(e) => updateItem(index, 'unitPrice', e.target.value)} />
                    </div>
                  </div>
                  <div className="line-foot">
                    <span>= {money(lineAmount(item))}</span>
                    <button type="button" className="text-button danger-text" onClick={() => removeItem(index)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" className="add-line" onClick={addItem}>
                + Add another item
              </button>
              <div className="hint" style={{ marginTop: 14 }}>
                Total <strong>{money(itemsTotal)}</strong> for {form.items.filter((i) => i.name.trim()).length} item(s)
              </div>
              <div className="field">
                <label htmlFor="expense-description">Title (optional)</label>
                <input id="expense-description" className="input" value={form.description} placeholder="Leave blank to use the item names" onChange={(e) => update('description', e.target.value)} />
              </div>
            </>
          ) : (
            <div className="field-row">
              <div className="field">
                <label htmlFor="expense-description">What did you buy?</label>
                <input id="expense-description" className="input" value={form.description} placeholder="Pink cotton yarn" onChange={(e) => update('description', e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="expense-amount">Amount (₹)</label>
                <input id="expense-amount" className="input" type="number" inputMode="decimal" min="0" value={form.amount} placeholder="500" onChange={(e) => update('amount', e.target.value)} />
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="expense-shop">Shop (optional)</label>
            <input id="expense-shop" className="input" value={form.shop} placeholder="Where you bought it" onChange={(e) => update('shop', e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="expense-note">Note (optional)</label>
            <textarea id="expense-note" className="input textarea" value={form.note} placeholder="Restock for new orders" onChange={(e) => update('note', e.target.value)} />
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}</button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)} disabled={saving}>Cancel</button>
          </div>
        </Sheet>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}
