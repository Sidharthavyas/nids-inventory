'use client';

import { useEffect, useRef, useState } from 'react';
import { downloadPhotos } from '@/lib/download';

// Full-screen photo viewer. Tap outside the photo or × to close; arrows, keys or a swipe
// move between photos. Download saves the photo on screen, All saves every photo of the order.
export default function Lightbox({ images, start = 0, title, onClose }) {
  const [index, setIndex] = useState(start);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const touch = useRef(null);
  const count = images.length;

  const go = (by) => {
    if (count < 2) return;
    setLoaded(false);
    setError('');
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

  async function download(which) {
    setSaving(which);
    setError('');
    try {
      const all = images.map((image, i) => ({ src: image.src, number: i + 1 }));
      await downloadPhotos(which === 'all' ? all : [all[Math.min(index, count - 1)]], title);
    } catch (e) {
      setError(e.message || 'Could not download the photo. Please try again.');
    } finally {
      setSaving('');
    }
  }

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
        <span>{title}</span>
        <div className="lightbox-actions">
          <button type="button" className="lightbox-save" onClick={() => download('one')} disabled={!!saving} aria-label="Download this photo">
            <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11M7 10l5 5 5-5M5 19h14" />
            </svg>
            {saving === 'one' ? 'Saving…' : 'Download'}
          </button>
          {count > 1 && (
            <button type="button" className="lightbox-save" onClick={() => download('all')} disabled={!!saving} aria-label={'Download all ' + count + ' photos'}>
              {saving === 'all' ? 'Saving…' : 'All ' + count}
            </button>
          )}
          <button type="button" className="lightbox-close" onClick={onClose} aria-label="Close photo">
            ×
          </button>
        </div>
      </div>
      {count > 1 && <p className="lightbox-count">{index + 1 + ' / ' + count}</p>}
      {error && <p className="lightbox-error" role="alert">{error}</p>}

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
