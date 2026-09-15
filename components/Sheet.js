'use client';

import { useEffect } from 'react';

/**
 * A form container. On a phone it slides up from the bottom so it sits under
 * your thumb; on a wide screen the same markup is centred as a dialog.
 */
export default function Sheet({ title, onClose, children }) {
  useEffect(() => {
    // Stop the page behind the sheet from scrolling.
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div
      className="backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
