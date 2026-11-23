'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { money, grams } from '@/lib/helpers';
import { amount } from '@/lib/categories';
import { formatDate } from '@/lib/customers';
import Pager, { paginate } from '@/components/Pager';
import ExportButton from '@/components/ExportButton';

const YARN_PER_PAGE = 8;

// Month-by-month sales with a small bar, newest first. Months with nothing in them are skipped.
function MonthRows({ months, showAll }) {
  const used = months.filter((m) => m.orders > 0 || m.expenses > 0);
  const rows = showAll ? used : used.slice(0, 6);
  const top = Math.max(1, ...rows.map((m) => m.sales));
  if (rows.length === 0) return <p className="stock-note">No dated orders or expenses in the last 12 months yet.</p>;
  return rows.map((m) => (
    <div className="stock-row" key={m.key}>
      <div className="stock-head">
        <span className="stock-name">{m.label}</span>
        <span className="stock-left">{money(m.sales)}</span>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: (m.sales / top) * 100 + '%' }} />
      </div>
      <p className="stock-note">
        {m.orders} {m.orders === 1 ? 'order' : 'orders'} · spent {money(m.expenses + m.packaging + (m.delivery || 0) + (m.crocheters || 0))} ·{' '}
        <span className={m.net < 0 ? 'late-note' : ''}>net {money(m.net)}</span>
      </p>
    </div>
  ));
}

// One row of the stock list: a bar split into what is left and what products took.
function StockRow({ name, detail, left, used, started, uses, unit }) {
  const leftShare = started > 0 ? (left / started) * 100 : 0;
  const show = (value) => (unit === 'g' ? grams(value) : amount(value, unit));

  return (
    <div className="stock-row">
      <div className="stock-head">
        <span className="stock-name">{name}</span>
        <span className="stock-left">
          {show(left)} left
        </span>
      </div>

      <div className="bar-track split">
        <div className="bar-fill" style={{ width: Math.max(leftShare, 0) + '%' }} />
      </div>

      <p className="stock-note">
        {detail ? detail + ' · ' : ''}
        {used > 0
          ? show(used) +
            ' used in ' +
            uses +
            (uses === 1 ? ' item' : ' items')
          : 'nothing used yet'}
        {started > 0 ? ' · started at ' + show(started) : ''}
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [yarnPage, setYarnPage] = useState(1);
  const [allMonths, setAllMonths] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api('/api/dashboard'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  const yarnPaged = paginate(data ? data.yarn.rows : [], yarnPage, YARN_PER_PAGE);

  return (
    <>
      <div className="page">
        <div className="page-head">
          <h1>Your basket today</h1>
          <p>{today} · what is left, what your products took, and what it is all worth.</p>
        </div>

        {error && <div className="notice">{error}</div>}

        {loading && (
          <div className="stack">
            <div className="skeleton" style={{ height: 168 }} />
            <div className="skeleton" />
          </div>
        )}

        {!loading && data && (
          <>
            {data.attention && data.attention.length > 0 && (
              <section className="attention" aria-label="Needs attention">
                <div className="attention-head">
                  <h2>Needs attention</h2>
                  <Link href="/reminders" className="link-btn">Reminders</Link>
                </div>
                {data.attention.map((a) => (
                  <Link key={a.id + a.label} href={'/customers?order=' + a.id} className="attention-row">
                    <span className="attention-text">
                      <strong>{a.name}</strong>
                      <small>{a.item}</small>
                    </span>
                    <span className={'tag ' + a.tone}>{a.label}</span>
                  </Link>
                ))}
              </section>
            )}

            <section className="hero">
              <p className="hero-label">Yarn left in stock</p>
              <p className="hero-figure">
                {data.yarn.left.toLocaleString('en-IN')}
                <em>g</em>
              </p>
              <div className="hero-meta">
                <span className="pill">
                  <strong>{data.yarn.used.toLocaleString('en-IN')} g</strong> used
                </span>
                <span className="pill">
                  <strong>{data.yarn.entries}</strong> yarns
                </span>
                <span className="pill">
                  <strong>{data.yarn.types}</strong> types
                </span>
                {(data.yarn.groups || []).map((group) => (
                  <span className="pill" key={group.key}>
                    <strong>{group.left.toLocaleString('en-IN')} g</strong> {group.label.toLowerCase()}
                  </span>
                ))}
                {data.yarn.lowStock > 0 && (
                  <span className="pill warn">
                    <strong>{data.yarn.lowStock}</strong> under 50 g
                  </span>
                )}
              </div>
            </section>

            <h2 className="section-title">
              Yarn, least left first
              {yarnPaged.pageCount > 1 &&
                ' · ' +
                  (yarnPaged.start + 1) +
                  '–' +
                  (yarnPaged.start + yarnPaged.items.length) +
                  ' of ' +
                  data.yarn.rows.length}
            </h2>
            {data.yarn.rows.length === 0 ? (
              <div className="empty">
                <h3>Your basket is empty</h3>
                <p>Add yarn so your products have something to take from.</p>
                <Link href="/yarn" className="btn btn-primary btn-block">
                  Add yarn
                </Link>
              </div>
            ) : (
              <div className="card">
                <div className="bars">
                  {yarnPaged.items.map((row) => (
                    <StockRow
                      key={row.id}
                      name={row.name}
                      detail={[row.color, row.category].filter(Boolean).join(' · ')}
                      left={row.left}
                      used={row.used}
                      started={row.started}
                      uses={row.uses}
                      unit="g"
                    />
                  ))}
                </div>
                <Pager
                  page={yarnPaged.page}
                  pageCount={yarnPaged.pageCount}
                  onChange={setYarnPage}
                  label="yarn"
                />
              </div>
            )}

            <h2 className="section-title">Materials</h2>
            {data.materials.rows.length === 0 ? (
              <div className="empty">
                <h3>No materials yet</h3>
                <p>Safety eyes, rings, ribbons, stuffing — they go on the Materials tab.</p>
                <Link href="/materials" className="btn btn-primary btn-block">
                  Add materials
                </Link>
              </div>
            ) : (
              <div className="card">
                <div className="bars">
                  {data.materials.rows.map((row) => (
                    <StockRow
                      key={row.id}
                      name={row.name}
                      detail={row.type}
                      left={row.left}
                      used={row.used}
                      started={row.started}
                      uses={row.uses}
                      unit={row.unit}
                    />
                  ))}
                </div>
              </div>
            )}

            <h2 className="section-title">Products</h2>
            <div className="tiles">
              <div className="tile">
                <p className="tile-label">Made</p>
                <p className="tile-value">{data.products.total}</p>
              </div>
              <div className="tile">
                <p className="tile-label">Hours hooked</p>
                <p className="tile-value">{data.products.hours.toLocaleString('en-IN')}</p>
              </div>
              <div className="tile">
                <p className="tile-label">Spent on them</p>
                <p className="tile-value">{money(data.products.totalCost)}</p>
                <p className="tile-note">yarn and materials</p>
              </div>
            </div>

            {data.customers && (
              <>
                <h2 className="section-title">Customer orders</h2>
                <div className="tiles">
                  <div className="tile">
                    <p className="tile-label">Open orders</p>
                    <p className="tile-value">{data.customers.open}</p>
                    {data.customers.overdue > 0 && (
                      <p className="tile-note late-note">{data.customers.overdue} overdue</p>
                    )}
                  </div>
                  <div className="tile">
                    <p className="tile-label">Due this week</p>
                    <p className="tile-value">{data.customers.dueThisWeek}</p>
                  </div>
                  <div className="tile">
                    <p className="tile-label">To collect</p>
                    <p className="tile-value">{money(data.customers.toCollect)}</p>
                    <p className="tile-note">price − paid</p>
                  </div>
                </div>

                {data.customers.upcoming.length > 0 && (
                  <div className="stack" style={{ marginTop: 14 }}>
                    {data.customers.upcoming.map((c) => (
                      <div className="item" key={c.id}>
                        <div className="item-top">
                          <div>
                            <h3 className="item-name">{c.name}</h3>
                            <p className="item-sub">
                              {c.itemName.split('\n')[0]} · finish by {formatDate(c.dueDate)}
                              {c.completionDate ? ' · aiming for ' + formatDate(c.completionDate) : ''}
                            </p>
                          </div>
                          <span className={'tag ' + c.due.tone}>{c.due.label}</span>
                        </div>
                      </div>
                    ))}
                    <Link href="/customers" className="btn btn-quiet btn-block">
                      View customers
                    </Link>
                  </div>
                )}
              </>
            )}

            {data.completed && (
              <>
                <h2 className="section-title">Completed orders</h2>
                <div className="tiles">
                  <div className="tile">
                    <p className="tile-label">Orders finished</p>
                    <p className="tile-value">{data.completed.finished}</p>
                    <p className="tile-note">
                      {data.completed.ready} ready to ship · {data.completed.shipped} awaiting payment
                    </p>
                  </div>
                  <div className="tile">
                    <p className="tile-label">Money received</p>
                    <p className="tile-value">{money(data.completed.received)}</p>
                    <p className="tile-note">of {money(data.completed.total)}</p>
                  </div>
                  <div className="tile">
                    <p className="tile-label">Money pending</p>
                    <p className={'tile-value' + (data.completed.pending > 0 ? ' pending-value' : '')}>
                      {money(data.completed.pending)}
                    </p>
                    <p className="tile-note">on completed orders</p>
                  </div>
                </div>
                {data.completed.orders > 0 && (
                  <div className="stack" style={{ marginTop: 14 }}>
                    <Link href="/completed" className="btn btn-quiet btn-block">
                      View completed orders
                    </Link>
                  </div>
                )}
              </>
            )}

            {data.money && (
              <>
                <h2 className="section-title">Earnings</h2>
                <div className="tiles">
                  <div className="tile">
                    <p className="tile-label">Money in</p>
                    <p className="tile-value">{money(data.money.received)}</p>
                    <p className="tile-note">paid on all orders</p>
                  </div>
                  <div className="tile">
                    <p className="tile-label">Money out</p>
                    <p className="tile-value">
                      {money(data.money.expenses + data.money.packaging + data.money.delivery + (data.money.crocheters || 0))}
                    </p>
                    <p className="tile-note">expenses, shipping, packaging{data.money.crocheters > 0 ? ', crocheters' : ''}</p>
                  </div>
                  <div className="tile">
                    <p className="tile-label">Profit</p>
                    <p className={'tile-value' + (data.money.profit < 0 ? ' pending-value' : '')}>{money(data.money.profit)}</p>
                    <p className="tile-note">in − out</p>
                  </div>
                </div>

                <div className="card stack" style={{ marginTop: 14 }}>
                  <div className="bar-head">
                    <span>This month · {data.money.thisMonth.label}</span>
                    <span>{money(data.money.thisMonth.sales)}</span>
                  </div>
                  <p className="stock-note" style={{ marginTop: -6 }}>
                    {data.money.thisMonth.orders} {data.money.thisMonth.orders === 1 ? 'order' : 'orders'}
                    {data.money.lastMonth && <> · last month {money(data.money.lastMonth.sales)}</>}
                  </p>
                  <MonthRows months={data.money.months} showAll={allMonths} />
                  {data.money.months.filter((m) => m.orders > 0 || m.expenses > 0).length > 6 && (
                    <button className="btn btn-quiet btn-small" onClick={() => setAllMonths(!allMonths)}>
                      {allMonths ? 'Show fewer months' : 'Show all 12 months'}
                    </button>
                  )}
                  {(data.money.undated.orders > 0 || data.money.earlier.orders > 0) && (
                    <p className="stock-note">
                      {data.money.undated.orders > 0 &&
                        data.money.undated.orders + ' older orders have no date (' + money(data.money.undated.sales) + '). '}
                      {data.money.earlier.orders > 0 &&
                        data.money.earlier.orders + ' orders are over a year old (' + money(data.money.earlier.sales) + '). '}
                      They count in the totals above, not in the months.
                    </p>
                  )}
                  <Link href="/stats" className="btn btn-quiet btn-block">
                    See full monthly stats
                  </Link>
                </div>
              </>
            )}

            {data.regulars && data.regulars.top.length > 0 && (
              <>
                <h2 className="section-title">Regulars</h2>
                <div className="card stack">
                  {data.regulars.top.map((p, i) => (
                    <div className="bar-head" key={p.key}>
                      <span>
                        {i + 1}. {p.name} · {p.count} {p.count === 1 ? 'order' : 'orders'}
                      </span>
                      <span>{money(p.spent)}</span>
                    </div>
                  ))}
                  <p className="stock-note">
                    {data.regulars.repeat} of {data.regulars.people} customers have ordered more than once.
                  </p>
                  <Link href="/regulars" className="btn btn-quiet btn-block">
                    View all customers
                  </Link>
                </div>
              </>
            )}

            <h2 className="section-title">Made recently</h2>
            {data.products.recent.length === 0 ? (
              <div className="empty">
                <h3>No products yet</h3>
                <p>Add a finished piece and everything it used comes out of stock.</p>
                <Link href="/products" className="btn btn-primary btn-block">
                  Add a product
                </Link>
              </div>
            ) : (
              <div className="stack">
                {data.products.recent.map((product) => (
                  <div className="item" key={product.id}>
                    <div className="item-top">
                      <div>
                        <h3 className="item-name">{product.name}</h3>
                        <p className="item-sub">
                          {product.yarnNames.join(', ')} · {grams(product.grams)}
                          {product.materials > 0 ? ' · ' + product.materials + ' materials' : ''} ·{' '}
                          {product.hours} h
                        </p>
                      </div>
                      <span className="tag">{money(product.totalCost)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h2 className="section-title">Expenses</h2>
            <div className="tiles">
              <div className="tile">
                <p className="tile-label">Recorded spend</p>
                <p className="tile-value">{money(data.expenses.total)}</p>
              </div>
              <div className="tile">
                <p className="tile-label">This month</p>
                <p className="tile-value">{money(data.expenses.thisMonth)}</p>
              </div>
              <div className="tile">
                <p className="tile-label">Entries</p>
                <p className="tile-value">{data.expenses.entries}</p>
              </div>
            </div>

            <h2 className="section-title">What it is worth</h2>
            <div className="card stack">
              <div className="bar-head">
                <span>Yarn in stock</span>
                <span>{money(data.yarn.value)}</span>
              </div>
              <div className="bar-head">
                <span>Materials in stock</span>
                <span>{money(data.materials.value)}</span>
              </div>
              <div className="bar-head">
                <span>Yarn used in products</span>
                <span>{money(data.products.yarnCost)}</span>
              </div>
              <div className="bar-head">
                <span>Materials used in products</span>
                <span>{money(data.products.materialCost)}</span>
              </div>
              <div className="bar-head" style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
                <span style={{ fontWeight: 600 }}>Stock on hand</span>
                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {money(data.yarn.value + data.materials.value)}
                </span>
              </div>
            </div>

            <h2 className="section-title">Export &amp; backup</h2>
            <div className="card stack">
              <p className="stock-note" style={{ margin: 0 }}>
                Download orders, customers, monthly revenue, expenses, yarn, materials and products as spreadsheets — for
                any month or custom dates. Keep a full backup every month or so.
              </p>
              <Link href="/export" className="btn btn-primary btn-block">
                Export data
              </Link>
              <ExportButton what="backup" label="Download full backup" className="btn btn-quiet btn-block" />
            </div>
          </>
        )}
      </div>
    </>
  );
}