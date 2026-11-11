'use client';

import { useMemo, useState } from 'react';
import { downloadFile } from '@/lib/download';
import { monthKey, monthLabel, monthRange, shiftMonth } from '@/lib/money';

const DATASETS = [
  { key: 'monthly', label: 'Monthly revenue', note: 'Revenue, received, shipping, packaging, expenses and profit for each month' },
  { key: 'orders', label: 'Orders', note: 'Every order with price, paid, balance, shipping and packaging' },
  { key: 'customers', label: 'Customers', note: 'One row per person: phone, address, orders, total spent' },
  { key: 'expenses', label: 'Expenses', note: 'Each purchase with its total' },
  { key: 'expense-items', label: 'Expense items', note: 'One row per thing bought (safety eyes, wrapping sheets…)' },
  { key: 'yarns', label: 'Yarn stock', note: 'Every yarn with grams left and stock value' },
  { key: 'materials', label: 'Materials stock', note: 'Every material with amount left and value' },
  { key: 'products', label: 'Products made', note: 'Made pieces with yarn, materials, cost and hours' },
];

// Which datasets the date range applies to, and what date it filters on.
const RANGE_NOTE = {
  monthly: 'order & purchase date',
  orders: 'order date',
  customers: 'order date',
  expenses: 'purchase date',
  'expense-items': 'purchase date',
  yarns: 'date added',
  materials: 'date added',
  products: 'date made',
};

const PRESETS = [
  ['this-month', 'This month'],
  ['last-month', 'Last month'],
  ['last-3', 'Last 3 months'],
  ['this-year', 'This year'],
  ['last-year', 'Last year'],
  ['all', 'All time'],
  ['month', 'Pick a month'],
  ['custom', 'Custom dates'],
];

function isoDay(date) {
  // monthRange returns UTC instants for India-time month edges; shift back to read the India day.
  return new Date(date.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function monthBounds(firstKey, lastKey) {
  const from = isoDay(monthRange(firstKey).start);
  const to = isoDay(new Date(monthRange(lastKey).end.getTime() - 1));
  return { from, to };
}

export default function ExportPage() {
  const current = monthKey(new Date());
  const year = current.slice(0, 4);
  const [preset, setPreset] = useState('this-month');
  const [month, setMonth] = useState(current);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [chosen, setChosen] = useState(() => new Set(['monthly']));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const range = useMemo(() => {
    if (preset === 'this-month') return monthBounds(current, current);
    if (preset === 'last-month') return monthBounds(shiftMonth(current, -1), shiftMonth(current, -1));
    if (preset === 'last-3') return monthBounds(shiftMonth(current, -2), current);
    if (preset === 'this-year') return monthBounds(year + '-01', current);
    if (preset === 'last-year') return monthBounds(Number(year) - 1 + '-01', Number(year) - 1 + '-12');
    if (preset === 'month') return month ? monthBounds(month, month) : { from: '', to: '' };
    if (preset === 'custom') return { from, to };
    return { from: '', to: '' };
  }, [preset, month, from, to, current, year]);

  const rangeText =
    range.from && range.to
      ? range.from === monthBounds(range.from.slice(0, 7), range.from.slice(0, 7)).from &&
        range.to === monthBounds(range.from.slice(0, 7), range.from.slice(0, 7)).to
        ? monthLabel(range.from.slice(0, 7))
        : range.from + ' → ' + range.to
      : range.from
        ? 'from ' + range.from
        : range.to
          ? 'until ' + range.to
          : 'all time';

  function toggle(key) {
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function run(keys) {
    setError('');
    setDone('');
    if (preset === 'custom' && range.from && range.to && range.from > range.to) {
      setError('The start date is after the end date.');
      return;
    }
    for (const key of keys) {
      setBusy(key);
      try {
        const params = new URLSearchParams({ what: key });
        if (key !== 'backup') {
          if (range.from) params.set('from', range.from);
          if (range.to) params.set('to', range.to);
        }
        await downloadFile('/api/export?' + params.toString(), 'nids-' + key + '.csv');
      } catch (e) {
        setError(e.message);
        setBusy('');
        return;
      }
    }
    setBusy('');
    setDone(keys.length === 1 ? 'Download ready' : keys.length + ' files downloaded');
  }

  const picked = DATASETS.filter((d) => chosen.has(d.key)).map((d) => d.key);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Export</h1>
        <p>Download your data as spreadsheets (opens in Excel or Google Sheets).</p>
      </div>

      <h2 className="section-title">1. Time period</h2>
      <div className="chips wrap-chips" role="tablist" aria-label="Time period">
        {PRESETS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={preset === key} className={preset === key ? 'chip on' : 'chip'} onClick={() => setPreset(key)}>
            {label}
          </button>
        ))}
      </div>

      {preset === 'month' && (
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="export-month">Month</label>
          <input id="export-month" type="month" className="input" value={month} max={current} onChange={(e) => setMonth(e.target.value)} />
        </div>
      )}
      {preset === 'custom' && (
        <div className="field-row" style={{ marginTop: 12 }}>
          <div className="field">
            <label htmlFor="export-from">From</label>
            <input id="export-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="export-to">To</label>
            <input id="export-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      )}
      <p className="filter-total">Exporting <strong>{rangeText}</strong></p>

      <h2 className="section-title">2. What to export</h2>
      <div className="export-list">
        {DATASETS.map((d) => (
          <label key={d.key} className={'export-option' + (chosen.has(d.key) ? ' on' : '')}>
            <input type="checkbox" checked={chosen.has(d.key)} onChange={() => toggle(d.key)} />
            <span>
              <strong>{d.label}</strong>
              <small>
                {d.note}
                {range.from || range.to ? ' · filtered by ' + RANGE_NOTE[d.key] : ''}
              </small>
            </span>
            <button
              type="button"
              className="btn btn-quiet btn-small"
              onClick={(e) => {
                e.preventDefault();
                run([d.key]);
              }}
              disabled={!!busy}
            >
              {busy === d.key ? '…' : 'Download'}
            </button>
          </label>
        ))}
      </div>

      {error && <div className="notice" style={{ marginTop: 14 }}>{error}</div>}
      {done && !error && <p className="filter-total">{done}</p>}

      <div className="export-actions">
        <button className="btn btn-primary btn-block" onClick={() => run(picked)} disabled={!!busy || picked.length === 0}>
          {busy ? 'Preparing…' : picked.length === 0 ? 'Choose something to export' : 'Download ' + picked.length + (picked.length === 1 ? ' file' : ' files')}
        </button>
        <button className="btn btn-quiet btn-block" onClick={() => run(DATASETS.map((d) => d.key))} disabled={!!busy}>
          Download everything ({DATASETS.length} files)
        </button>
        <button className="btn btn-quiet btn-block" onClick={() => run(['backup'])} disabled={!!busy}>
          Full backup (JSON, all time)
        </button>
      </div>
    </div>
  );
}
