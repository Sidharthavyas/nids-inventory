'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import Pager, { paginate } from '@/components/Pager';
import { api } from '@/lib/api';
import { ordersChanged } from '@/lib/reminders';
import { money } from '@/lib/helpers';
import {
  COMPLETED_STAGES,
  amountReceived,
  balance,
  completedStage,
  completedSummary,
  formatDate,
  orderRef,
  orderTotal,
  orderCosts,
  orderNet,
  paymentModeOf,
} from '@/lib/customers';

const PER_PAGE = 12;

// Orders still needing something come first (payment, then shipping), finished ones last.
const STAGE_ORDER = { shipped: 0, ready: 1, finished: 2 };

// Newest first: delivered/finished orders by delivery date, others by order date.
function byNewest(a, b) {
  const stamp = (c) => new Date(c.deliveryDate || c.orderDate || c.createdAt || 0).getTime() || 0;
  return stamp(b) - stamp(a) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
}

export default function CompletedPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [paying, setPaying] = useState(null);
  const [payment, setPayment] = useState('');
  const [payError, setPayError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  // Select mode: tick several orders and ship / mark paid in one go.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [oldOrders, setOldOrders] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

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

  // Back to the first page whenever the list being looked at changes.
  useEffect(() => {
    setPage(1);
  }, [filter, search]);

  async function patch(customer, body, message) {
    setBusyId(customer._id);
    setPageError('');
    try {
      await api('/api/customers/' + customer._id, { method: 'PATCH', body: JSON.stringify(body) });
      setToast(message);
      await load();
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  function openPayment(customer) {
    setPaying(customer);
    setPayment(String(balance(customer)));
    setPayError('');
  }

  async function savePayment(body) {
    setSaving(true);
    setPayError('');
    try {
      await api('/api/customers/' + paying._id, { method: 'PATCH', body: JSON.stringify(body) });
      const left = body.paidInFull ? 0 : balance(paying) - Number(body.addPayment || 0);
      setToast(left <= 0 ? paying.name + ' is fully paid' : money(body.addPayment) + ' recorded for ' + paying.name);
      setPaying(null);
      load();
      ordersChanged();
    } catch (error) {
      setPayError(error.message);
    } finally {
      setSaving(false);
    }
  }

  // ---------- select several ----------

  function startSelecting() {
    setSelected(new Set());
    setOldOrders(false);
    setSelecting(true);
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  function toggleSelected(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // action: 'ship' → Delivered, 'paid' → fully paid. Only orders the action changes are sent.
  async function bulk(action) {
    const picked = customers.filter((c) => selected.has(c._id));
    const targets =
      action === 'ship'
        ? picked.filter((c) => completedStage(c) === 'ready')
        : picked.filter((c) => balance(c) > 0);
    const skipped = picked.length - targets.length;
    if (targets.length === 0) {
      setPageError(action === 'ship' ? 'None of the selected orders are waiting to ship.' : 'All selected orders are already fully paid.');
      return;
    }
    const label = targets.length + (targets.length === 1 ? ' order' : ' orders');
    const question =
      action === 'ship'
        ? 'Mark ' + label + ' as shipped?'
        : 'Mark ' + label + ' as fully paid? (' + money(targets.reduce((sum, c) => sum + balance(c), 0)) + ' pending)';
    if (!window.confirm(question + (skipped > 0 ? '\n' + skipped + ' selected order(s) are already done and will be left as they are.' : ''))) return;

    setBulkSaving(true);
    setPageError('');
    try {
      const body =
        action === 'ship'
          ? { ids: targets.map((c) => c._id), status: 'Delivered', oldOrders }
          : { ids: targets.map((c) => c._id), paidInFull: true };
      const result = await api('/api/customers', { method: 'PATCH', body: JSON.stringify(body) });
      setToast(result.updated + (result.updated === 1 ? ' order' : ' orders') + (action === 'ship' ? ' marked shipped' : ' marked fully paid'));
      stopSelecting();
      load();
      ordersChanged();
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBulkSaving(false);
    }
  }

  // ---------- list ----------

  const completed = customers.filter((c) => completedStage(c));
  const summary = completedSummary(completed);
  const receivedShare = summary.total > 0 ? Math.min(100, (summary.received / summary.total) * 100) : 0;

  const query = search.trim().toLowerCase();
  const shown = completed
    .filter((c) => filter === 'all' || completedStage(c) === filter)
    .filter((c) => {
      if (!query) return true;
      return [c.name, c.itemName, c.phone].some((v) => String(v || '').toLowerCase().includes(query));
    })
    .sort(byNewest);

  const paged = paginate(shown, page, PER_PAGE);
  const allShownSelected = shown.length > 0 && shown.every((c) => selected.has(c._id));
  const pickedReady = customers.filter((c) => selected.has(c._id) && completedStage(c) === 'ready').length;
  const pickedUnpaid = customers.filter((c) => selected.has(c._id) && balance(c) > 0).length;

  return (
    <div className={'page' + (selecting ? ' page-selecting' : '')}>
      <div className="page-head">
        <h1>Completed orders</h1>
        <p>
          {loading
            ? 'Loading…'
            : summary.orders +
              (summary.orders === 1 ? ' order' : ' orders') +
              ' · ' +
              money(summary.received) +
              ' received · ' +
              money(summary.pending) +
              ' pending'}
        </p>
      </div>

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" style={{ height: 220 }} />
          <div className="skeleton" />
        </div>
      )}

      {!loading && completed.length === 0 && !pageError && (
        <div className="empty">
          <h3>No completed orders yet</h3>
          <p>When you mark a customer order as completed, it shows up here with its money.</p>
          <Link href="/customers" className="btn btn-primary btn-block">
            Go to customers
          </Link>
        </div>
      )}

      {!loading && completed.length > 0 && (
        <>
          <section className="card stack money-card">
            <div className="bar-head money-total">
              <span>Customers pay</span>
              <span>{money(summary.total)}</span>
            </div>
            <div className="bar-head">
              <span>Shipping cost</span>
              <span>−{money(summary.delivery)}</span>
            </div>
            <div className="bar-head">
              <span>Packaging cost</span>
              <span>−{money(summary.packaging)}</span>
            </div>
            <div className="bar-head money-total">
              <span>You keep</span>
              <span>{money(summary.net)}</span>
            </div>

            <div className="bar-track" aria-hidden="true">
              <div className="bar-fill received-fill" style={{ width: receivedShare + '%' }} />
            </div>

            <div className="money-split">
              <div>
                <p className="fact-label">Received</p>
                <p className="fact-value received-value">{money(summary.received)}</p>
              </div>
              <div>
                <p className="fact-label">Pending</p>
                <p className={'fact-value' + (summary.pending > 0 ? ' pending-value' : '')}>
                  {money(summary.pending)}
                </p>
              </div>
            </div>
          </section>

          <div className="tiles" style={{ marginTop: 14 }}>
            <div className="tile">
              <p className="tile-label">Completed</p>
              <p className="tile-value">{summary.ready}</p>
              <p className="tile-note">made, not shipped yet</p>
            </div>
            <div className="tile">
              <p className="tile-label">Shipped</p>
              <p className="tile-value">{summary.shipped + summary.finished}</p>
              <p className="tile-note">
                {summary.shipped > 0 ? summary.shipped + ' still to pay' : 'all paid'}
              </p>
            </div>
            <div className="tile">
              <p className="tile-label">Finished</p>
              <p className="tile-value">{summary.finished}</p>
              <p className="tile-note">shipped and fully paid</p>
            </div>
          </div>

          <h2 className="section-title">Orders</h2>

          {!selecting && (
            <div className="action-row">
              <button className="btn btn-quiet" onClick={startSelecting}>
                Select
              </button>
            </div>
          )}

          <input
            className="input search"
            type="search"
            value={search}
            placeholder="Search name, item or phone"
            aria-label="Search completed orders"
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="chips" role="tablist" aria-label="Order stage">
            {[
              ['all', 'All', completed.length],
              ['ready', COMPLETED_STAGES.ready.label, summary.ready],
              ['shipped', COMPLETED_STAGES.shipped.label, summary.shipped],
              ['finished', 'Finished', summary.finished],
            ].map(([key, label, count]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? 'chip on' : 'chip'}
                onClick={() => setFilter(key)}
              >
                {label} <span>{count}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 && (
            <div className="empty slim">
              <p>{query ? 'No orders match "' + search.trim() + '".' : 'Nothing in this list.'}</p>
            </div>
          )}

          <div className="stack list-grid">
            {paged.items.map((c) => (
              <OrderCard
                key={c._id}
                customer={c}
                selecting={selecting}
                selected={selected.has(c._id)}
                onToggle={() => toggleSelected(c._id)}
                busy={busyId === c._id}
                onShip={() => patch(c, { status: 'Delivered' }, c.name + ' marked shipped')}
                onPay={() => openPayment(c)}
              />
            ))}
          </div>

          <Pager page={paged.page} pageCount={paged.pageCount} onChange={setPage} label="orders" />
        </>
      )}

      {paying && (
        <Sheet title={'Payment · ' + paying.name} onClose={() => setPaying(null)}>
          {payError && <div className="form-error">{payError}</div>}

          <div className="summary" style={{ marginTop: 0, marginBottom: 18 }}>
            <div className="summary-row">
              <span>Price</span>
              <span>{money(paying.price)}</span>
            </div>
            <div className="summary-row">
              <span>Received so far</span>
              <span>{money(amountReceived(paying))}</span>
            </div>
            <div className="summary-row total">
              <span>Pending</span>
              <span>{money(balance(paying))}</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="pay-amount">Amount received now (₹)</label>
            <input
              id="pay-amount"
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              value={payment}
              onChange={(e) => setPayment(e.target.value)}
            />
          </div>

          <div className="sheet-actions">
            <button
              className="btn btn-primary"
              onClick={() => savePayment({ addPayment: payment })}
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save payment'}
            </button>
            <button className="btn btn-quiet" onClick={() => savePayment({ paidInFull: true })} disabled={saving}>
              Received it all
            </button>
          </div>
        </Sheet>
      )}

      {selecting && (
        <div className="bulk-bar" role="region" aria-label="Change selected orders">
          <div className="bulk-row">
            <strong>{selected.size} selected</strong>
            <button
              className="btn btn-quiet btn-small"
              onClick={() => setSelected(allShownSelected ? new Set() : new Set(shown.map((c) => c._id)))}
              disabled={bulkSaving || shown.length === 0}
            >
              {allShownSelected ? 'Clear' : 'Select all ' + shown.length}
            </button>
          </div>
          <label className="bulk-check">
            <input type="checkbox" checked={oldOrders} onChange={(e) => setOldOrders(e.target.checked)} />
            Old orders: don&apos;t use today as the delivery date
          </label>
          <div className="bulk-row">
            <button className="btn btn-primary" onClick={() => bulk('ship')} disabled={bulkSaving || pickedReady === 0}>
              {bulkSaving ? 'Saving…' : 'Mark shipped' + (pickedReady ? ' (' + pickedReady + ')' : '')}
            </button>
            <button className="btn btn-quiet" onClick={() => bulk('paid')} disabled={bulkSaving || pickedUnpaid === 0}>
              Fully paid{pickedUnpaid ? ' (' + pickedUnpaid + ')' : ''}
            </button>
            <button className="btn btn-quiet" onClick={stopSelecting} disabled={bulkSaving}>
              Done
            </button>
          </div>
        </div>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}

function OrderCard({ customer: c, busy, onShip, onPay, selecting, selected, onToggle }) {
  const stage = completedStage(c);
  const info = COMPLETED_STAGES[stage];
  const pending = balance(c);
  const cod = paymentModeOf(c) === 'COD';

  return (
    <article
      className={
        'item' +
        (stage === 'finished' ? ' item-finished' : '') +
        (selecting ? ' item-selectable' : '') +
        (selecting && selected ? ' item-selected' : '')
      }
      onClick={selecting ? onToggle : undefined}
    >
      <div className="item-top">
        {selecting && (
          <input
            type="checkbox"
            className="select-box"
            checked={selected}
            onChange={onToggle}
            onClick={(e) => e.stopPropagation()}
            aria-label={'Select order for ' + c.name}
          />
        )}
        <div className="item-head">
          <h3 className="item-name">{c.name}</h3>
          <p className="item-sub">
            {orderRef(c) ? orderRef(c) + ' · ' : ''}
            {String(c.itemName || '').split('\n')[0]}
            {c.orderDate ? ' · ordered ' + formatDate(c.orderDate) : ''}
            {c.deliveryDate ? ' · delivered ' + formatDate(c.deliveryDate) : ''}
            {cod ? ' · COD' : ''}
          </p>
        </div>
        <span className={'tag ' + info.tone}>{info.label}</span>
      </div>

      <div className="used-list">
        <div className="used-row money-total">
          <span>Price</span>
          <span>{money(orderTotal(c))}</span>
        </div>
        <div className="used-row">
          <span>{c.crocheter ? 'Shipping, packaging, crocheter' : 'Shipping + packaging'}</span>
          <span>−{money(orderCosts(c))}</span>
        </div>
        <div className="used-row">
          <span>You keep</span>
          <span>{money(orderNet(c))}</span>
        </div>
        {stage !== 'finished' && (
          <>
            <div className="used-row">
              <span>Received</span>
              <span className="received-value">{money(amountReceived(c))}</span>
            </div>
            <div className="used-row">
              <span>{cod ? 'Pending (collect on delivery)' : 'Pending'}</span>
              <span className={pending > 0 ? 'pending-value' : ''}>{money(pending)}</span>
            </div>
          </>
        )}
      </div>

      {stage === 'finished' ? (
        <div className="finished-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12.4 2.7 2.7L16 9.6" />
          </svg>
          <span>Order finished</span>
        </div>
      ) : selecting ? null : (
        <div className="item-actions wrap">
          {stage === 'ready' && (
            <button className="btn btn-quiet status-btn" onClick={onShip} disabled={busy}>
              {busy ? 'Saving…' : 'Mark shipped'}
            </button>
          )}
          {pending > 0 && (
            <button className="btn btn-primary" onClick={onPay} disabled={busy}>
              Update payment
            </button>
          )}
        </div>
      )}
    </article>
  );
}
