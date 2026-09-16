'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import QuickStockCreate from '@/components/QuickStockCreate';
import { api } from '@/lib/api';
import { grams, money, round2 } from '@/lib/helpers';

const emptyForm = {
  customerName: '',
  address: '',
  productName: '',
  status: 'Making',
  orderAmount: '',
  amountPaid: '0',
  hours: '0',
  yarns: [],
  materials: [],
  updateNote: '',
};

function paymentLabel(orderAmount, amountPaid) {
  const total = Number(orderAmount || 0);
  const paid = Number(amountPaid || 0);
  if (total > 0 && paid >= total) return 'Paid';
  if (paid > 0) return 'Advance paid';
  return 'Not paid';
}

export default function OngoingPage() {
  const [ongoing, setOngoing] = useState([]);
  const [yarns, setYarns] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [quickYarn, setQuickYarn] = useState(false);
  const [quickMaterial, setQuickMaterial] = useState(false);
  const [pageQuick, setPageQuick] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [ongoingList, yarnList, materialList] = await Promise.all([
        api('/api/ongoing'),
        api('/api/yarns'),
        api('/api/materials'),
      ]);
      setOngoing(ongoingList);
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
    setForm({ ...emptyForm, yarns: [], materials: [] });
    setFormError('');
    setQuickYarn(false);
    setQuickMaterial(false);
    setOpen(true);
  }

  function openEdit(work) {
    setEditing(work);
    setForm({
      customerName: work.customerName || '',
      address: work.address || '',
      productName: work.productName || '',
      status: work.status || 'Making',
      orderAmount: String(work.orderAmount || 0),
      amountPaid: String(work.amountPaid || 0),
      hours: String(work.hours || 0),
      yarns: (work.yarns || []).map((line) => ({
        yarnId: String(line.yarnId),
        percentageUsed: String(line.percentageUsed),
      })),
      materials: (work.materials || []).map((line) => ({
        materialId: String(line.materialId),
        quantityUsed: String(line.quantityUsed),
      })),
      updateNote: '',
    });
    setFormError('');
    setQuickYarn(false);
    setQuickMaterial(false);
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateRow(listName, index, field, value) {
    setForm((current) => ({
      ...current,
      [listName]: current[listName].map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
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

  function availableYarn(yarn) {
    if (!yarn) return 0;
    const old = editing && (editing.yarns || []).find((line) => String(line.yarnId) === yarn._id);
    return round2(yarn.quantity + (old ? old.quantityUsed : 0));
  }

  function availableMaterial(material) {
    if (!material) return 0;
    const old = editing && (editing.materials || []).find((line) => String(line.materialId) === material._id);
    return round2(material.quantity + (old ? old.quantityUsed : 0));
  }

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

  const yarnCost = round2(yarnPreview.reduce((sum, row) => sum + (row?.cost || 0), 0));
  const materialCost = round2(materialPreview.reduce((sum, row) => sum + (row?.cost || 0), 0));
  const amountLeft = round2(Math.max(0, Number(form.orderAmount || 0) - Number(form.amountPaid || 0)));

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

  function selectNewMaterial(item) {
    setMaterials((current) => [item, ...current]);
    setForm((current) => {
      const rows = [...current.materials];
      const emptyIndex = rows.findIndex((row) => !row.materialId);
      if (emptyIndex >= 0) rows[emptyIndex] = { ...rows[emptyIndex], materialId: item._id };
      else rows.push({ materialId: item._id, quantityUsed: '' });
      return { ...current, materials: rows };
    });
    setQuickMaterial(false);
    setToast('Material created and selected');
  }

  function addPageYarn(item) {
    setYarns((current) => [item, ...current]);
    setPageQuick('');
    setToast('Yarn created');
  }

  function addPageMaterial(item) {
    setMaterials((current) => [item, ...current]);
    setPageQuick('');
    setToast('Material created');
  }

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await api('/api/ongoing/' + editing._id, { method: 'PUT', body: JSON.stringify(form) });
        setToast('Ongoing work updated, stock adjusted');
      } else {
        await api('/api/ongoing', { method: 'POST', body: JSON.stringify(form) });
        setToast('Ongoing work added, stock updated');
      }
      setOpen(false);
      load();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(work) {
    if (!window.confirm('Delete this ongoing work? Its yarn and materials will return to stock.')) return;
    try {
      await api('/api/ongoing/' + work._id, { method: 'DELETE' });
      setToast('Ongoing work deleted, stock returned');
      load();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Ongoing making</h1>
        <p>{loading ? 'Loading…' : ongoing.length + ' active ' + (ongoing.length === 1 ? 'order' : 'orders')}</p>
      </div>

      <div className="quick-actions">
        <button className="btn btn-primary" onClick={openAdd}>+ Ongoing</button>
        <Link className="btn btn-quiet" href="/products?new=1">+ Product</Link>
        <button className="btn btn-quiet" onClick={() => setPageQuick(pageQuick === 'yarn' ? '' : 'yarn')}>+ Yarn</button>
        <button className="btn btn-quiet" onClick={() => setPageQuick(pageQuick === 'material' ? '' : 'material')}>+ Material</button>
      </div>

      {pageQuick === 'yarn' && <QuickStockCreate kind="yarn" onCreated={addPageYarn} onCancel={() => setPageQuick('')} />}
      {pageQuick === 'material' && <QuickStockCreate kind="material" onCreated={addPageMaterial} onCancel={() => setPageQuick('')} />}

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}

      {!loading && ongoing.length === 0 && !pageError && (
        <div className="empty">
          <h3>Nothing ongoing right now</h3>
          <p>Add a customer order and track payment, materials, yarn usage, and updates together.</p>
          <button className="btn btn-primary btn-block" onClick={openAdd}>Add ongoing work</button>
        </div>
      )}

      <div className="stack list-grid">
        {ongoing.map((work) => {
          const left = round2((work.orderAmount || 0) - (work.amountPaid || 0));
          return (
            <article className="item" key={work._id}>
              <div className="item-top">
                <div>
                  <h3 className="item-name">{work.productName}</h3>
                  <p className="item-sub">{work.customerName} · {work.status}</p>
                </div>
                <span className="tag">{money(left)} left</span>
              </div>

              <div className="used-list">
                {(work.yarns || []).map((line) => (
                  <div className="used-row" key={String(line.yarnId)}>
                    <span>{line.yarnName}<small> {line.percentageUsed}%</small></span>
                    <span>{grams(line.quantityUsed)} · {money(line.cost)}</span>
                  </div>
                ))}
                {(work.materials || []).map((line) => (
                  <div className="used-row material" key={String(line.materialId)}>
                    <span>{line.materialName}<small> ×{line.quantityUsed}</small></span>
                    <span>{money(line.cost)}</span>
                  </div>
                ))}
                {(work.yarns || []).length === 0 && (work.materials || []).length === 0 && (
                  <p className="item-sub">No stock usage added yet.</p>
                )}
              </div>

              <div className="facts">
                <div>
                  <p className="fact-label">Order amount</p>
                  <p className="fact-value">{money(work.orderAmount)}</p>
                </div>
                <div>
                  <p className="fact-label">Paid</p>
                  <p className="fact-value">{money(work.amountPaid)}</p>
                </div>
                <div>
                  <p className="fact-label">Payment</p>
                  <p className="fact-value">{paymentLabel(work.orderAmount, work.amountPaid)}</p>
                </div>
                <div>
                  <p className="fact-label">Stock cost used</p>
                  <p className="fact-value">{money(work.totalCost || 0)}</p>
                </div>
              </div>

              <div className="item-actions three-actions">
                <button className="btn btn-quiet" onClick={() => setViewing(work)}>View</button>
                <button className="btn btn-quiet" onClick={() => openEdit(work)}>Edit</button>
                <button className="btn btn-danger" onClick={() => remove(work)}>Delete</button>
              </div>
            </article>
          );
        })}
      </div>

      <button className="fab" onClick={openAdd}>+ Ongoing</button>

      {open && (
        <Sheet title={editing ? 'Edit ongoing work' : 'Add ongoing work'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="ongoing-customer">Customer name</label>
            <input id="ongoing-customer" className="input" value={form.customerName} placeholder="Customer name" onChange={(e) => update('customerName', e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="ongoing-address">Address</label>
            <textarea id="ongoing-address" className="input textarea" value={form.address} placeholder="Delivery address" onChange={(e) => update('address', e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="ongoing-product">Product we are making</label>
            <input id="ongoing-product" className="input" value={form.productName} placeholder="Crochet bouquet" onChange={(e) => update('productName', e.target.value)} />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="ongoing-status">Status</label>
              <select id="ongoing-status" className="input" value={form.status} onChange={(e) => update('status', e.target.value)}>
                <option value="Making">Making</option>
                <option value="Waiting">Waiting</option>
                <option value="Ready">Ready</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ongoing-hours">Hours so far</label>
              <input id="ongoing-hours" className="input" type="number" inputMode="decimal" min="0" value={form.hours} onChange={(e) => update('hours', e.target.value)} />
            </div>
          </div>

          <h3 className="subhead">Payment</h3>
          <div className="field-row">
            <div className="field">
              <label htmlFor="ongoing-total">Order amount (₹)</label>
              <input id="ongoing-total" className="input" type="number" inputMode="decimal" min="0" value={form.orderAmount} placeholder="1500" onChange={(e) => update('orderAmount', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ongoing-paid">Amount received (₹)</label>
              <input id="ongoing-paid" className="input" type="number" inputMode="decimal" min="0" value={form.amountPaid} placeholder="500" onChange={(e) => update('amountPaid', e.target.value)} />
            </div>
          </div>
          <div className="hint">
            <strong>{paymentLabel(form.orderAmount, form.amountPaid)}</strong> · {money(amountLeft)} left to receive
          </div>

          <div className="section-inline-head">
            <h3 className="subhead">Yarn used so far</h3>
            <button className="text-button" onClick={() => setQuickYarn((value) => !value)}>+ Create yarn</button>
          </div>

          {quickYarn && <QuickStockCreate kind="yarn" onCreated={selectNewYarn} onCancel={() => setQuickYarn(false)} />}

          {form.yarns.map((row, index) => {
            const preview = yarnPreview[index];
            return (
              <div className="line" key={'yarn-' + index}>
                <div className="field">
                  <label>Yarn {index + 1}</label>
                  <select className="input" value={row.yarnId} onChange={(e) => updateRow('yarns', index, 'yarnId', e.target.value)}>
                    <option value="">Choose a yarn</option>
                    {yarns.map((yarn) => <option key={yarn._id} value={yarn._id}>{yarn.name} · {yarn.color} ({grams(yarn.quantity)} left)</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Percentage used</label>
                  <input className="input" type="number" inputMode="decimal" min="0" max="100" value={row.percentageUsed} placeholder="25" onChange={(e) => updateRow('yarns', index, 'percentageUsed', e.target.value)} />
                </div>
                {preview && <p className="line-note">{preview.quantity === null ? grams(preview.available) + ' available' : 'Takes ' + grams(preview.quantity) + ' · ' + money(preview.cost) + ' · leaves ' + grams(round2(preview.available - preview.quantity))}</p>}
                <button className="line-remove" onClick={() => removeRow('yarns', index)}>Remove this yarn</button>
              </div>
            );
          })}
          <button className="add-line" onClick={() => addRow('yarns', { yarnId: '', percentageUsed: '' })}>+ Add yarn usage</button>

          <div className="section-inline-head">
            <h3 className="subhead">Materials used so far</h3>
            <button className="text-button" onClick={() => setQuickMaterial((value) => !value)}>+ Create material</button>
          </div>

          {quickMaterial && <QuickStockCreate kind="material" onCreated={selectNewMaterial} onCancel={() => setQuickMaterial(false)} />}

          {form.materials.map((row, index) => {
            const preview = materialPreview[index];
            return (
              <div className="line" key={'material-' + index}>
                <div className="field">
                  <label>Material {index + 1}</label>
                  <select className="input" value={row.materialId} onChange={(e) => updateRow('materials', index, 'materialId', e.target.value)}>
                    <option value="">Choose a material</option>
                    {materials.map((material) => <option key={material._id} value={material._id}>{material.name} ({material.quantity} left)</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>How many</label>
                  <input className="input" type="number" inputMode="decimal" min="0" value={row.quantityUsed} placeholder="2" onChange={(e) => updateRow('materials', index, 'quantityUsed', e.target.value)} />
                </div>
                {preview && <p className={preview.short ? 'line-note short' : 'line-note'}>{preview.quantity === null ? preview.available + ' available' : preview.short ? 'Only ' + preview.available + ' available' : 'Costs ' + money(preview.cost) + ' · leaves ' + round2(preview.available - preview.quantity)}</p>}
                <button className="line-remove" onClick={() => removeRow('materials', index)}>Remove this material</button>
              </div>
            );
          })}
          <button className="add-line" onClick={() => addRow('materials', { materialId: '', quantityUsed: '' })}>+ Add material usage</button>

          <div className="summary">
            <div className="summary-row"><span>Yarn cost used</span><span>{money(yarnCost)}</span></div>
            <div className="summary-row"><span>Material cost used</span><span>{money(materialCost)}</span></div>
            <div className="summary-row total"><span>Total stock cost used</span><span>{money(round2(yarnCost + materialCost))}</span></div>
          </div>

          <div className="field" style={{ marginTop: 24 }}>
            <label htmlFor="ongoing-update">Update note {editing ? '(optional)' : '(optional)'}</label>
            <textarea id="ongoing-update" className="input textarea" value={form.updateNote} placeholder="e.g. Body completed, starting flowers" onChange={(e) => update('updateNote', e.target.value)} />
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save update' : 'Add ongoing work'}</button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)} disabled={saving}>Cancel</button>
          </div>
        </Sheet>
      )}

      {viewing && (
        <Sheet title={viewing.productName} onClose={() => setViewing(null)}>
          <div className="detail-block">
            <p className="fact-label">Customer</p>
            <p className="detail-value">{viewing.customerName}</p>
          </div>
          <div className="detail-block">
            <p className="fact-label">Address</p>
            <p className="detail-value preline">{viewing.address}</p>
          </div>

          <div className="facts detail-facts">
            <div><p className="fact-label">Status</p><p className="fact-value">{viewing.status}</p></div>
            <div><p className="fact-label">Payment</p><p className="fact-value">{paymentLabel(viewing.orderAmount, viewing.amountPaid)}</p></div>
            <div><p className="fact-label">Order amount</p><p className="fact-value">{money(viewing.orderAmount)}</p></div>
            <div><p className="fact-label">Left</p><p className="fact-value">{money(round2((viewing.orderAmount || 0) - (viewing.amountPaid || 0)))}</p></div>
          </div>

          <h3 className="subhead">Stock used</h3>
          <div className="used-list view-used-list">
            {(viewing.yarns || []).map((line) => <div className="used-row" key={String(line.yarnId)}><span>{line.yarnName}<small> {line.percentageUsed}%</small></span><span>{grams(line.quantityUsed)} · {money(line.cost)}</span></div>)}
            {(viewing.materials || []).map((line) => <div className="used-row material" key={String(line.materialId)}><span>{line.materialName}<small> ×{line.quantityUsed}</small></span><span>{money(line.cost)}</span></div>)}
            {(viewing.yarns || []).length === 0 && (viewing.materials || []).length === 0 && <p className="item-sub">No stock usage yet.</p>}
          </div>

          <h3 className="subhead">Updates</h3>
          <div className="timeline">
            {[...(viewing.updates || [])].reverse().map((entry, index) => (
              <div className="timeline-item" key={index}>
                <div className="timeline-dot" />
                <div>
                  <p>{entry.note}</p>
                  <small>{entry.status} · {new Date(entry.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>
                </div>
              </div>
            ))}
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={() => { const work = viewing; setViewing(null); openEdit(work); }}>Edit / add update</button>
            <button className="btn btn-quiet" onClick={() => setViewing(null)}>Close</button>
          </div>
        </Sheet>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}
