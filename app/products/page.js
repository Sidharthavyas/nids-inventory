'use client';

import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import QuickStockCreate from '@/components/QuickStockCreate';
import { api } from '@/lib/api';
import { money, grams, round2 } from '@/lib/helpers';

const emptyForm = {
  name: '',
  hours: '',
  yarns: [{ yarnId: '', percentageUsed: '' }],
  materials: [],
};

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [yarns, setYarns] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [quickYarn, setQuickYarn] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [productList, yarnList, materialList] = await Promise.all([
        api('/api/products'),
        api('/api/yarns'),
        api('/api/materials'),
      ]);
      setProducts(productList);
      setYarns(yarnList);
      setMaterials(materialList);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === '1') {
      openAdd();
    }
  }, []);

  function openAdd() {
    setEditing(null);
    setForm({ ...emptyForm, yarns: [{ yarnId: '', percentageUsed: '' }], materials: [] });
    setFormError('');
    setQuickYarn(false);
    setOpen(true);
  }

  function openEdit(product) {
    setEditing(product);
    setForm({
      name: product.name,
      hours: String(product.hours),
      yarns: (product.yarns || []).map((line) => ({
        yarnId: String(line.yarnId),
        percentageUsed: String(line.percentageUsed),
      })),
      materials: (product.materials || []).map((line) => ({
        materialId: String(line.materialId),
        quantityUsed: String(line.quantityUsed),
      })),
    });
    setFormError('');
    setQuickYarn(false);
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateRow(listName, index, field, value) {
    setForm((current) => {
      const list = current[listName].map((row, i) => (i === index ? { ...row, [field]: value } : row));
      return { ...current, [listName]: list };
    });
  }

  function addRow(listName, blank) {
    setForm((current) => ({ ...current, [listName]: [...current[listName], blank] }));
  }

  function removeRow(listName, index) {
    setForm((current) => ({
      ...current,
      [listName]: current[listName].filter((row, i) => i !== index),
    }));
  }

  // While editing, whatever this product already took counts as available again —
  // that is exactly what the server does before it deducts the new amounts.
  function availableYarn(yarn) {
    if (!yarn) return 0;
    const old = editing && (editing.yarns || []).find((line) => String(line.yarnId) === yarn._id);
    return round2(yarn.quantity + (old ? old.quantityUsed : 0));
  }

  function availableMaterial(material) {
    if (!material) return 0;
    const old =
      editing && (editing.materials || []).find((line) => String(line.materialId) === material._id);
    return round2(material.quantity + (old ? old.quantityUsed : 0));
  }

  // Work out grams and cost for each row as it is typed.
  const yarnPreview = form.yarns.map((row) => {
    const yarn = yarns.find((item) => item._id === row.yarnId);
    if (!yarn) return null;
    const available = availableYarn(yarn);
    const percentage = Number(row.percentageUsed);
    const valid = Number.isFinite(percentage) && percentage > 0 && percentage <= 100;
    const quantity = valid ? round2((percentage / 100) * available) : null;
    return {
      yarn,
      available,
      quantity,
      cost: quantity === null ? null : round2((quantity * yarn.price) / yarn.weight),
    };
  });

  const materialPreview = form.materials.map((row) => {
    const material = materials.find((item) => item._id === row.materialId);
    if (!material) return null;
    const available = availableMaterial(material);
    const quantity = Number(row.quantityUsed);
    const valid = Number.isFinite(quantity) && quantity > 0;
    return {
      material,
      available,
      quantity: valid ? round2(quantity) : null,
      cost: valid ? round2(quantity * material.price) : null,
      short: valid && quantity > available,
    };
  });

  const yarnCost = round2(yarnPreview.reduce((sum, row) => sum + (row && row.cost ? row.cost : 0), 0));
  const materialCost = round2(
    materialPreview.reduce((sum, row) => sum + (row && row.cost ? row.cost : 0), 0)
  );

  function selectNewYarn(item) {
    setYarns((current) => [item, ...current]);
    setForm((current) => {
      const rows = [...current.yarns];
      const emptyIndex = rows.findIndex((row) => !row.yarnId);
      if (emptyIndex >= 0) rows[emptyIndex] = { ...rows[emptyIndex], yarnId: item._id };
      else rows.push({ yarnId: item._id, percentageUsed: '' });
      return { ...current, yarns: rows };
    });
    setQuickYarn(false);
    setToast('Yarn created and selected');
  }

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await api('/api/products/' + editing._id, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Product updated, stock adjusted');
      } else {
        await api('/api/products', { method: 'POST', body: JSON.stringify(form) });
        setToast('Product added, stock deducted');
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
    if (!window.confirm('Delete ' + product.name + '? Everything it used goes back to stock.')) return;
    try {
      await api('/api/products/' + product._id, { method: 'DELETE' });
      setToast('Product deleted, stock returned');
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
          <h3>No yarn in stock yet</h3>
          <p>You can start a product and create the yarn inside the product form.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add product
          </button>
        </div>
      )}

      {!loading && yarns.length > 0 && products.length === 0 && !pageError && (
        <div className="empty">
          <h3>No products yet</h3>
          <p>Add a finished piece and everything it used comes out of stock straight away.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>
            Add product
          </button>
        </div>
      )}

      <div className="stack list-grid">
        {products.map((product) => {
          // Older records, or anything half-saved, might not have these lists.
          const yarnLines = product.yarns || [];
          const materialLines = product.materials || [];

          return (
            <article className="item" key={product._id}>
            <div className="item-top">
              <div>
                <h3 className="item-name">{product.name}</h3>
                <p className="item-sub">
                  {yarnLines.length} {yarnLines.length === 1 ? 'yarn' : 'yarns'}
                  {materialLines.length > 0 ? ' · ' + materialLines.length + ' materials' : ''} ·{' '}
                  {product.hours} h
                </p>
              </div>
              <span className="tag">{money(product.totalCost || 0)}</span>
            </div>

            <div className="used-list">
              {yarnLines.map((line) => (
                <div className="used-row" key={String(line.yarnId)}>
                  <span>
                    {line.yarnName}
                    <small> {line.percentageUsed}%</small>
                  </span>
                  <span>
                    {grams(line.quantityUsed)} · {money(line.cost)}
                  </span>
                </div>
              ))}
              {materialLines.map((line) => (
                <div className="used-row material" key={String(line.materialId)}>
                  <span>
                    {line.materialName}
                    <small> ×{line.quantityUsed}</small>
                  </span>
                  <span>{money(line.cost)}</span>
                </div>
              ))}
            </div>

            <div className="facts">
              <div>
                <p className="fact-label">Yarn cost</p>
                <p className="fact-value">{money(product.yarnCost || 0)}</p>
              </div>
              <div>
                <p className="fact-label">Material cost</p>
                <p className="fact-value">{money(product.materialCost || 0)}</p>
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
          );
        })}
      </div>

      <button className="fab" onClick={openAdd}>
        + Product
      </button>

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
            <label htmlFor="product-hours">Hours spent</label>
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

          <div className="section-inline-head">
            <h3 className="subhead">Yarn used</h3>
            <button className="text-button" onClick={() => setQuickYarn((value) => !value)}>
              + Create yarn
            </button>
          </div>

          {quickYarn && (
            <QuickStockCreate kind="yarn" onCreated={selectNewYarn} onCancel={() => setQuickYarn(false)} />
          )}

          {form.yarns.map((row, index) => {
            const preview = yarnPreview[index];
            return (
              <div className="line" key={'yarn-' + index}>
                <div className="field">
                  <label htmlFor={'yarn-select-' + index}>Yarn {index + 1}</label>
                  <select
                    id={'yarn-select-' + index}
                    className="input"
                    value={row.yarnId}
                    onChange={(e) => updateRow('yarns', index, 'yarnId', e.target.value)}
                  >
                    <option value="">Choose a yarn</option>
                    {yarns.map((yarn) => (
                      <option key={yarn._id} value={yarn._id}>
                        {yarn.name} · {yarn.color} ({grams(yarn.quantity)} left)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={'yarn-pct-' + index}>Percentage used</label>
                  <input
                    id={'yarn-pct-' + index}
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    value={row.percentageUsed}
                    placeholder="25"
                    onChange={(e) => updateRow('yarns', index, 'percentageUsed', e.target.value)}
                  />
                </div>

                {preview && (
                  <p className="line-note">
                    {preview.quantity === null
                      ? grams(preview.available) + ' available'
                      : 'Takes ' +
                        grams(preview.quantity) +
                        ' of ' +
                        preview.available +
                        ' g · ' +
                        money(preview.cost) +
                        ' · leaves ' +
                        grams(round2(preview.available - preview.quantity))}
                  </p>
                )}

                {form.yarns.length > 1 && (
                  <button className="line-remove" onClick={() => removeRow('yarns', index)}>
                    Remove this yarn
                  </button>
                )}
              </div>
            );
          })}

          <button
            className="add-line"
            onClick={() => addRow('yarns', { yarnId: '', percentageUsed: '' })}
          >
            + Add another yarn
          </button>

          <h3 className="subhead">Materials used</h3>

          {materials.length === 0 && (
            <p className="line-note" style={{ marginBottom: 14 }}>
              No materials in stock yet. Add some on the Materials tab first.
            </p>
          )}

          {form.materials.map((row, index) => {
            const preview = materialPreview[index];
            return (
              <div className="line" key={'material-' + index}>
                <div className="field">
                  <label htmlFor={'material-select-' + index}>Material {index + 1}</label>
                  <select
                    id={'material-select-' + index}
                    className="input"
                    value={row.materialId}
                    onChange={(e) => updateRow('materials', index, 'materialId', e.target.value)}
                  >
                    <option value="">Choose a material</option>
                    {materials.map((material) => (
                      <option key={material._id} value={material._id}>
                        {material.name} ({material.quantity} left)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={'material-qty-' + index}>How many</label>
                  <input
                    id={'material-qty-' + index}
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={row.quantityUsed}
                    placeholder="2"
                    onChange={(e) => updateRow('materials', index, 'quantityUsed', e.target.value)}
                  />
                </div>

                {preview && (
                  <p className={preview.short ? 'line-note short' : 'line-note'}>
                    {preview.quantity === null
                      ? preview.available + ' available'
                      : preview.short
                        ? 'Only ' + preview.available + ' available'
                        : 'Costs ' +
                          money(preview.cost) +
                          ' · leaves ' +
                          round2(preview.available - preview.quantity)}
                  </p>
                )}

                <button className="line-remove" onClick={() => removeRow('materials', index)}>
                  Remove this material
                </button>
              </div>
            );
          })}

          {materials.length > 0 && (
            <button
              className="add-line"
              onClick={() => addRow('materials', { materialId: '', quantityUsed: '' })}
            >
              + Add a material
            </button>
          )}

          <div className="summary">
            <div className="summary-row">
              <span>Yarn cost</span>
              <span>{money(yarnCost)}</span>
            </div>
            <div className="summary-row">
              <span>Material cost</span>
              <span>{money(materialCost)}</span>
            </div>
            <div className="summary-row total">
              <span>Total cost</span>
              <span>{money(round2(yarnCost + materialCost))}</span>
            </div>
          </div>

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