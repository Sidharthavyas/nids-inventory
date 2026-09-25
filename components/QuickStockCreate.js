'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { materialCategories, unitShort } from '@/lib/categories';
import YarnTypeField from '@/components/YarnTypeField';
import CategoryField from '@/components/CategoryField';
import UnitPicker from '@/components/UnitPicker';

const yarnBlank = { name: '', type: '', color: '', weight: '100', price: '', quantity: '' };
const materialBlank = { name: '', type: '', unit: 'pcs', quantity: '', price: '', packSize: '1' };

export default function QuickStockCreate({ kind, onCreated, onCancel, materials = [] }) {
  const [form, setForm] = useState(kind === 'yarn' ? yarnBlank : materialBlank);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const item = await api(kind === 'yarn' ? '/api/yarns' : '/api/materials', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onCreated(item);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  if (kind === 'material') {
    const unit = unitShort(form.unit);
    return (
      <div className="quick-create">
        <h4>Create material here</h4>
        {error && <div className="form-error">{error}</div>}
        <div className="field">
          <label>Name</label>
          <input className="input" value={form.name} placeholder="Safety eyes 12 mm" onChange={(e) => update('name', e.target.value)} />
        </div>
        <CategoryField
          id="quick-material-category"
          value={form.type}
          categories={materialCategories(materials)}
          onChange={(value) => update('type', value)}
        />
        <UnitPicker value={form.unit} onChange={(value) => update('unit', value)} />
        <div className="field">
          <label>In stock ({unit})</label>
          <input className="input" type="number" inputMode="decimal" min="0" value={form.quantity} placeholder="20" onChange={(e) => update('quantity', e.target.value)} />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Price (₹)</label>
            <input className="input" type="number" inputMode="decimal" min="0" value={form.price} placeholder="5" onChange={(e) => update('price', e.target.value)} />
          </div>
          <div className="field">
            <label>For ({unit})</label>
            <input className="input" type="number" inputMode="decimal" min="0" value={form.packSize} placeholder="1" onChange={(e) => update('packSize', e.target.value)} />
          </div>
        </div>
        <div className="quick-create-actions">
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Create material'}</button>
          <button className="btn btn-quiet" onClick={onCancel} disabled={saving}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="quick-create">
      <h4>Create yarn here</h4>
      {error && <div className="form-error">{error}</div>}
      <div className="field">
        <label>Name</label>
        <input className="input" value={form.name} placeholder="Cotton yarn" onChange={(e) => update('name', e.target.value)} />
      </div>
      <YarnTypeField id="quick-yarn-type" value={form.type} onChange={(value) => update('type', value)} />
      <div className="field">
        <label>Colour</label>
        <input className="input" value={form.color} placeholder="Baby pink" onChange={(e) => update('color', e.target.value)} />
      </div>
      <div className="field-row">
        <div className="field">
          <label>Ball weight (g)</label>
          <input className="input" type="number" inputMode="decimal" min="1" value={form.weight} onChange={(e) => update('weight', e.target.value)} />
        </div>
        <div className="field">
          <label>Price a ball (₹)</label>
          <input className="input" type="number" inputMode="decimal" min="0" value={form.price} placeholder="120" onChange={(e) => update('price', e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label>In stock (g)</label>
        <input className="input" type="number" inputMode="decimal" min="0" value={form.quantity} placeholder="500" onChange={(e) => update('quantity', e.target.value)} />
      </div>
      <div className="quick-create-actions">
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Create yarn'}</button>
        <button className="btn btn-quiet" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </div>
  );
}
