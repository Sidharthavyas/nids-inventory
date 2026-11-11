'use client';

import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import Fab from '@/components/Fab';
import ExportButton from '@/components/ExportButton';
import { api } from '@/lib/api';
import { money, grams, round2 } from '@/lib/helpers';
import { YARN_GROUPS, groupYarns, yarnCategories, yarnCategoryLabel, NO_YARN_CATEGORY } from '@/lib/categories';
import YarnTypeField from '@/components/YarnTypeField';
import CategoryField from '@/components/CategoryField';

const emptyForm = { name: '', type: '', category: '', color: '', weight: '100', price: '', quantity: '' };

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
  const [filter, setFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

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
    // Adding from inside a section starts the form on that yarn type.
    const group = YARN_GROUPS.find((g) => g.key === filter);
    setForm({
      ...emptyForm,
      type: group && group.type ? group.type : '',
      // Adding while a category is picked starts the form in that category.
      category: categoryFilter !== 'all' && categoryFilter !== NO_YARN_CATEGORY ? categoryFilter : '',
    });
    setFormError('');
    setOpen(true);
  }

  function openEdit(yarn) {
    setEditingId(yarn._id);
    setForm({
      name: yarn.name,
      type: yarn.type,
      category: yarn.category || '',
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

  const categories = yarnCategories(yarns);
  const hasUncategorised = yarns.some((y) => !String(y.category || '').trim());
  const inCategory = (yarn) => categoryFilter === 'all' || yarnCategoryLabel(yarn) === categoryFilter;
  const categoryYarns = yarns.filter(inCategory);

  const groups = groupYarns(categoryYarns);
  // "All" shows every type that has yarn; a single type shows even when empty.
  const shownGroups =
    filter === 'all' ? groups.filter((g) => g.items.length > 0) : groups.filter((g) => g.key === filter);

  // A category picked from the list that no longer has any yarn falls back to All.
  useEffect(() => {
    if (categoryFilter === 'all' || loading) return;
    const stillThere =
      categories.includes(categoryFilter) || (categoryFilter === NO_YARN_CATEGORY && hasUncategorised);
    if (!stillThere) setCategoryFilter('all');
  }, [categoryFilter, categories, hasUncategorised, loading]);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Yarn</h1>
        <p>{loading ? 'Loading your baskets…' : yarns.length + ' yarns in stock'}</p>
      </div>

      <button className="btn btn-primary desktop-add" onClick={openAdd} style={{ marginBottom: 20 }}>
        Add yarn
      </button>

      <div className="link-row">
        <ExportButton what="yarns" label="Export yarn CSV" className="link-btn" />
        <a className="link-btn" href="/export">More exports</a>
      </div>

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

      {!loading && yarns.length > 0 && (
        <div className="chips" role="tablist" aria-label="Yarn type">
          <button
            role="tab"
            aria-selected={filter === 'all'}
            className={filter === 'all' ? 'chip on' : 'chip'}
            onClick={() => setFilter('all')}
          >
            All <span>{categoryYarns.length}</span>
          </button>
          {groups.map((group) => (
            <button
              key={group.key}
              role="tab"
              aria-selected={filter === group.key}
              className={filter === group.key ? 'chip on' : 'chip'}
              onClick={() => setFilter(group.key)}
            >
              {group.label} <span>{group.items.length}</span>
            </button>
          ))}
        </div>
      )}

      {!loading && categories.length > 0 && (
        <div className="field category-filter">
          <label htmlFor="yarn-category-filter">Category</label>
          <select
            id="yarn-category-filter"
            className="input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All categories ({yarns.length})</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name} ({yarns.filter((y) => yarnCategoryLabel(y) === name).length})
              </option>
            ))}
            {hasUncategorised && (
              <option value={NO_YARN_CATEGORY}>
                {NO_YARN_CATEGORY} ({yarns.filter((y) => !String(y.category || '').trim()).length})
              </option>
            )}
          </select>
        </div>
      )}

      {!loading &&
        yarns.length > 0 &&
        categoryFilter !== 'all' &&
        filter === 'all' &&
        shownGroups.length === 0 && (
          <div className="empty slim">
            <p>No yarn in this category.</p>
          </div>
        )}

      {!loading &&
        yarns.length > 0 &&
        shownGroups.map((group) => (
          <section key={group.key} className="group">
            <div className="group-head">
              <h2>{group.label}</h2>
              <p>
                {group.items.length} {group.items.length === 1 ? 'yarn' : 'yarns'} ·{' '}
                {grams(round2(group.items.reduce((sum, y) => sum + y.quantity, 0)))} left
              </p>
            </div>

            {group.items.length === 0 ? (
              <div className="empty slim">
                <p>
                  No {group.label.toLowerCase()}
                  {categoryFilter !== 'all' ? ' in ' + categoryFilter : ' in your basket'} yet.
                </p>
                <button className="btn btn-quiet" onClick={openAdd}>
                  Add {group.key === 'other' ? 'yarn' : group.label.toLowerCase()}
                </button>
              </div>
            ) : (
              <div className="stack list-grid">
                {group.items.map((yarn) => (
                  <YarnCard key={yarn._id} yarn={yarn} onEdit={openEdit} onDelete={remove} />
                ))}
              </div>
            )}
          </section>
        ))}

      <Fab onClick={openAdd} label="Add yarn" />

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

          <YarnTypeField id="yarn-type" value={form.type} onChange={(value) => update('type', value)} />

          <CategoryField
            id="yarn-category"
            value={form.category}
            categories={categories}
            onChange={(value) => update('category', value)}
            emptyLabel="No category"
            placeholder="New category, e.g. Chunky, Baby, Bouquet"
          />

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

function YarnCard({ yarn, onEdit, onDelete }) {
  return (
    <article className="item">
      <div className="item-top">
        <div>
          <h3 className="item-name">{yarn.name}</h3>
          <p className="item-sub">
            {yarn.color} · {yarn.type}
            {yarn.category ? ' · ' + yarn.category : ''}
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
        <button className="btn btn-quiet" onClick={() => onEdit(yarn)}>
          Edit
        </button>
        <button className="btn btn-danger" onClick={() => onDelete(yarn)}>
          Delete
        </button>
      </div>
    </article>
  );
}
