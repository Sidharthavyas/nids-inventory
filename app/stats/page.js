'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import ExportButton from '@/components/ExportButton';
import { money } from '@/lib/helpers';
import { formatDate } from '@/lib/customers';
import { monthKey, monthLabel, shiftMonth } from '@/lib/money';

// "+₹1,200 vs Sep" style comparison with last month.
function Change({ now, before, label }) {
  const diff = Math.round((now - before) * 100) / 100;
  if (!before && !now) return null;
  return (
    <p className="tile-note">
      {diff === 0 ? 'same as' : (diff > 0 ? '+' : '−') + money(Math.abs(diff)) + ' vs'} {label}
    </p>
  );
}

function Line({ label, value, strong, tone }) {
  return (
    <div className={'bar-head' + (strong ? ' money-total' : '')}>
      <span>{label}</span>
      <span className={tone}>{value}</span>
    </div>
  );
}

export default function StatsPage() {
  const current = monthKey(new Date());
  const [key, setKey] = useState(current);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    setPageError('');
    api('/api/stats?month=' + key)
      .then((result) => live && setData(result))
      .catch((error) => live && setPageError(error.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [key]);

  const m = data && data.month.key === key ? data.month : null;
  const prev = m ? data.prev : null;
  const prevName = monthLabel(shiftMonth(key, -1)).split(' ')[0];

  return (
    <div className="page">
      <div className="page-head">
        <h1>Monthly stats</h1>
        <p>Orders, money in and costs for one month, by order date.</p>
      </div>
      <div className="link-row">
        <ExportButton what="monthly" label="Export monthly revenue (all months)" className="link-btn" />
        <a className="link-btn" href="/export">More exports</a>
      </div>

      <div className="month-switch">
        <button className="month-arrow" onClick={() => setKey(shiftMonth(key, -1))} aria-label="Previous month">
          ‹
        </button>
        <input
          type="month"
          className="input"
          value={key}
          max={current}
          onChange={(e) => e.target.value && setKey(e.target.value)}
          aria-label="Month"
        />
        <button
          className="month-arrow"
          onClick={() => setKey(shiftMonth(key, 1))}
          disabled={key >= current}
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && !m && (
        <div className="stack" style={{ marginTop: 14 }}>
          <div className="skeleton" style={{ height: 120 }} />
          <div className="skeleton" style={{ height: 220 }} />
        </div>
      )}

      {m && (
        <div style={{ opacity: loading ? 0.5 : 1 }}>
          <h2 className="section-title">{m.label}</h2>
          <div className="tiles">
            <div className="tile">
              <p className="tile-label">Orders</p>
              <p className="tile-value">{m.orders}</p>
              <p className="tile-note">
                {prev.orders === m.orders ? 'same as' : (m.orders > prev.orders ? '+' : '−') + Math.abs(m.orders - prev.orders) + ' vs'}{' '}
                {prevName}
              </p>
            </div>
            <div className="tile">
              <p className="tile-label">Revenue</p>
              <p className="tile-value">{money(m.sales)}</p>
              <Change now={m.sales} before={prev.sales} label={prevName} />
            </div>
            <div className="tile">
              <p className="tile-label">Costs</p>
              <p className="tile-value">{money(m.costs)}</p>
              <Change now={m.costs} before={prev.costs} label={prevName} />
            </div>
            <div className="tile">
              <p className="tile-label">Profit</p>
              <p className={'tile-value' + (m.net < 0 ? ' pending-value' : '')}>{money(m.net)}</p>
              <Change now={m.net} before={prev.net} label={prevName} />
            </div>
          </div>

          <h2 className="section-title">Revenue</h2>
          <div className="card stack">
            <Line label="Total order value (what customers pay)" value={money(m.sales)} strong />
            <Line label="Received so far" value={money(m.received)} tone="received-value" />
            <Line label="Still to collect" value={money(m.toCollect)} tone={m.toCollect > 0 ? 'pending-value' : ''} />
            <p className="stock-note">
              {m.orders} {m.orders === 1 ? 'order' : 'orders'} · average {money(m.average)} ·{' '}
              {m.byStatus.Pending} pending · {m.byStatus.Completed} completed · {m.byStatus.Delivered} delivered
              {m.byStatus.Cancelled > 0 && <> · {m.byStatus.Cancelled} cancelled (not counted)</>}
            </p>
          </div>

          <h2 className="section-title">Costs</h2>
          <div className="card stack">
            {Object.entries(m.byCategory)
              .sort((a, b) => b[1] - a[1])
              .map(([name, value]) => (
                <Line key={name} label={name + ' purchases'} value={money(value)} />
              ))}
            {Object.keys(m.byCategory).length === 0 && <Line label="Purchases" value={money(0)} />}
            <Line label="Shipping on orders" value={money(m.delivery)} />
            <Line label="Packaging on orders" value={money(m.packaging)} />
            {m.crocheters > 0 && <Line label="Paid to crocheters" value={money(m.crocheters)} />}
            <Line label="Total costs" value={money(m.costs)} strong />
            <Line label="Profit (revenue − costs)" value={money(m.net)} strong tone={m.net < 0 ? 'pending-value' : ''} />
            {m.productCost > 0 && (
              <p className="stock-note">
                Linked pieces in these orders cost {money(m.productCost)} in yarn and materials to make (already part of
                past purchases, so not added again).
              </p>
            )}
          </div>

          <h2 className="section-title">Orders this month</h2>
          {m.list.length === 0 ? (
            <div className="empty">
              <p>No orders dated in {m.label}.</p>
              <Link href="/customers" className="btn btn-quiet btn-block">
                Go to customers
              </Link>
            </div>
          ) : (
            <div className="card stack">
              {m.list.map((o) => (
                <div className="stock-row" key={o.id}>
                  <div className="stock-head">
                    <span className="stock-name">
                      {o.ref + ' · ' + o.name}
                    </span>
                    <span className="stock-left">{money(o.total)}</span>
                  </div>
                  <p className="stock-note">
                    {formatDate(o.orderDate)} · {o.itemName} · {o.status}
                    {o.received < o.total && <> · {money(o.total - o.received)} due</>}
                  </p>
                </div>
              ))}
              <Line label={'Sum of ' + m.list.length + (m.list.length === 1 ? ' order' : ' orders')} value={money(m.sales)} strong />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
