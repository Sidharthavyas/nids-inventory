'use client';

import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import { api } from '@/lib/api';
import { money, grams } from '@/lib/helpers';

const emptyForm = { name: '', type: '', color: '', weight: '100', price: '', quantity: '' };

export default function YarnPage() {
  const [yarns, setYarns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      setYarns(await api('/api/yarns'));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setFormError('');
    setOpen(true);
  }

  function openEdit(yarn) {
    setEditingId(yarn._id);
    setForm({
      name: yarn.name,
      type: yarn.type,
      color: yarn.color,
      weight: String(yarn.weight),
      price: String(yarn.price),
      quantity: String(yarn.quantity),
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
      if (editingId) {
        await api('/api/yarns/' + editingId, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Yarn updated');
      } else {
        await api('/api/yarns', { method: 'POST', body: JSON.stringify(form) });
        setToast('Yarn added');
      }
      setOpen(false);
      load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(yarn) {
    if (!window.confirm('Delete ' + yarn.name + '?')) return;
    try {
      await api('/api/yarns/' + yarn._id, { method: 'DELETE' });
      setToast('Yarn deleted');
      load();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Yarn</h1>
        <p>{loading ? 'Loading your baskets…' : yarns.length + ' yarns in stock'}</p>
      </div>

      <button className="btn btn-primary desktop-add" onClick={openAdd} style={{ marginBottom: 20 }}>
        Add yarn
      </button>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}

      {!loading && yarns.length === 0 && !pageError && (
        <div className="empty">
          <h3>Your basket is empty</h3>
          <p>Add the first yarn so products can take their grams from it.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add yarn
          </button>
        </div>
      )}

      <div className="stack list-grid">
        {yarns.map((yarn) => (
          <article className="item" key={yarn._id}>
            <div className="item-top">
              <div>
                <h3 className="item-name">{yarn.name}</h3>
                <p className="item-sub">
                  {yarn.color} · {yarn.type}
                </p>
              </div>
              <span className="tag">{grams(yarn.quantity)} left</span>
            </div>

            <div className="facts">
              <div>
                <p className="fact-label">Ball weight</p>
                <p className="fact-value">{grams(yarn.weight)}</p>
              </div>
              <div>
                <p className="fact-label">Price a ball</p>
                <p className="fact-value">{money(yarn.price)}</p>
              </div>
              <div>
                <p className="fact-label">Price a gram</p>
                <p className="fact-value">{money(yarn.price / yarn.weight)}</p>
              </div>
              <div>
                <p className="fact-label">Stock value</p>
                <p className="fact-value">{money((yarn.quantity * yarn.price) / yarn.weight)}</p>
              </div>
            </div>

            <div className="item-actions">
              <button className="btn btn-quiet" onClick={() => openEdit(yarn)}>
                Edit
              </button>
              <button className="btn btn-danger" onClick={() => remove(yarn)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>

      <button className="fab" onClick={openAdd}>
        + Yarn
      </button>

      {open && (
        <Sheet title={editingId ? 'Edit yarn' : 'Add yarn'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="yarn-name">Name</label>
            <input
              id="yarn-name"
              className="input"
              value={form.name}
              placeholder="Cotton yarn"
              onChange={(e) => update('name', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="yarn-type">Type</label>
            <input
              id="yarn-type"
              className="input"
              list="yarn-types"
              value={form.type}
              placeholder="Cotton"
              onChange={(e) => update('type', e.target.value)}
            />
            <datalist id="yarn-types">
              <option value="Cotton" />
              <option value="Acrylic" />
              <option value="Wool" />
              <option value="Velvet" />
              <option value="Chenille" />
              <option value="Blend" />
            </datalist>
          </div>

          <div className="field">
            <label htmlFor="yarn-color">Colour</label>
            <input
              id="yarn-color"
              className="input"
              value={form.color}
              placeholder="Baby pink"
              onChange={(e) => update('color', e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="yarn-weight">Ball weight (g)</label>
              <input
                id="yarn-weight"
                className="input"
                type="number"
                inputMode="decimal"
                min="1"
                value={form.weight}
                onChange={(e) => update('weight', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="yarn-price">Price a ball (₹)</label>
              <input
                id="yarn-price"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.price}
                placeholder="120"
                onChange={(e) => update('price', e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="yarn-quantity">In stock (g)</label>
            <input
              id="yarn-quantity"
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              value={form.quantity}
              placeholder="500"
              onChange={(e) => update('quantity', e.target.value)}
            />
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add yarn'}
            </button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}
