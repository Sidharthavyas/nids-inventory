'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import { api } from '@/lib/api';
import { money, grams, round2 } from '@/lib/helpers';

const emptyForm = { name: '', yarnId: '', yarnPercentageUsed: '', hours: '' };

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [yarns, setYarns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [productList, yarnList] = await Promise.all([api('/api/products'), api('/api/yarns')]);
      setProducts(productList);
      setYarns(yarnList);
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
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setOpen(true);
  }

  function openEdit(product) {
    setEditing(product);
    setForm({
      name: product.name,
      yarnId: product.yarnId,
      yarnPercentageUsed: String(product.yarnPercentageUsed),
      hours: String(product.hours),
    });
    setFormError('');
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  const selectedYarn = yarns.find((yarn) => yarn._id === form.yarnId);

  // While editing, the grams this product already took are counted as available
  // again — that is exactly what the server does before it re-deducts.
  const availableGrams = selectedYarn
    ? round2(
        selectedYarn.quantity +
          (editing && editing.yarnId === selectedYarn._id ? editing.yarnQuantityUsed : 0)
      )
    : 0;

  const percentage = Number(form.yarnPercentageUsed);
  const previewGrams =
    selectedYarn && Number.isFinite(percentage) && percentage > 0 && percentage <= 100
      ? round2((percentage / 100) * availableGrams)
      : null;
  const previewCost =
    previewGrams === null ? null : round2((previewGrams * selectedYarn.price) / selectedYarn.weight);

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await api('/api/products/' + editing._id, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Product updated, yarn adjusted');
      } else {
        await api('/api/products', { method: 'POST', body: JSON.stringify(form) });
        setToast('Product added, yarn deducted');
      }
      setOpen(false);
      load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(product) {
    if (!window.confirm('Delete ' + product.name + '? Its ' + grams(product.yarnQuantityUsed) + ' goes back to stock.')) {
      return;
    }
    try {
      await api('/api/products/' + product._id, { method: 'DELETE' });
      setToast('Product deleted, yarn returned');
      load();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Products</h1>
        <p>{loading ? 'Loading…' : products.length + ' pieces made'}</p>
      </div>

      <button
        className="btn btn-primary desktop-add"
        onClick={openAdd}
        disabled={yarns.length === 0}
        style={{ marginBottom: 20 }}
      >
        Add product
      </button>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}

      {!loading && yarns.length === 0 && (
        <div className="empty">
          <h3>Add yarn first</h3>
          <p>A product takes its yarn from your basket, so there needs to be something in it.</p>
          <Link href="/yarn" className="btn btn-primary btn-block">
            Go to yarn
          </Link>
        </div>
      )}

      {!loading && yarns.length > 0 && products.length === 0 && !pageError && (
        <div className="empty">
          <h3>No products yet</h3>
          <p>Add a finished piece and its yarn comes out of stock straight away.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add product
          </button>
        </div>
      )}

      <div className="stack list-grid">
        {products.map((product) => (
          <article className="item" key={product._id}>
            <div className="item-top">
              <div>
                <h3 className="item-name">{product.name}</h3>
                <p className="item-sub">
                  {product.yarnName} · {product.yarnType}
                </p>
              </div>
              <span className="tag">{product.yarnPercentageUsed}% used</span>
            </div>

            <div className="facts">
              <div>
                <p className="fact-label">Yarn used</p>
                <p className="fact-value">{grams(product.yarnQuantityUsed)}</p>
              </div>
              <div>
                <p className="fact-label">Yarn cost</p>
                <p className="fact-value">{money(product.yarnCost)}</p>
              </div>
              <div>
                <p className="fact-label">Hours</p>
                <p className="fact-value">{product.hours} h</p>
              </div>
              <div>
                <p className="fact-label">Made on</p>
                <p className="fact-value">
                  {new Date(product.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </p>
              </div>
            </div>

            <div className="item-actions">
              <button className="btn btn-quiet" onClick={() => openEdit(product)}>
                Edit
              </button>
              <button className="btn btn-danger" onClick={() => remove(product)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>

      {yarns.length > 0 && (
        <button className="fab" onClick={openAdd}>
          + Product
        </button>
      )}

      {open && (
        <Sheet title={editing ? 'Edit product' : 'Add product'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="product-name">Name</label>
            <input
              id="product-name"
              className="input"
              value={form.name}
              placeholder="Bunny keychain"
              onChange={(e) => update('name', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="product-yarn">Yarn</label>
            <select
              id="product-yarn"
              className="input"
              value={form.yarnId}
              onChange={(e) => update('yarnId', e.target.value)}
            >
              <option value="">Choose a yarn</option>
              {yarns.map((yarn) => (
                <option key={yarn._id} value={yarn._id}>
                  {yarn.name} · {yarn.color} ({grams(yarn.quantity)} left)
                </option>
              ))}
            </select>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="product-percentage">Yarn used (%)</label>
              <input
                id="product-percentage"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                max="100"
                value={form.yarnPercentageUsed}
                placeholder="25"
                onChange={(e) => update('yarnPercentageUsed', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="product-hours">Hours</label>
              <input
                id="product-hours"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.hours}
                placeholder="3"
                onChange={(e) => update('hours', e.target.value)}
              />
            </div>
          </div>

          {selectedYarn && (
            <div className="hint">
              {previewGrams === null ? (
                <>
                  {grams(availableGrams)} of {selectedYarn.name} available. Enter a percentage
                  between 0 and 100 to see how much that takes.
                </>
              ) : (
                <>
                  Takes <strong>{grams(previewGrams)}</strong> of {availableGrams} g, costing{' '}
                  <strong>{money(previewCost)}</strong>. Leaves{' '}
                  <strong>{grams(round2(availableGrams - previewGrams))}</strong> in stock.
                </>
              )}
            </div>
          )}

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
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
