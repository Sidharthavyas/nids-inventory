'use client';

import { useEffect, useRef, useState } from 'react';

// Full-screen photo viewer. Tap outside the photo or × to close; arrows, keys or a swipe
// move between photos.
export default function Lightbox({ images, start = 0, title, onClose }) {
  const [index, setIndex] = useState(start);
  const [loaded, setLoaded] = useState(false);
  const touch = useRef(null);
  const count = images.length;

  const go = (by) => {
    if (count < 2) return;
    setLoaded(false);
    setIndex((i) => (i + by + count) % count);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    // Put back whatever was there, so an order form open underneath stays locked.
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  if (count === 0) return null;
  const current = images[Math.min(index, count - 1)];

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Photo'}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="lightbox-bar">
        <span>
          {title}
          {count > 1 ? ' · ' + (index + 1) + ' / ' + count : ''}
        </span>
        <button type="button" className="lightbox-close" onClick={onClose} aria-label="Close photo">
          ×
        </button>
      </div>

      {!loaded && <div className="lightbox-spinner" aria-hidden="true" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={current.src}
        src={current.src}
        alt={title ? 'Photo for ' + title : 'Order photo'}
        className={'lightbox-img' + (loaded ? ' on' : '')}
        onLoad={() => setLoaded(true)}
        onClick={(e) => e.stopPropagation()}
      />

      {count > 1 && (
        <>
          <button type="button" className="lightbox-nav prev" onClick={() => go(-1)} aria-label="Previous photo">
            ‹
          </button>
          <button type="button" className="lightbox-nav next" onClick={() => go(1)} aria-label="Next photo">
            ›
          </button>
        </>
      )}
    </div>
  );
}
