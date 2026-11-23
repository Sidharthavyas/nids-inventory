'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '@/components/Sheet';
import Toast from '@/components/Toast';
import Fab, { PlusIcon } from '@/components/Fab';
import { api } from '@/lib/api';
import { ordersChanged } from '@/lib/reminders';
import { money, round2 } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';
import ExportButton from '@/components/ExportButton';
import Lightbox from '@/components/Lightbox';
import { shrinkImage } from '@/lib/imageResize';
import {
  CUSTOMER_STATUSES,
  PAYMENT_MODES,
  PAYMENT_MODE_LABELS,
  PAYMENT_STATUS_LABELS,
  balance,
  isOpenOrder,
  orderRef,
  orderTotal,
  amountReceived,
  orderNet,
  paymentModeOf,
  paymentStatus,
  suggestedAdvance,
  completionWarnings,
  customerKey,
  madeCost,
  orderMargin,
  dueInfo,
  newestFirst,
  knownCrocheters,
  crocheterPay,
  formatDate,
  rowsFromSheet,
  toISODate,
  todayISO,
} from '@/lib/customers';

const emptyForm = {
  orderDate: '',
  name: '',
  phone: '',
  address: '',
  itemName: '',
  price: '',
  advancePaid: '0',
  deliveryCharge: '0',
  packaging: '0',
  crocheter: '',
  crocheterPhone: '',
  crocheterAddress: '',
  crocheterPay: '',
  paymentMode: 'PREPAID',
  dueDate: '',
  completionDate: '',
  deliveryDate: '',
  status: 'Pending',
  productIds: [],
};

const nextStatus = { Pending: 'Completed', Completed: 'Delivered' };

// Same limit as the server (lib/orderImages.js).
const MAX_PHOTOS = 6;

const photoSrc = (id) => '/api/images/' + id;

// An order's saved photos as the form keeps them.
function savedPhotos(customer) {
  return (customer.images || []).map((img) => ({ key: String(img._id), id: String(img._id), src: photoSrc(img._id) }));
}

// Open orders by the nearest due date first; orders without a due date go last.
function byDue(a, b) {
  const da = toISODate(a.dueDate) || '9999';
  const db = toISODate(b.dueDate) || '9999';
  return da.localeCompare(db);
}

// One line for the toast when Google Calendar could not be updated. The order itself is always saved.
function calendarNote(calendar) {
  if (!calendar) return '';
  if (calendar.status === 'failed' || calendar.status === 'pending') return ' · calendar sync failed, will retry';
  if (calendar.failed > 0 || calendar.pending > 0) return ' · some calendar events will be retried';
  return '';
}

function telHref(phone) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  return digits ? 'tel:' + digits : null;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  // Newest orders first by default; 'due' puts the nearest finish-by date first.
  const [sortBy, setSortBy] = useState('newest');

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingNote, setSavingNote] = useState('');

  // Photos in the open form: saved ones ({ id, src }) and new ones not uploaded yet ({ data, src }).
  const [photos, setPhotos] = useState([]);
  const [removedPhotoIds, setRemovedPhotoIds] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInput = useRef(null);

  // The photo viewer: { images: [{ src }], start, title }
  const [viewer, setViewer] = useState(null);

  const [importing, setImporting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [importError, setImportError] = useState('');
  const [importSaving, setImportSaving] = useState(false);

  // Select mode: tick several orders and change them in one go.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [oldOrders, setOldOrders] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Made pieces from the Products page, for linking to orders.
  const [products, setProducts] = useState([]);

  const [calendar, setCalendar] = useState(null);
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [retryingId, setRetryingId] = useState(null);

  // Deep link from a Google Calendar event: /customers?order=<id>
  const [focusId, setFocusId] = useState(null);
  const focused = useRef(false);

  const loadCalendar = useCallback(async () => {
    try {
      setCalendar(await api('/api/calendar/sync'));
    } catch {
      setCalendar(null);
    }
  }, []);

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
    loadCalendar();
    api('/api/products')
      .then((list) => setProducts(Array.isArray(list) ? list : []))
      .catch(() => setProducts([]));
  }, [load, loadCalendar]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('order');
    if (id) {
      setFocusId(id);
      setFilter('all');
    }
    // From the Regulars page: /customers?q=Varsha shows all of that person's orders.
    const q = params.get('q');
    if (q) {
      setSearch(q);
      setFilter('all');
    }
  }, []);

  useEffect(() => {
    if (!focusId || focused.current || loading) return;
    const card = document.getElementById('order-' + focusId);
    if (card) {
      focused.current = true;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusId, loading, customers]);

  async function syncCalendarNow() {
    setCalendarBusy(true);
    setPageError('');
    try {
      const result = await api('/api/calendar/sync', { method: 'POST', body: JSON.stringify({}) });
      const changed = (result.synced || 0) + (result.removed || 0) + (result.orphansRemoved || 0);
      setToast(
        result.failed > 0
          ? result.failed + ' order(s) could not be synced'
          : changed > 0
            ? 'Google Calendar updated (' + changed + ' change' + (changed === 1 ? '' : 's') + ')'
            : 'Google Calendar is up to date'
      );
      await Promise.all([load(), loadCalendar()]);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setCalendarBusy(false);
    }
  }

  async function retryCalendar(customer) {
    setRetryingId(customer._id);
    try {
      const result = await api('/api/customers/' + customer._id + '/calendar', { method: 'POST', body: '{}' });
      setToast(result.calendar && result.calendar.status === 'failed' ? 'Still failing: ' + result.calendar.error : 'Calendar synced');
      await Promise.all([load(), loadCalendar()]);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setRetryingId(null);
    }
  }

  function openAdd() {
    setEditingId(null);
    setForm({ ...emptyForm, orderDate: todayISO() });
    setPhotos([]);
    setRemovedPhotoIds([]);
    setFormError('');
    setOpen(true);
  }

  function openEdit(customer) {
    setEditingId(customer._id);
    setForm({
      orderDate: toISODate(customer.orderDate),
      name: customer.name || '',
      phone: customer.phone || '',
      address: customer.address || '',
      itemName: customer.itemName || '',
      price: String(customer.price ?? ''),
      // Older orders marked paid in full stored price + shipping; the customer only pays the price.
      advancePaid: String(Math.min(Number(customer.advancePaid ?? 0), Number(customer.price ?? 0))),
      deliveryCharge: String(customer.deliveryCharge ?? 0),
      packaging: String(customer.packaging ?? 0),
      crocheter: customer.crocheter || '',
      crocheterPhone: customer.crocheterPhone || '',
      crocheterAddress: customer.crocheterAddress || '',
      crocheterPay: customer.crocheterPay ? String(customer.crocheterPay) : '',
      paymentMode: paymentModeOf(customer),
      dueDate: toISODate(customer.dueDate),
      completionDate: toISODate(customer.completionDate),
      deliveryDate: toISODate(customer.deliveryDate),
      status: customer.status || 'Pending',
      productIds: (customer.products || []).map((p) => String(p.productId)),
    });
    setPhotos(savedPhotos(customer));
    setRemovedPhotoIds([]);
    setFormError('');
    setOpen(true);
  }

  function update(field, value) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'crocheter') {
        const known = crocheters.find((k) => k.name.toLowerCase() === String(value).trim().toLowerCase());
        if (known) {
          if (!next.crocheterPhone) next.crocheterPhone = known.phone;
          if (!next.crocheterAddress) next.crocheterAddress = known.address;
        }
      }
      // Marking delivered in the form fills in today's date; it can still be changed.
      if (field === 'status' && value === 'Delivered' && !next.deliveryDate) next.deliveryDate = todayISO();
      return next;
    });
  }

  // ---------- photos ----------

  async function addPhotos(fileList) {
    const files = [...(fileList || [])];
    if (photoInput.current) photoInput.current.value = '';
    if (files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setFormError('An order can have at most ' + MAX_PHOTOS + ' photos.');
      return;
    }
    setPhotoBusy(true);
    setFormError(files.length > room ? 'Only the first ' + room + ' photo(s) were added (' + MAX_PHOTOS + ' max).' : '');
    try {
      const added = [];
      for (const file of files.slice(0, room)) {
        const shrunk = await shrinkImage(file);
        added.push({ key: 'new-' + Date.now() + '-' + Math.random().toString(36).slice(2), src: shrunk.data, ...shrunk });
      }
      setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
    } catch (error) {
      setFormError(error.message);
    } finally {
      setPhotoBusy(false);
    }
  }

  function removePhoto(photo) {
    setPhotos((current) => current.filter((p) => p.key !== photo.key));
    if (photo.id) setRemovedPhotoIds((current) => [...current, photo.id]);
  }

  // After the order itself is saved: remove deleted photos, then upload new ones one by one.
  // Returns an error message, or '' when every photo went through.
  async function syncPhotos(orderId) {
    for (const id of removedPhotoIds) {
      try {
        await api('/api/customers/' + orderId + '/images/' + id, { method: 'DELETE' });
      } catch {
        // Already gone is fine.
      }
    }
    setRemovedPhotoIds([]);
    const pending = photos.filter((p) => !p.id);
    let kept = photos.filter((p) => p.id);
    for (let i = 0; i < pending.length; i += 1) {
      setSavingNote('Uploading photo ' + (i + 1) + ' of ' + pending.length + '…');
      try {
        const result = await api('/api/customers/' + orderId + '/images', {
          method: 'POST',
          body: JSON.stringify({ data: pending[i].data, width: pending[i].width, height: pending[i].height }),
        });
        const id = String(result.image._id);
        kept = [...kept, { key: id, id, src: photoSrc(id) }];
      } catch (error) {
        setPhotos([...kept, ...pending.slice(i)]);
        return error.message;
      }
    }
    setPhotos(kept);
    return '';
  }

  async function save() {
    setSaving(true);
    setSavingNote('');
    setFormError('');
    try {
      let saved;
      if (editingId) {
        saved = await api('/api/customers/' + editingId, { method: 'PUT', body: JSON.stringify(form) });
      } else {
        saved = await api('/api/customers', { method: 'POST', body: JSON.stringify(form) });
      }
      const photoError = await syncPhotos(saved._id);
      if (photoError) {
        // The order is saved; keep the form open on it so Save retries only the photos.
        setEditingId(saved._id);
        setFormError('Order saved, but a photo did not upload: ' + photoError + ' Tap Save to try again.');
        load();
        ordersChanged();
        return;
      }
      setToast((editingId ? 'Order updated' : 'Order added') + calendarNote(saved.calendar));
      setOpen(false);
      load();
      ordersChanged();
      loadCalendar();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
      setSavingNote('');
    }
  }

  async function setStatus(customer, status) {
    if (status === 'Cancelled' && !window.confirm('Cancel the order for ' + customer.name + '?')) return;
    try {
      const saved = await api('/api/customers/' + customer._id, { method: 'PATCH', body: JSON.stringify({ status }) });
      setToast(customer.name + ' marked ' + status.toLowerCase() + calendarNote(saved.calendar));
      load();
      ordersChanged();
      loadCalendar();
    } catch (error) {
      setPageError(error.message);
    }
  }

  async function remove(customer) {
    if (!window.confirm('Delete the order for ' + customer.name + '?')) return;
    try {
      await api('/api/customers/' + customer._id, { method: 'DELETE' });
      setToast('Customer deleted');
      load();
      ordersChanged();
      loadCalendar();
    } catch (error) {
      setPageError(error.message);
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

  async function bulkSetStatus(status) {
    const ids = [...selected];
    if (ids.length === 0) return;
    const label = ids.length + (ids.length === 1 ? ' order' : ' orders');
    if (!window.confirm('Mark ' + label + ' as ' + status.toLowerCase() + '?')) return;
    setBulkSaving(true);
    try {
      const result = await api('/api/customers', {
        method: 'PATCH',
        body: JSON.stringify({ ids, status, oldOrders }),
      });
      setToast(result.updated + (result.updated === 1 ? ' order' : ' orders') + ' marked ' + status.toLowerCase() + calendarNote(result.calendar));
      stopSelecting();
      load();
      ordersChanged();
      loadCalendar();
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBulkSaving(false);
    }
  }

  // ---------- import ----------

  const existingKeys = useMemo(() => new Set(customers.map(customerKey)), [customers]);

  const preview = useMemo(() => {
    const { rows } = rowsFromSheet(pasted);
    return rows.map((row) => {
      const { error } = validateCustomer(row.values);
      const duplicate = existingKeys.has(customerKey(row.values));
      return { ...row, error, duplicate };
    });
  }, [pasted, existingKeys]);

  const ready = preview.filter((row) => !row.error && !row.duplicate);

  function openImport() {
    setPasted('');
    setImportError('');
    setImporting(true);
  }

  async function runImport() {
    setImportSaving(true);
    setImportError('');
    try {
      const result = await api('/api/customers', {
        method: 'POST',
        body: JSON.stringify({ rows: ready.map((row) => row.values) }),
      });
      setImporting(false);
      setToast(result.imported + (result.imported === 1 ? ' order imported' : ' orders imported') + calendarNote(result.calendar));
      load();
      ordersChanged();
      loadCalendar();
    } catch (error) {
      setImportError(error.message);
    } finally {
      setImportSaving(false);
    }
  }

  // ---------- linking made pieces ----------

  // Which order each product is already linked to (other than the one being edited).
  const crocheters = useMemo(() => knownCrocheters(customers), [customers]);

  const linkedTo = useMemo(() => {
    const map = new Map();
    for (const c of customers) {
      if (c._id === editingId) continue;
      for (const p of c.products || []) map.set(String(p.productId), orderRef(c) + ' ' + c.name);
    }
    return map;
  }, [customers, editingId]);

  const productById = useMemo(() => new Map(products.map((p) => [String(p._id), p])), [products]);

  function linkProduct(id) {
    if (!id) return;
    setForm((current) =>
      current.productIds.includes(id) ? current : { ...current, productIds: [...current.productIds, id] }
    );
  }

  function unlinkProduct(id) {
    setForm((current) => ({ ...current, productIds: current.productIds.filter((x) => x !== id) }));
  }

  // ---------- list ----------

  const today = todayISO();
  const openOrders = customers.filter(isOpenOrder);
  const deliveredCount = customers.filter((c) => c.status === 'Delivered').length;
  const cancelledCount = customers.filter((c) => c.status === 'Cancelled').length;
  const toCollect = round2(openOrders.reduce((sum, c) => sum + balance(c), 0));

  const query = search.trim().toLowerCase();
  const shown = customers
    .filter((c) => {
      if (filter === 'open' && !isOpenOrder(c)) return false;
      if (filter === 'delivered' && c.status !== 'Delivered') return false;
      if (filter === 'cancelled' && c.status !== 'Cancelled') return false;
      if (!query) return true;
      return [c.name, c.itemName, c.phone, c.address, c.crocheter].some((v) => String(v || '').toLowerCase().includes(query));
    })
    .sort((a, b) => (sortBy === 'due' ? byDue(a, b) || newestFirst(a, b) : newestFirst(a, b)));
  const allShownSelected = shown.length > 0 && shown.every((c) => selected.has(c._id));

  const formWarnings = completionWarnings(
    { ...form, dueDate: form.dueDate || null, completionDate: form.completionDate || null },
    today
  );
  const formMoney = {
    price: form.price,
    advancePaid: form.advancePaid,
    deliveryCharge: form.deliveryCharge,
    packaging: form.packaging,
    crocheterPay: form.crocheter.trim() ? form.crocheterPay : 0,
  };
  const formTotal = orderTotal(formMoney);
  const formBalance = balance(formMoney);
  const formAdvance = suggestedAdvance(formMoney);
  const formLinked = form.productIds.map((id) => {
    const p = productById.get(id);
    const saved = editingId
      ? (customers.find((c) => c._id === editingId)?.products || []).find((x) => String(x.productId) === id)
      : null;
    return { id, name: p ? p.name : saved ? saved.name : 'Deleted product', cost: p ? p.totalCost || 0 : saved ? saved.cost : 0 };
  });
  const formMadeCost = round2(formLinked.reduce((sum, p) => sum + Number(p.cost || 0), 0));
  const formMargin = round2(orderNet(formMoney) - formMadeCost);

  return (
    <div className={'page' + (selecting ? ' page-selecting' : '')}>
      <div className="page-head">
        <h1>Customers</h1>
        <p>
          {loading
            ? 'Loading…'
            : openOrders.length + (openOrders.length === 1 ? ' open order' : ' open orders') + ' · ' + money(toCollect) + ' to collect'}
        </p>
      </div>

      <div className="action-row">
        <button className="btn btn-primary desktop-add" onClick={openAdd}>
          <PlusIcon /> New order
        </button>
        <button className="btn btn-quiet" onClick={openImport}>Paste from sheet</button>
        {customers.length > 0 && !selecting && (
          <button className="btn btn-quiet" onClick={startSelecting}>Select</button>
        )}
      </div>
      {customers.length > 0 && (
        <div className="link-row">
          <a className="link-btn" href="/regulars">Regulars</a>
          <ExportButton what="orders" label="Orders CSV" className="link-btn" />
          <ExportButton what="customers" label="Customers CSV" className="link-btn" />
          <a className="link-btn" href="/export">More exports</a>
        </div>
      )}

      {calendar && (
        <div className="calendar-bar">
          {calendar.configured ? (
            <>
              <span>
                Google Calendar · {calendar.onCalendar} due {calendar.onCalendar === 1 ? 'event' : 'events'}
                {calendar.failed > 0 && <strong className="late-note"> · {calendar.failed} failed</strong>}
                {calendar.outOfDate > 0 && <> · {calendar.outOfDate} to sync</>}
              </span>
              <button className="btn btn-quiet btn-small" onClick={syncCalendarNow} disabled={calendarBusy}>
                {calendarBusy ? 'Syncing…' : 'Sync now'}
              </button>
            </>
          ) : (
            <span>Google Calendar not connected · {calendar.problem}</span>
          )}
        </div>
      )}

      {pageError && <div className="notice">{pageError}</div>}

      {loading && (
        <div className="stack">
          <div className="skeleton" style={{ height: 168 }} />
          <div className="skeleton" style={{ height: 168 }} />
        </div>
      )}

      {!loading && customers.length === 0 && !pageError && (
        <div className="empty">
          <h3>No orders yet</h3>
          <p>Add orders one by one, or copy the rows from your order sheet and paste them in.</p>
          <button className="btn btn-primary btn-block" onClick={openImport}>
            Paste from sheet
          </button>
        </div>
      )}

      {!loading && customers.length > 0 && (
        <>
          <input
            className="input search"
            type="search"
            value={search}
            placeholder="Search name, item, phone or crocheter"
            aria-label="Search customers"
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="chips" role="tablist" aria-label="Order status">
            {[
              ['open', 'Open', openOrders.length],
              ['delivered', 'Delivered', deliveredCount],
              ...(cancelledCount > 0 || filter === 'cancelled' ? [['cancelled', 'Cancelled', cancelledCount]] : []),
              ['all', 'All', customers.length],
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

          <div className="segmented small sort-toggle" role="tablist" aria-label="Sort orders">
            <button type="button" role="tab" aria-selected={sortBy === 'newest'} className={sortBy === 'newest' ? 'on' : ''} onClick={() => setSortBy('newest')}>
              Newest first
            </button>
            <button type="button" role="tab" aria-selected={sortBy === 'due'} className={sortBy === 'due' ? 'on' : ''} onClick={() => setSortBy('due')}>
              Due soonest
            </button>
          </div>

          {shown.length === 0 && (
            <div className="empty slim">
              <p>{query ? 'No orders match "' + search.trim() + '".' : 'Nothing in this list.'}</p>
            </div>
          )}
        </>
      )}

      <div className="stack list-grid">
        {shown.map((c) => {
          const due = dueInfo(c, today);
          const warnings = completionWarnings(c, today);
          const tel = telHref(c.phone);
          const cod = paymentModeOf(c) === 'COD';
          const sync = c.calendarSync || {};
          return (
            <article
              className={
                'item' +
                (c.status === 'Cancelled' ? ' item-cancelled' : '') +
                (focusId === c._id ? ' item-focus' : '') +
                (selecting ? ' item-selectable' : '') +
                (selecting && selected.has(c._id) ? ' item-selected' : '')
              }
              key={c._id}
              id={'order-' + c._id}
              onClick={selecting ? () => toggleSelected(c._id) : undefined}
            >
              <div className="item-top">
                {selecting && (
                  <input
                    type="checkbox"
                    className="select-box"
                    checked={selected.has(c._id)}
                    onChange={() => toggleSelected(c._id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={'Select order for ' + c.name}
                  />
                )}
                <div className="item-head">
                  <h3 className="item-name">{c.name}</h3>
                  <p className="item-sub">
                    {orderRef(c)} · {c.orderDate ? 'Ordered ' + formatDate(c.orderDate) : 'No order date'} · {c.status}
                  </p>
                </div>
                <span className={'tag ' + due.tone}>{due.label}</span>
              </div>

              <div className="order-item-row">
                <p className="order-item">{c.itemName}</p>
                {(c.images || []).length > 0 && !selecting && (
                  <button
                    type="button"
                    className="photo-btn"
                    onClick={() => setViewer({ images: savedPhotos(c), start: 0, title: c.name })}
                    aria-label={'View ' + c.images.length + (c.images.length === 1 ? ' photo' : ' photos') + ' for ' + c.name}
                  >
                    <CameraIcon />
                    {c.images.length > 1 && <span>{c.images.length}</span>}
                  </button>
                )}
              </div>
              {c.crocheter && (
                <p className="made-by">
                  Made by <strong>{c.crocheter}</strong>
                  {crocheterPay(c) > 0 && <> · paid {money(crocheterPay(c))}</>}
                </p>
              )}
              {(c.products || []).length > 0 && (
                <p className="line-note made-note">
                  Made: {c.products.map((p) => p.name).join(', ')} · cost {money(madeCost(c))} ·{' '}
                  <strong className={orderMargin(c) < 0 ? 'late-note' : ''}>margin {money(orderMargin(c))}</strong>
                </p>
              )}

              <div className="facts">
                <div>
                  <p className="fact-label">Price</p>
                  <p className="fact-value">{money(c.price)}</p>
                </div>
                <div>
                  <p className="fact-label">Shipping · packaging</p>
                  <p className="fact-value">
                    −{money(c.deliveryCharge)} · −{money(c.packaging)}
                  </p>
                </div>
                <div>
                  <p className="fact-label">You keep</p>
                  <p className="fact-value">{money(orderNet(c))}</p>
                </div>
                <div>
                  <p className="fact-label">Paid so far</p>
                  <p className="fact-value">{money(amountReceived(c))}</p>
                </div>
                <div>
                  <p className="fact-label">{cod ? 'Collect on delivery' : 'Balance'}</p>
                  <p className="fact-value">{money(balance(c))}</p>
                </div>
                <div>
                  <p className="fact-label">Payment</p>
                  <p className="fact-value">
                    {PAYMENT_MODE_LABELS[paymentModeOf(c)]} · {PAYMENT_STATUS_LABELS[paymentStatus(c)]}
                  </p>
                </div>
                <div>
                  <p className="fact-label">Due (finish by)</p>
                  <p className="fact-value">{formatDate(c.dueDate)}</p>
                </div>
                {c.status === 'Delivered' ? (
                  <div>
                    <p className="fact-label">Delivered on</p>
                    <p className="fact-value">{formatDate(c.deliveryDate)}</p>
                  </div>
                ) : (
                  <div>
                    <p className="fact-label">Aiming for</p>
                    <p className="fact-value">{formatDate(c.completionDate)}</p>
                  </div>
                )}
              </div>

              {isOpenOrder(c) && warnings.length > 0 && (
                <p className="line-note short">{warnings.join('. ')}</p>
              )}

              {sync.status === 'failed' && (
                <div className="sync-failed">
                  <span>Google Calendar sync failed{sync.error ? ': ' + sync.error : ''}</span>
                  <button className="btn btn-quiet btn-small" onClick={() => retryCalendar(c)} disabled={retryingId === c._id}>
                    {retryingId === c._id ? 'Retrying…' : 'Retry'}
                  </button>
                </div>
              )}

              {(c.phone || c.address) && (
                <div className="contact">
                  {c.phone && (tel ? <a href={tel}>{c.phone}</a> : <span>{c.phone}</span>)}
                  {c.address && <p className="preline">{c.address}</p>}
                </div>
              )}

              {!selecting && (
              <div className="item-actions wrap">
                {nextStatus[c.status] && (
                  <button className="btn btn-quiet status-btn" onClick={() => setStatus(c, nextStatus[c.status])}>
                    Mark {nextStatus[c.status].toLowerCase()}
                  </button>
                )}
                <button className="btn btn-quiet" onClick={() => openEdit(c)}>
                  Edit
                </button>
                {isOpenOrder(c) && (
                  <button className="btn btn-quiet" onClick={() => setStatus(c, 'Cancelled')}>
                    Cancel order
                  </button>
                )}
                {c.status === 'Cancelled' && (
                  <button className="btn btn-quiet" onClick={() => setStatus(c, 'Pending')}>
                    Reopen
                  </button>
                )}
                <button className="btn btn-danger" onClick={() => remove(c)}>
                  Delete
                </button>
              </div>
              )}
            </article>
          );
        })}
      </div>

      {selecting ? (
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
            <button className="btn btn-primary" onClick={() => bulkSetStatus('Delivered')} disabled={bulkSaving || selected.size === 0}>
              {bulkSaving ? 'Saving…' : 'Mark delivered'}
            </button>
            <button className="btn btn-quiet" onClick={() => bulkSetStatus('Completed')} disabled={bulkSaving || selected.size === 0}>
              Mark completed
            </button>
            <button className="btn btn-quiet" onClick={stopSelecting} disabled={bulkSaving}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <Fab onClick={openAdd} label="New order" />
      )}

      {open && (
        <Sheet title={editingId ? 'Edit order' : 'New order'} onClose={() => setOpen(false)}>
          {formError && <div className="form-error">{formError}</div>}

          <div className="field">
            <label htmlFor="c-name">Name</label>
            <input id="c-name" className="input" value={form.name} placeholder="Customer name" onChange={(e) => update('name', e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="c-item">Item name</label>
            <textarea id="c-item" className="input textarea" value={form.itemName} placeholder="Deer plushie, 6 inches" onChange={(e) => update('itemName', e.target.value)} />
          </div>

          <div className="field">
            <label>Photos (optional)</label>
            <div className="photo-grid">
              {photos.map((photo, i) => (
                <div className="photo-thumb" key={photo.key}>
                  <button
                    type="button"
                    className="photo-thumb-open"
                    onClick={() => setViewer({ images: photos, start: i, title: form.name || 'New order' })}
                    aria-label={'View photo ' + (i + 1)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.src} alt="" loading="lazy" />
                  </button>
                  <button type="button" className="photo-remove" onClick={() => removePhoto(photo)} aria-label={'Remove photo ' + (i + 1)}>
                    ×
                  </button>
                  {!photo.id && <span className="photo-new">new</span>}
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <button type="button" className="photo-add" onClick={() => photoInput.current && photoInput.current.click()} disabled={photoBusy}>
                  {photoBusy ? '…' : <CameraIcon />}
                  <span>{photoBusy ? 'Adding' : 'Add photo'}</span>
                </button>
              )}
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => addPhotos(e.target.files)}
            />
            <p className="field-hint">Product or reference photos. Shown only when you tap the camera on the order card.</p>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="c-order-date">Order date</label>
              <input id="c-order-date" className="input" type="date" value={form.orderDate} onChange={(e) => update('orderDate', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-status">Status</label>
              <select id="c-status" className="input" value={form.status} onChange={(e) => update('status', e.target.value)}>
                {CUSTOMER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="c-products">Made pieces (from Products)</label>
            <select
              id="c-products"
              className="input"
              value=""
              onChange={(e) => linkProduct(e.target.value)}
              disabled={products.length === 0}
            >
              <option value="">
                {products.length === 0 ? 'No products saved yet' : 'Link a made piece… (optional)'}
              </option>
              {products
                .filter((p) => !form.productIds.includes(String(p._id)))
                .map((p) => (
                  <option key={p._id} value={String(p._id)}>
                    {p.name} · {money(p.totalCost || 0)}
                    {linkedTo.has(String(p._id)) ? ' · already in ' + linkedTo.get(String(p._id)) : ''}
                  </option>
                ))}
            </select>
            {formLinked.length > 0 && (
              <div className="linked-list">
                {formLinked.map((p) => (
                  <span className="linked-chip" key={p.id}>
                    {p.name} · {money(p.cost)}
                    <button type="button" aria-label={'Remove ' + p.name} onClick={() => unlinkProduct(p.id)}>
                      ×
                    </button>
                  </span>
                ))}
                <p className="field-hint">
                  Made cost {money(formMadeCost)} · margin {money(formMargin)} (price − made cost − shipping − packaging)
                </p>
              </div>
            )}
          </div>

          <h3 className="subhead">Made by (optional)</h3>
          <datalist id="crocheter-names">
            {crocheters.map((k) => (
              <option key={k.name} value={k.name} />
            ))}
          </datalist>
          <div className="field">
            <label htmlFor="c-crocheter">Crocheter</label>
            <input
              id="c-crocheter"
              className="input"
              list="crocheter-names"
              value={form.crocheter}
              placeholder="Leave blank if you made it"
              onChange={(e) => update('crocheter', e.target.value)}
            />
          </div>
          {form.crocheter.trim() && (
            <>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="c-crocheter-phone">Crocheter phone</label>
                  <input id="c-crocheter-phone" className="input" type="tel" inputMode="tel" value={form.crocheterPhone} onChange={(e) => update('crocheterPhone', e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="c-crocheter-pay">You pay them (₹)</label>
                  <input id="c-crocheter-pay" className="input" type="number" inputMode="decimal" min="0" value={form.crocheterPay} placeholder="0" onChange={(e) => update('crocheterPay', e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="c-crocheter-address">Crocheter address</label>
                <textarea id="c-crocheter-address" className="input textarea" value={form.crocheterAddress} placeholder="Where to send yarn or pick up" onChange={(e) => update('crocheterAddress', e.target.value)} />
              </div>
            </>
          )}

          <h3 className="subhead">Payment</h3>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-price">Price customer pays (₹)</label>
              <input id="c-price" className="input" type="number" inputMode="decimal" min="0" value={form.price} placeholder="2300" onChange={(e) => update('price', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-advance">Paid so far (₹)</label>
              <input id="c-advance" className="input" type="number" inputMode="decimal" min="0" value={form.advancePaid} placeholder="1150" onChange={(e) => update('advancePaid', e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-delivery">Shipping cost (₹)</label>
              <input id="c-delivery" className="input" type="number" inputMode="decimal" min="0" value={form.deliveryCharge} onChange={(e) => update('deliveryCharge', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-packaging">Packaging cost (₹)</label>
              <input id="c-packaging" className="input" type="number" inputMode="decimal" min="0" value={form.packaging} onChange={(e) => update('packaging', e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-mode">Payment mode</label>
              <select id="c-mode" className="input" value={form.paymentMode} onChange={(e) => update('paymentMode', e.target.value)}>
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>{m === 'COD' ? 'COD (balance on delivery)' : 'Prepaid (balance before dispatch)'}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Payment status</label>
              <p className="input input-static">{PAYMENT_STATUS_LABELS[paymentStatus(formMoney)]}</p>
            </div>
          </div>
          <p className="field-hint" style={{ marginTop: -6, marginBottom: 12 }}>
            Shipping and packaging are your costs. They are taken out of the price, not added to the customer&apos;s bill.
          </p>
          <div className="hint">
            Customer pays <strong>{money(formTotal)}</strong> · <strong>{money(formBalance)}</strong>{' '}
            {form.paymentMode === 'COD' ? 'to collect on delivery' : 'still to collect'} · you keep{' '}
            <strong>{money(orderNet(formMoney))}</strong> after shipping + packaging
            {Number(form.crocheterPay || 0) > 0 && ' + crocheter'}
            {formTotal > 0 && Number(form.advancePaid || 0) !== formAdvance && (
              <>
                {' · '}
                <button type="button" className="link-btn" onClick={() => update('advancePaid', String(formAdvance))}>
                  Set 50% advance ({money(formAdvance)})
                </button>
              </>
            )}
          </div>

          <h3 className="subhead">Dates</h3>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-due">Due date (finish by)</label>
              <input id="c-due" className="input" type="date" value={form.dueDate} onChange={(e) => update('dueDate', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-complete">Aim to finish (optional)</label>
              <input id="c-complete" className="input" type="date" value={form.completionDate} onChange={(e) => update('completionDate', e.target.value)} />
            </div>
          </div>
          {form.status === 'Delivered' && (
            <div className="field">
              <label htmlFor="c-delivered">Delivered on</label>
              <input id="c-delivered" className="input" type="date" value={form.deliveryDate} onChange={(e) => update('deliveryDate', e.target.value)} />
            </div>
          )}
          {formWarnings.length > 0 && <p className="line-note short" style={{ marginTop: -6, marginBottom: 18 }}>{formWarnings.join('. ')}</p>}

          <h3 className="subhead">Contact</h3>
          <div className="field">
            <label htmlFor="c-phone">Phone number</label>
            <input id="c-phone" className="input" type="tel" inputMode="tel" value={form.phone} placeholder="78238 95137" onChange={(e) => update('phone', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="c-address">Address</label>
            <textarea id="c-address" className="input textarea" value={form.address} placeholder="Delivery address with pin code" onChange={(e) => update('address', e.target.value)} />
          </div>

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving || photoBusy}>
              {saving ? savingNote || 'Saving…' : editingId ? 'Save changes' : 'Save order'}
            </button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

      {importing && (
        <Sheet title="Paste from sheet" onClose={() => setImporting(false)}>
          <p className="sheet-intro">
            In Excel or Google Sheets, select your order rows (the header row too, if you like), copy, and paste
            below. Columns are matched by their headings: Date, Name, Item Name, Advance Paid, Price, Phone Number,
            Address, Due Date, Delivery charge, Packaging, Completion date, Payment mode (COD or Prepaid), Status
            and Delivery date. Without a Status column, rows come in as Pending. To add old finished orders, set
            Status to Delivered and Advance Paid to the full price.
          </p>

          {importError && <div className="form-error">{importError}</div>}

          <div className="field">
            <label htmlFor="c-paste">Rows from your sheet</label>
            <textarea
              id="c-paste"
              className="input textarea paste"
              value={pasted}
              placeholder="Paste here"
              onChange={(e) => setPasted(e.target.value)}
            />
          </div>

          {preview.length > 0 && (
            <>
              <p className="import-count">
                <strong>{ready.length}</strong> ready to import
                {preview.length - ready.length > 0 && <> · {preview.length - ready.length} skipped</>}
              </p>
              <div className="import-list">
                {preview.map((row) => (
                  <div key={row.line} className={'import-row' + (row.error || row.duplicate ? ' skip' : '')}>
                    <div className="import-row-head">
                      <strong>{row.values.name || 'No name'}</strong>
                      <span>{row.values.price ? money(row.values.price) : ''}</span>
                    </div>
                    <p>{row.values.itemName.split('\n')[0] || 'No item'}</p>
                    <small>
                      {row.values.orderDate ? formatDate(row.values.orderDate) : 'No order date'} → due{' '}
                      {row.values.dueDate ? formatDate(row.values.dueDate) : 'not set'}
                      {row.values.status !== 'Pending' && <> · {row.values.status}</>}
                    </small>
                    {row.duplicate && <small className="warn">Already saved, skipped</small>}
                    {row.error && <small className="warn">Skipped: {row.error}</small>}
                    {!row.error && !row.duplicate && row.warnings.map((w) => <small key={w} className="soft-warn">{w}</small>)}
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={runImport} disabled={importSaving || ready.length === 0}>
              {importSaving ? 'Importing…' : 'Import ' + ready.length + (ready.length === 1 ? ' order' : ' orders')}
            </button>
            <button className="btn btn-quiet" onClick={() => setImporting(false)} disabled={importSaving}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

      {viewer && <Lightbox images={viewer.images} start={viewer.start} title={viewer.title} onClose={() => setViewer(null)} />}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}

function CameraIcon() {
  return (
    <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z" />
      <circle cx="12" cy="13.2" r="3.2" />
    </svg>
  );
}
