'use client';

import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import Fab from '@/components/Fab';
import ExportButton from '@/components/ExportButton';
import CategoryField from '@/components/CategoryField';
import UnitPicker from '@/components/UnitPicker';
import { api } from '@/lib/api';
import { money, round2 } from '@/lib/helpers';
import { amount, unitPrice, unitShort, materialCategories, OTHER_CATEGORY } from '@/lib/categories';

const emptyForm = { name: '', type: '', unit: 'pcs', quantity: '', price: '', packSize: '1' };

function categoryOf(material) {
  return String(material.type || '').trim() || OTHER_CATEGORY;
}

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
  const [filter, setFilter] = useState('all');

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
    setForm({ ...emptyForm, type: active === 'all' ? '' : active });
    setFormError('');
    setOpen(true);
  }

  function openEdit(material) {
    setEditingId(material._id);
    setForm({
      name: material.name,
      type: material.type,
      unit: material.unit || 'pcs',
      quantity: String(material.quantity),
      price: String(material.price),
      packSize: String(material.packSize || 1),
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

  // Sections only for categories that have something in them.
  const groups = materialCategories(materials)
    .map((name) => ({
      name,
      items: materials.filter((m) => categoryOf(m).toLowerCase() === name.toLowerCase()),
    }))
    .filter((group) => group.items.length > 0);
  // If the chosen category was emptied (last item deleted), fall back to showing all.
  const active = groups.some((g) => g.name === filter) ? filter : 'all';
  const shownGroups = active === 'all' ? groups : groups.filter((g) => g.name === active);

  const formUnit = unitShort(form.unit);
  const perUnit = Number(form.packSize) > 0 && form.price !== '' ? Number(form.price) / Number(form.packSize) : null;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Materials</h1>
        <p>
          {loading
            ? 'Loading…'
            : materials.length + ' kinds of extras in ' + groups.length + (groups.length === 1 ? ' category' : ' categories')}
        </p>
      </div>

      <button className="btn btn-primary desktop-add" onClick={openAdd} style={{ marginBottom: 20 }}>
        Add material
      </button>

      <div className="link-row">
        <ExportButton what="materials" label="Export materials CSV" className="link-btn" />
        <a className="link-btn" href="/export">More exports</a>
      </div>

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
          <p>Safety eyes, wire, ribbons, stuffing — count them in pieces, grams or length.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add material
          </button>
        </div>
      )}

      {!loading && groups.length > 1 && (
        <div className="chips" role="tablist" aria-label="Material category">
          <button
            role="tab"
            aria-selected={active === 'all'}
            className={active === 'all' ? 'chip on' : 'chip'}
            onClick={() => setFilter('all')}
          >
            All <span>{materials.length}</span>
          </button>
          {groups.map((group) => (
            <button
              key={group.name}
              role="tab"
              aria-selected={active === group.name}
              className={active === group.name ? 'chip on' : 'chip'}
              onClick={() => setFilter(group.name)}
            >
              {group.name} <span>{group.items.length}</span>
            </button>
          ))}
        </div>
      )}

      {shownGroups.map((group) => (
        <section key={group.name} className="group">
          <div className="group-head">
            <h2>{group.name}</h2>
            <p>
              {group.items.length} {group.items.length === 1 ? 'item' : 'items'} · worth{' '}
              {money(round2(group.items.reduce((sum, m) => sum + m.quantity * unitPrice(m), 0)))}
            </p>
          </div>

          <div className="stack list-grid">
            {group.items.map((material) => {
              const unit = material.unit || 'pcs';
              return (
                <article className="item" key={material._id}>
                  <div className="item-top">
                    <div>
                      <h3 className="item-name">{material.name}</h3>
                      <p className="item-sub">
                        {categoryOf(material)} · by {unit === 'pcs' ? 'piece' : unitShort(unit)}
                      </p>
                    </div>
                    <span className="tag">{amount(material.quantity, unit)} left</span>
                  </div>

                  <div className="facts">
                    <div>
                      <p className="fact-label">{unit === 'pcs' ? 'Price each' : 'Price a ' + unitShort(unit)}</p>
                      <p className="fact-value">{money(unitPrice(material))}</p>
                    </div>
                    <div>
                      <p className="fact-label">Stock value</p>
                      <p className="fact-value">{money(material.quantity * unitPrice(material))}</p>
                    </div>
                    {Number(material.packSize) > 1 && (
                      <div>
                        <p className="fact-label">Bought as</p>
                        <p className="fact-value">
                          {money(material.price)} / {amount(material.packSize, unit)}
                        </p>
                      </div>
                    )}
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
              );
            })}
          </div>
        </section>
      ))}

      <Fab onClick={openAdd} label="Add material" />

      {open && (
        <Sheet title={editingId ? 'Edit material' : 'Add material'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="material-name">Name</label>
            <input
              id="material-name"
              className="input"
              value={form.name}
              placeholder="Pipe cleaner wire, gold"
              onChange={(e) => update('name', e.target.value)}
            />
          </div>

          <CategoryField
            id="material-type"
            value={form.type}
            categories={materialCategories(materials)}
            onChange={(value) => update('type', value)}
          />

          <UnitPicker value={form.unit} onChange={(value) => update('unit', value)} />

          <div className="field">
            <label htmlFor="material-quantity">In stock ({formUnit})</label>
            <input
              id="material-quantity"
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              value={form.quantity}
              placeholder={form.unit === 'g' ? '500' : form.unit === 'pcs' ? '40' : '10'}
              onChange={(e) => update('quantity', e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="material-price">Price paid (₹)</label>
              <input
                id="material-price"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.price}
                placeholder="250"
                onChange={(e) => update('price', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="material-pack">For how many {formUnit}</label>
              <input
                id="material-pack"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                value={form.packSize}
                placeholder="1"
                onChange={(e) => update('packSize', e.target.value)}
              />
            </div>
          </div>

          <div className="hint">
            {perUnit === null ? (
              <>Enter what you paid and for how much, e.g. ₹250 for 500 g, or ₹8 for 1 piece.</>
            ) : (
              <>
                <strong>{money(perUnit)}</strong> per {form.unit === 'pcs' ? 'piece' : formUnit}
                {form.quantity !== '' && Number(form.quantity) > 0 && (
                  <> · stock worth {money(round2(Number(form.quantity) * perUnit))}</>
                )}
              </>
            )}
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
