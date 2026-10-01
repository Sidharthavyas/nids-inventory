'use client';

// "‹ Previous · Page 2 of 4 · Next ›" under a long list.
export default function Pager({ page, pageCount, onChange, label = 'items' }) {
  if (pageCount <= 1) return null;

  return (
    <nav className="pager" aria-label={'Pages of ' + label}>
      <button
        type="button"
        className="btn btn-quiet pager-btn"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        ‹ Prev
      </button>
      <span className="pager-count">
        Page <strong>{page}</strong> of {pageCount}
      </span>
      <button
        type="button"
        className="btn btn-quiet pager-btn"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount}
        aria-label="Next page"
      >
        Next ›
      </button>
    </nav>
  );
}

// The slice of a list for one page, with the page clamped to what exists.
export function paginate(list, page, perPage) {
  const pageCount = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * perPage;
  return { items: list.slice(start, start + perPage), page: current, pageCount, start };
}
