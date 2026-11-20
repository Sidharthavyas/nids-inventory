'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import ExportButton from '@/components/ExportButton';
import { api } from '@/lib/api';
import { money } from '@/lib/helpers';
import { formatDate, groupByPerson, looksLikeSamePerson } from '@/lib/customers';

const SORTS = [
  ['spent', 'Most spent'],
  ['orders', 'Most orders'],
  ['recent', 'Recent'],
];

export default function RegularsPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [onlyRepeat, setOnlyRepeat] = useState(false);
  const [openKey, setOpenKey] = useState(null);

  // Rename / merge sheet
  const [renaming, setRenaming] = useState(null);
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      setCustomers(await api('/api/customers'));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const people = useMemo(() => groupByPerson(customers), [customers]);

  // For each person, other names that look like a typo of theirs (Dhruv / Dhurv).
  const similar = useMemo(() => {
    const map = new Map();
    for (const a of people) {
      const matches = people.filter((b) => b.key !== a.key && looksLikeSamePerson(a.key, b.key));
      if (matches.length) map.set(a.key, matches);
    }
    return map;
  }, [people]);

  const query = search.trim().toLowerCase();
  const shown = people
    .filter((p) => (!onlyRepeat || p.count >= 2) && (!query || p.key.includes(query)))
    .sort((a, b) => {
      if (sort === 'orders') return b.count - a.count || b.spent - a.spent;
      if (sort === 'recent') return b.last - a.last;
      return b.spent - a.spent || b.count - a.count;
    });

  const repeatCount = people.filter((p) => p.count >= 2).length;
  const repeatShare = people.length ? Math.round((repeatCount / people.length) * 100) : 0;

  function openRename(person, suggested) {
    setRenaming({ person, merge: suggested || null });
    setNewName(suggested ? suggested.name : person.name);
    setRenameError('');
  }

  async function saveRename() {
    const name = newName.trim();
    if (!name) {
      setRenameError('Enter a name.');
      return;
    }
    setRenameSaving(true);
    setRenameError('');
    try {
      const ids = renaming.person.orders.map((c) => c._id);
      const result = await api('/api/customers', { method: 'PATCH', body: JSON.stringify({ ids, name }) });
      setToast(result.updated + (result.updated === 1 ? ' order' : ' orders') + ' now under ' + name);
      setRenaming(null);
      setOpenKey(null);
      load();
    } catch (error) {
      setRenameError(error.message);
    } finally {
      setRenameSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Regulars</h1>
        <p>
          {loading
            ? 'Loading…'
            : people.length + ' customers · ' + repeatCount + ' ordered more than once (' + repeatShare + '%)'}
        </p>
      </div>
      <div className="link-row">
        <ExportButton what="customers" label="Export customers CSV" className="link-btn" />
      </div>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" style={{ height: 120 }} />
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      )}

      {!loading && people.length === 0 && !pageError && (
        <div className="empty">
          <h3>No customers yet</h3>
          <p>Once you add orders, the people who ordered show up here.</p>
          <Link href="/customers" className="btn btn-primary btn-block">
            Go to orders
          </Link>
        </div>
      )}

      {!loading && people.length > 0 && (
        <>
          <input
            className="input search"
            type="search"
            value={search}
            placeholder="Search a name"
            aria-label="Search customers"
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="chips" role="tablist" aria-label="Sort customers">
            {SORTS.map(([key, label]) => (
              <button key={key} role="tab" aria-selected={sort === key} className={sort === key ? 'chip on' : 'chip'} onClick={() => setSort(key)}>
                {label}
              </button>
            ))}
            <button className={onlyRepeat ? 'chip on' : 'chip'} aria-pressed={onlyRepeat} onClick={() => setOnlyRepeat(!onlyRepeat)}>
              Repeat only <span>{repeatCount}</span>
            </button>
          </div>
          {shown.length === 0 && (
            <div className="empty slim">
              <p>No one matches.</p>
            </div>
          )}
        </>
      )}

      <div className="stack list-grid">
        {shown.map((p, index) => {
          const isOpen = openKey === p.key;
          const lookalikes = similar.get(p.key) || [];
          return (
            <article className="item" key={p.key}>
              <div className="item-top">
                <div className="item-head">
                  <h3 className="item-name">
                    {sort === 'spent' && !query && !onlyRepeat ? index + 1 + '. ' : ''}
                    {p.name}
                  </h3>
                  <p className="item-sub">
                    {p.count} {p.count === 1 ? 'order' : 'orders'}
                    {p.last ? ' · last ' + formatDate(p.last, true) : ''}
                    {p.phone ? ' · ' + p.phone : ''}
                  </p>
                </div>
                <span className={'tag' + (p.count >= 2 ? ' done' : '')}>{money(p.spent)}</span>
              </div>

              {lookalikes.length > 0 && (
                <div className="lookalike">
                  {lookalikes.map((other) => (
                    <p key={other.key}>
                      Looks like <strong>{other.name}</strong> ({other.count} {other.count === 1 ? 'order' : 'orders'}).{' '}
                      <button className="link-btn" onClick={() => openRename(p, other)}>
                        Merge into {other.name}
                      </button>
                    </p>
                  ))}
                </div>
              )}

              {isOpen && (
                <ul className="person-orders">
                  {p.orders.map((c) => (
                    <li key={c._id}>
                      <span>
                        {c.itemName.split('\n')[0]}
                        <small>
                          {' '}
                          · {c.orderDate ? formatDate(c.orderDate, true) : 'no date'} · {c.status}
                        </small>
                      </span>
                      <span>{money(c.price)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="item-actions wrap">
                <button className="btn btn-quiet" onClick={() => setOpenKey(isOpen ? null : p.key)}>
                  {isOpen ? 'Hide orders' : 'Show orders'}
                </button>
                <Link className="btn btn-quiet" href={'/customers?q=' + encodeURIComponent(p.name)}>
                  Open in orders
                </Link>
                <button className="btn btn-quiet" onClick={() => openRename(p)}>
                  Rename
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {renaming && (
        <Sheet title={renaming.merge ? 'Merge customers' : 'Rename customer'} onClose={() => setRenaming(null)}>
          <p className="sheet-intro">
            {renaming.merge
              ? 'All ' + renaming.person.orders.length + ' orders under "' + renaming.person.name + '" will move to the name below, joining ' + renaming.merge.name + '.'
              : 'Changes the name on all ' + renaming.person.orders.length + ' orders of ' + renaming.person.name + '. Type an existing name to merge them.'}
          </p>
          {renameError && <div className="form-error">{renameError}</div>}
          <div className="field">
            <label htmlFor="r-name">Name</label>
            <input id="r-name" className="input" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </div>
          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={saveRename} disabled={renameSaving}>
              {renameSaving ? 'Saving…' : renaming.merge ? 'Merge' : 'Save name'}
            </button>
            <button className="btn btn-quiet" onClick={() => setRenaming(null)} disabled={renameSaving}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}
