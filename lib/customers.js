// Customer orders: date handling, due-date status and the spreadsheet importer.
// Everything here is plain JavaScript so the page and the API use the same rules.

import { round2 } from '@/lib/helpers';

export const CUSTOMER_STATUSES = ['Pending', 'Completed', 'Delivered', 'Cancelled'];

// Orders still being worked on or waiting to ship. Delivered and Cancelled orders are closed.
export const OPEN_STATUSES = ['Pending', 'Completed'];

export function isOpenOrder(customer) {
  return OPEN_STATUSES.includes(customer.status || 'Pending');
}

// How the remaining balance is collected. Kept separate from payment status.
export const PAYMENT_MODES = ['PREPAID', 'COD'];
export const PAYMENT_MODE_LABELS = { PREPAID: 'Prepaid', COD: 'COD' };

export function paymentModeOf(customer) {
  return PAYMENT_MODES.includes(customer.paymentMode) ? customer.paymentMode : 'PREPAID';
}

// Most orders take this share of the total up front.
export const ADVANCE_SHARE = 0.5;

// Human-friendly order id, e.g. NID-1042. Orders saved before numbering fall back to a short id.
export function orderRef(customer) {
  if (Number.isFinite(customer.orderNumber)) return 'NID-' + customer.orderNumber;
  const id = String(customer._id || '');
  return id ? 'NID-' + id.slice(-6).toUpperCase() : '';
}

const DAY = 24 * 60 * 60 * 1000;

const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function pad(n) {
  return String(n).padStart(2, '0');
}

function isoFrom(year, monthIndex, day) {
  const d = new Date(Date.UTC(year, monthIndex, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== monthIndex || d.getUTCDate() !== day) return null;
  return year + '-' + pad(monthIndex + 1) + '-' + pad(day);
}

function fullYear(y) {
  const n = Number(y);
  return n < 100 ? 2000 + n : n;
}

// Today as yyyy-mm-dd in the browser's (or server's) own time zone.
export function todayISO() {
  const now = new Date();
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}

// A stored date (Date or ISO string) back to yyyy-mm-dd, or '' when there is none.
export function toISODate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

// Today as yyyy-mm-dd in India, for code running on the server (which is on UTC).
export function indiaTodayISO(now = new Date()) {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// The day after a yyyy-mm-dd date.
export function nextDayISO(iso) {
  return new Date(dateFromISO(iso).getTime() + DAY).toISOString().slice(0, 10);
}

// yyyy-mm-dd → Date at midday UTC, so the day never shifts in any time zone.
export function dateFromISO(iso) {
  return new Date(iso + 'T12:00:00Z');
}

export function formatDate(value, withYear = false) {
  const iso = toISODate(value);
  if (!iso) return '—';
  return dateFromISO(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

// Whole days from a to b (both yyyy-mm-dd). Positive when b is later.
export function daysBetween(aISO, bISO) {
  return Math.round((dateFromISO(bISO) - dateFromISO(aISO)) / DAY);
}

/**
 * Reads the date styles found in a real order sheet:
 *   17/08/2026 · 17-08-26 · 2026-08-17 · 5 September 2026 · 12 Aug · Aug 12 · September 5, 2026
 * Day comes first for numeric dates (Indian style). Returns yyyy-mm-dd, '' for
 * "no due date" / blank, or null when the text cannot be read.
 */
export function parseLooseDate(input, defaultYear = new Date().getFullYear()) {
  const raw = String(input || '').replace(/[\u200e\u200f\ufeff]/g, '').trim();
  if (!raw) return '';
  const text = raw.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ');

  if (/^(no|none|nil|na|n\/a|-+)\b/.test(text)) return '';

  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return isoFrom(Number(m[1]), Number(m[2]) - 1, Number(m[3]));

  m = text.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (m) return isoFrom(m[3] ? fullYear(m[3]) : defaultYear, Number(m[2]) - 1, Number(m[1]));

  m = text.match(/^(\d{1,2})[ -]?([a-z]+)\.?(?:[ -](\d{2,4}))?$/);
  if (m && m[2] in MONTHS) return isoFrom(m[3] ? fullYear(m[3]) : defaultYear, MONTHS[m[2]], Number(m[1]));

  m = text.match(/^([a-z]+)\.? (\d{1,2})(?: (\d{2,4}))?$/);
  if (m && m[1] in MONTHS) return isoFrom(m[3] ? fullYear(m[3]) : defaultYear, MONTHS[m[1]], Number(m[2]));

  return null;
}

// How the order stands today — drives the coloured tag on each card.
export function dueInfo(customer, today = todayISO()) {
  if (customer.status === 'Delivered') return { tone: 'done', label: 'Delivered' };
  if (customer.status === 'Cancelled') return { tone: 'plain', label: 'Cancelled' };

  const due = toISODate(customer.dueDate);
  if (!due) return { tone: 'plain', label: customer.status === 'Completed' ? 'Ready to send' : 'No due date' };

  const days = daysBetween(today, due);
  if (days < 0) return { tone: 'late', label: 'Overdue ' + -days + (days === -1 ? ' day' : ' days'), days };
  if (days === 0) return { tone: 'soon', label: 'Due today', days };
  if (days <= 3) return { tone: 'soon', label: 'Due in ' + days + (days === 1 ? ' day' : ' days'), days };
  return { tone: 'plain', label: 'Due in ' + days + ' days', days };
}

// Notes about our optional aim-to-finish date. Shown on the card and in the form.
export function completionWarnings(customer, today = todayISO()) {
  const notes = [];
  const due = toISODate(customer.dueDate);
  const complete = toISODate(customer.completionDate);
  if (complete && due && complete > due) notes.push('Aim-to-finish date is after the due date');
  if (complete && customer.status === 'Pending' && complete < today) notes.push('Past the aim-to-finish date');
  return notes;
}

// What the customer pays in total: just the price. Shipping and packaging are OUR costs —
// they come out of the price, they are never added on top of what the customer pays.
//   price ₹900, shipping ₹70, packaging ₹50 → customer pays ₹900, we keep ₹780.
export function orderTotal(customer) {
  return round2(Number(customer.price || 0));
}

// What the crocheter who made this order is paid (0 when we made it ourselves).
export function crocheterPay(customer) {
  return round2(Number(customer.crocheterPay || 0));
}

// What this order costs us besides yarn/materials: shipping, packaging and the crocheter's pay.
export function orderCosts(customer) {
  return round2(Number(customer.deliveryCharge || 0) + Number(customer.packaging || 0) + crocheterPay(customer));
}

// What we keep from the price after shipping, packaging and crocheter pay (before yarn/material cost).
export function orderNet(customer) {
  return round2(orderTotal(customer) - orderCosts(customer));
}

// Money received so far. Stored as advancePaid so older orders keep working.
// Capped at the price: older orders marked "paid in full" stored price + shipping, which
// the customer never actually paid on top.
export function amountReceived(customer) {
  return round2(Math.min(Number(customer.advancePaid || 0), Math.max(0, Number(customer.price || 0))));
}

// Still to collect = price − what has been paid.
export function balance(customer) {
  return round2(Math.max(0, orderTotal(customer) - amountReceived(customer)));
}

// Where the money stands, derived from the amounts so it can never disagree with them.
//   UNPAID  → nothing received yet
//   PARTIAL → advance (or part) received, balance still to collect
//   PAID    → everything received
export const PAYMENT_STATUS_LABELS = { UNPAID: 'Unpaid', PARTIAL: 'Advance paid', PAID: 'Fully paid' };

export function paymentStatus(customer) {
  const received = amountReceived(customer);
  if (balance(customer) <= 0) return 'PAID';
  return received > 0 ? 'PARTIAL' : 'UNPAID';
}

// The usual advance: half of the price.
export function suggestedAdvance(customer) {
  return round2(orderTotal(customer) * ADVANCE_SHARE);
}

// What the linked made pieces cost in yarn and materials (0 when none are linked).
export function madeCost(customer) {
  return round2((customer.products || []).reduce((sum, p) => sum + Number(p.cost || 0), 0));
}

// Price − made cost − shipping − packaging − crocheter pay. Null when no made piece is linked, because then we don't know.
export function orderMargin(customer) {
  if (!(customer.products || []).length) return null;
  return round2(orderNet(customer) - madeCost(customer));
}

// Newest order first: by order date, then by when it was added, then by order number.
function orderStamp(c) {
  const d = c.orderDate || c.createdAt;
  const t = d ? new Date(d).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

export function newestFirst(a, b) {
  return (
    orderStamp(b) - orderStamp(a) ||
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')) ||
    Number(b.orderNumber || 0) - Number(a.orderNumber || 0)
  );
}

// Everyone who has made orders for us, newest details first, so the form can fill in
// a crocheter's phone and address after picking their name once.
export function knownCrocheters(customers) {
  const map = new Map();
  for (const c of [...(customers || [])].sort(newestFirst)) {
    const name = String(c.crocheter || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const known = map.get(key) || { name, phone: '', address: '', orders: 0 };
    if (!known.phone && c.crocheterPhone) known.phone = c.crocheterPhone;
    if (!known.address && c.crocheterAddress) known.address = c.crocheterAddress;
    known.orders += 1;
    map.set(key, known);
  }
  return [...map.values()].sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name));
}

// ---------- the same person across many orders ----------

// "  Dhruv  " and "dhruv" are one person. Spelling differences (Dhruv / Dhurv) are not merged
// automatically; the Regulars page suggests them and lets you merge.
export function personKey(name) {
  return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function orderTime(c) {
  const d = c.orderDate || c.createdAt;
  return d ? new Date(d).getTime() : 0;
}

// One entry per person, most spent first. Cancelled orders are listed but not counted as spend.
export function groupByPerson(customers) {
  const map = new Map();
  for (const c of customers || []) {
    const key = personKey(c.name);
    if (!key) continue;
    const person =
      map.get(key) || { key, name: c.name, phone: '', orders: [], count: 0, spent: 0, received: 0, last: 0 };
    person.orders.push(c);
    const time = orderTime(c);
    if (time >= person.last) {
      person.last = time;
      person.name = String(c.name).trim();
    }
    if (c.phone && !person.phone) person.phone = c.phone;
    if (c.status !== 'Cancelled') {
      person.count += 1;
      person.spent = round2(person.spent + orderTotal(c));
      person.received = round2(person.received + amountReceived(c));
    }
    map.set(key, person);
  }
  for (const person of map.values()) person.orders.sort((a, b) => orderTime(b) - orderTime(a));
  return [...map.values()].sort((a, b) => b.spent - a.spent || b.count - a.count);
}

// Edit distance that counts a swap of two neighbouring letters as one change (Dhruv ↔ Dhurv).
export function nameDistance(a, b) {
  const s = personKey(a);
  const t = personKey(b);
  const d = Array.from({ length: s.length + 1 }, (_, i) => [i, ...Array(t.length).fill(0)]);
  for (let j = 1; j <= t.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[s.length][t.length];
}

// Probably the same person typed differently: same first letter, and one letter off for short
// names, two for long ones.
export function looksLikeSamePerson(a, b) {
  const s = personKey(a);
  const t = personKey(b);
  if (!s || !t || s === t) return false;
  // Typos rarely change the first letter; Janvi and Tanvi are two different people.
  if (s[0] !== t[0]) return false;
  const shortest = Math.min(s.length, t.length);
  if (shortest < 4) return false;
  return nameDistance(s, t) <= (shortest >= 8 ? 2 : 1);
}

// Where a completed order stands on the Completed page.
//   ready    → made, not shipped yet
//   shipped  → shipped, but money is still pending
//   finished → shipped and fully paid: the order is finished
export function completedStage(customer) {
  if (customer.status === 'Completed') return 'ready';
  if (customer.status === 'Delivered') return balance(customer) > 0 ? 'shipped' : 'finished';
  return null;
}

export const COMPLETED_STAGES = {
  ready: { label: 'Ready to ship', tone: 'plain' },
  shipped: { label: 'Payment pending', tone: 'soon' },
  finished: { label: 'Order finished', tone: 'done' },
};

// Totals for every completed / shipped order. Used by the Completed page and the dashboard.
export function completedSummary(customers) {
  const list = (customers || []).filter((c) => completedStage(c));
  const sum = (fn) => round2(list.reduce((total, c) => total + fn(c), 0));
  return {
    orders: list.length,
    ready: list.filter((c) => completedStage(c) === 'ready').length,
    shipped: list.filter((c) => completedStage(c) === 'shipped').length,
    finished: list.filter((c) => completedStage(c) === 'finished').length,
    making: sum((c) => Number(c.price || 0)),
    delivery: sum((c) => Number(c.deliveryCharge || 0)),
    packaging: sum((c) => Number(c.packaging || 0)),
    total: sum(orderTotal),
    net: sum(orderNet),
    received: sum(amountReceived),
    pending: sum(balance),
  };
}

// ---------- pasting rows from Excel / Google Sheets ----------

// Tab-separated text as spreadsheets copy it: cells with line breaks come wrapped in quotes.
export function parseTSV(input) {
  const src = String(input || '').replace(/[\u200e\u200f\ufeff]/g, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === '\t') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const HEADER_ALIASES = {
  orderDate: ['date', 'order date', 'ordered on'],
  name: ['name', 'customer', 'customer name'],
  itemName: ['item name', 'item', 'items', 'product', 'order'],
  advancePaid: ['advance paid', 'advance', 'paid'],
  price: ['price', 'total', 'amount', 'total price'],
  phone: ['phone number', 'phone', 'mobile', 'contact', 'phone no'],
  address: ['address', 'delivery address'],
  dueDate: ['due date', 'due'],
  completionDate: ['completion date', 'complete by', 'completion', 'aim to finish'],
  paymentMode: ['payment mode', 'payment type', 'mode of payment', 'cod'],
  deliveryCharge: ['delivery charge', 'delivery', 'shipping'],
  packaging: ['packaging', 'packing', 'packaging charge'],
  status: ['status', 'order status'],
  deliveryDate: ['delivery date', 'delivered on', 'delivered date'],
};

// The column layout of the order sheet this app was built from, used when no header row is pasted.
const DEFAULT_COLUMNS = {
  orderDate: 0,
  name: 1,
  itemName: 2,
  advancePaid: 3,
  price: 4,
  phone: 5,
  address: 6,
  dueDate: 9,
  deliveryCharge: 10,
  packaging: 11,
};

function normaliseHeader(cell) {
  return String(cell || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function headerColumns(row) {
  const cells = row.map(normaliseHeader);
  const columns = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const index = cells.findIndex((cell) => aliases.includes(cell));
    if (index >= 0) columns[field] = index;
  }
  return columns.name !== undefined && (columns.price !== undefined || columns.dueDate !== undefined)
    ? columns
    : null;
}

function cleanCell(value) {
  return String(value || '')
    .replace(/^"+|"+$/g, '')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

// "COD", "cash on delivery", "yes" under a COD column → COD; anything else → PREPAID.
function readPaymentMode(value) {
  const t = String(value || '').toLowerCase().trim();
  return /\bcod\b|cash on delivery|^(y|yes)$/.test(t) ? 'COD' : 'PREPAID';
}

// "Delivered", "done", "paid" → Delivered; "ready", "completed" → Completed; "cancelled" → Cancelled.
// Blank or anything else → Pending, so sheets without a Status column import exactly as before.
function readStatus(value) {
  const t = String(value || '').toLowerCase().trim();
  if (!t) return 'Pending';
  if (/cancel/.test(t)) return 'Cancelled';
  if (/deliver|shipped|sent|done|finish|paid/.test(t)) return 'Delivered';
  if (/complete|ready|made/.test(t)) return 'Completed';
  return 'Pending';
}

function cleanNumber(value) {
  const text = cleanCell(value).replace(/[₹,\s]|rs\.?/gi, '');
  return text;
}

/**
 * Turns pasted sheet text into form-shaped rows plus warnings.
 * Each result: { line, values, warnings } where values match the customer form.
 */
export function rowsFromSheet(input, defaultYear = new Date().getFullYear()) {
  const table = parseTSV(input).filter((row) => row.some((cell) => cleanCell(cell) !== ''));
  if (table.length === 0) return { rows: [], usedHeader: false };

  let columns = DEFAULT_COLUMNS;
  let start = 0;
  const fromHeader = headerColumns(table[0]);
  if (fromHeader) {
    columns = fromHeader;
    start = 1;
  }

  const cell = (row, field) => (columns[field] === undefined ? '' : cleanCell(row[columns[field]]));

  const rows = [];
  for (let r = start; r < table.length; r += 1) {
    const row = table[r];
    const warnings = [];

    const orderText = cell(row, 'orderDate');
    let orderDate = parseLooseDate(orderText, defaultYear);
    if (orderDate === null) {
      warnings.push('Could not read order date "' + orderText + '"');
      orderDate = '';
    } else if (!orderDate) {
      warnings.push('No order date');
    }

    const yearForDue = orderDate ? Number(orderDate.slice(0, 4)) : defaultYear;
    function readDue(field, label) {
      const text = cell(row, field);
      let iso = parseLooseDate(text, yearForDue);
      if (iso === null) {
        warnings.push('Could not read ' + label + ' "' + text + '"');
        return '';
      }
      // "5 Jan" on a December order means next January.
      if (iso && orderDate && !/\d{4}|\/\d{2}$/.test(text) && daysBetween(orderDate, iso) < -60) {
        iso = String(Number(iso.slice(0, 4)) + 1) + iso.slice(4);
      }
      return iso;
    }

    const dueDate = readDue('dueDate', 'due date');
    const completionDate = readDue('completionDate', 'completion date');
    if (dueDate && orderDate && dueDate < orderDate) warnings.push('Due date is before the order date');

    const status = readStatus(cell(row, 'status'));
    const deliveryDate = status === 'Delivered' ? readDue('deliveryDate', 'delivery date') : '';

    rows.push({
      line: r + 1,
      warnings,
      values: {
        orderDate,
        name: cell(row, 'name'),
        itemName: cell(row, 'itemName'),
        advancePaid: cleanNumber(row[columns.advancePaid]) || '0',
        price: cleanNumber(row[columns.price]),
        phone: cell(row, 'phone').replace(/\s+/g, ' '),
        address: cell(row, 'address'),
        dueDate,
        completionDate,
        deliveryCharge: cleanNumber(row[columns.deliveryCharge]) || '0',
        packaging: cleanNumber(row[columns.packaging]) || '0',
        paymentMode: readPaymentMode(cell(row, 'paymentMode')),
        deliveryDate,
        status,
      },
    });
  }

  return { rows, usedHeader: Boolean(fromHeader) };
}

// Used to skip rows that are already saved when the same sheet is pasted twice.
export function customerKey(c) {
  return [c.name, c.itemName, Number(c.price || 0)]
    .map((part) => String(part).toLowerCase().replace(/\s+/g, ' ').trim())
    .join('|');
}
