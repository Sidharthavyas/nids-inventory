'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import { api } from '@/lib/api';
import { money } from '@/lib/helpers';

function todayValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function blankForm() {
  return { category: 'Yarn', description: '', amount: '', purchasedAt: todayValue(), note: '' };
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

  const totals = useMemo(() => {
    const now = new Date();
    let total = 0;
    let month = 0;
    for (const expense of expenses) {
      const amount = Number(expense.amount || 0);
      total += amount;
      const date = new Date(expense.purchasedAt);
      if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) month += amount;
    }
    return { total, month };
  }, [expenses]);

  function openAdd() {
    setEditing(null);
    setForm(blankForm());
    setFormError('');
    setOpen(true);
  }

  function openEdit(expense) {
    const date = new Date(expense.purchasedAt);
    const dateValue = Number.isNaN(date.getTime())
      ? todayValue()
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    setEditing(expense);
    setForm({
      category: expense.category || 'Other',
      description: expense.description || '',
      amount: String(expense.amount || ''),
      purchasedAt: dateValue,
      note: expense.note || '',
    });
    setFormError('');
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await api('/api/expenses/' + editing._id, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Expense updated');
      } else {
        await api('/api/expenses', { method: 'POST', body: JSON.stringify(form) });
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
        <p>Yarn, materials, and other purchases in one place.</p>
      </div>

      <button className="btn btn-primary desktop-add" onClick={openAdd} style={{ marginBottom: 20 }}>
        Add expense
      </button>

      {pageError && <div className="notice">{pageError}</div>}

      <div className="link-row">
        <a className="link-btn" href="/api/export?what=expenses">Download CSV</a>
      </div>

      {!loading && (
        <div className="tiles" style={{ marginBottom: 20 }}>
          <div className="tile">
            <p className="tile-label">Total recorded</p>
            <p className="tile-value">{money(totals.total)}</p>
          </div>
          <div className="tile">
            <p className="tile-label">This month</p>
            <p className="tile-value">{money(totals.month)}</p>
          </div>
          <div className="tile">
            <p className="tile-label">Entries</p>
            <p className="tile-value">{expenses.length}</p>
          </div>
        </div>
      )}

      <div className="hint">
        New yarn and materials are recorded here automatically. Use <strong>Add expense</strong> for restocks or any extra purchase.
      </div>

      {loading && (
        <div className="stack">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}

      {!loading && expenses.length === 0 && !pageError && (
        <div className="empty">
          <h3>No expenses yet</h3>
          <p>Your next yarn or material purchase will appear here automatically.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>Add expense</button>
        </div>
      )}

      <div className="stack list-grid">
        {expenses.map((expense) => (
          <article className="item" key={expense._id}>
            <div className="item-top">
              <div>
                <h3 className="item-name">{expense.description}</h3>
                <p className="item-sub">
                  {expense.category} · {new Date(expense.purchasedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>
              <span className="tag">{money(expense.amount)}</span>
            </div>

            {expense.note && <p className="expense-note">{expense.note}</p>}

            <div className="facts">
              <div>
                <p className="fact-label">Entry type</p>
                <p className="fact-value">{expense.sourceType === 'manual' ? 'Manual' : 'Auto'}</p>
              </div>
              <div>
                <p className="fact-label">Category</p>
                <p className="fact-value">{expense.category}</p>
              </div>
            </div>

            <div className="item-actions">
              <button className="btn btn-quiet" onClick={() => openEdit(expense)}>Edit</button>
              <button className="btn btn-danger" onClick={() => remove(expense)}>Delete</button>
            </div>
          </article>
        ))}
      </div>

      <button className="fab" onClick={openAdd}>+ Expense</button>

      {open && (
        <Sheet title={editing ? 'Edit expense' : 'Add expense'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="expense-category">Category</label>
            <select id="expense-category" className="input" value={form.category} onChange={(e) => update('category', e.target.value)}>
              <option value="Yarn">Yarn</option>
              <option value="Material">Material</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="expense-description">What did you buy?</label>
            <input id="expense-description" className="input" value={form.description} placeholder="Pink cotton yarn" onChange={(e) => update('description', e.target.value)} />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="expense-amount">Amount (₹)</label>
              <input id="expense-amount" className="input" type="number" inputMode="decimal" min="0" value={form.amount} placeholder="500" onChange={(e) => update('amount', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="expense-date">Purchase date</label>
              <input id="expense-date" className="input" type="date" value={form.purchasedAt} onChange={(e) => update('purchasedAt', e.target.value)} />
            </div>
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
