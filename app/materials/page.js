'use client';

import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import { api } from '@/lib/api';
import { money } from '@/lib/helpers';

const emptyForm = { name: '', type: '', quantity: '', price: '' };

export default function MaterialsPage() {
  const [materials, setMaterials] = useState([]);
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
      setMaterials(await api('/api/materials'));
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

  function openEdit(material) {
    setEditingId(material._id);
    setForm({
      name: material.name,
      type: material.type,
      quantity: String(material.quantity),
      price: String(material.price),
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
        await api('/api/materials/' + editingId, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Material updated');
      } else {
        await api('/api/materials', { method: 'POST', body: JSON.stringify(form) });
        setToast('Material added');
      }
      setOpen(false);
      load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(material) {
    if (!window.confirm('Delete ' + material.name + '?')) return;
    try {
      await api('/api/materials/' + material._id, { method: 'DELETE' });
      setToast('Material deleted');
      load();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Materials</h1>
        <p>{loading ? 'Loading…' : materials.length + ' kinds of extras'}</p>
      </div>

      <button className="btn btn-primary desktop-add" onClick={openAdd} style={{ marginBottom: 20 }}>
        Add material
      </button>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" style={{ height: 108 }} />
          <div className="skeleton" style={{ height: 108 }} />
        </div>
      )}

      {!loading && materials.length === 0 && !pageError && (
        <div className="empty">
          <h3>Nothing here yet</h3>
          <p>Safety eyes, rings, ribbons, stuffing — everything that is not yarn lives here.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add material
          </button>
        </div>
      )}

      <div className="stack list-grid">
        {materials.map((material) => (
          <article className="item" key={material._id}>
            <div className="item-top">
              <div>
                <h3 className="item-name">{material.name}</h3>
                <p className="item-sub">{material.type}</p>
              </div>
              <span className="tag">{material.quantity} left</span>
            </div>

            <div className="facts">
              <div>
                <p className="fact-label">Price each</p>
                <p className="fact-value">{money(material.price)}</p>
              </div>
              <div>
                <p className="fact-label">Stock value</p>
                <p className="fact-value">{money(material.quantity * material.price)}</p>
              </div>
            </div>

            <div className="item-actions">
              <button className="btn btn-quiet" onClick={() => openEdit(material)}>
                Edit
              </button>
              <button className="btn btn-danger" onClick={() => remove(material)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>

      <button className="fab" onClick={openAdd}>
        + Material
      </button>

      {open && (
        <Sheet title={editingId ? 'Edit material' : 'Add material'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="material-name">Name</label>
            <input
              id="material-name"
              className="input"
              value={form.name}
              placeholder="Safety eyes 12 mm"
              onChange={(e) => update('name', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="material-type">Type</label>
            <input
              id="material-type"
              className="input"
              list="material-types"
              value={form.type}
              placeholder="Safety eyes"
              onChange={(e) => update('type', e.target.value)}
            />
            <datalist id="material-types">
              <option value="Safety eyes" />
              <option value="Keychain rings" />
              <option value="Ribbon" />
              <option value="Stuffing" />
              <option value="Accessory" />
            </datalist>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="material-quantity">In stock</label>
              <input
                id="material-quantity"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.quantity}
                placeholder="40"
                onChange={(e) => update('quantity', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="material-price">Price each (₹)</label>
              <input
                id="material-price"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.price}
                placeholder="8"
                onChange={(e) => update('price', e.target.value)}
              />
            </div>
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add material'}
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
