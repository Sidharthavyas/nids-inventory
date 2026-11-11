'use client';

export function PlusIcon() {
  return (
    <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

// The floating "add" button on phones: a plus icon and a short label.
export default function Fab({ onClick, label }) {
  return (
    <button type="button" className="fab" onClick={onClick} aria-label={label}>
      <PlusIcon />
      <span>{label}</span>
    </button>
  );
}
