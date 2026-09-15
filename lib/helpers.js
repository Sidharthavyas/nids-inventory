// Small shared helpers used by the API routes.

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// Turns form input into a number. Returns NaN when it is not a usable number.
export function toNumber(value) {
  if (value === '' || value === null || value === undefined) return NaN;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Friendly error response. We never send raw database errors to the browser.
export function fail(message, status = 400) {
  return Response.json({ error: message }, { status });
}

export function serverError(error, message = 'Something went wrong. Please try again.') {
  console.error(error);
  return Response.json({ error: message }, { status: 500 });
}

export function money(value) {
  return '\u20B9' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function grams(value) {
  const n = Number(value || 0);
  return (Number.isInteger(n) ? n : round2(n)) + ' g';
}
