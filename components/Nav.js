'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/yarn', label: 'Yarn' },
  { href: '/materials', label: 'Materials' },
  { href: '/products', label: 'Products' },
  { href: '/customers', label: 'Customers' },
  { href: '/completed', label: 'Completed' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/stats', label: 'Monthly' },
  { href: '/reminders', label: 'Reminders' },
  { href: '/export', label: 'Export' },
];

function Icon({ name }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };

  if (name === 'Dashboard') {
    return (
      <svg {...common}>
        <path d="M4 13h7V4H4zM13 20h7v-9h-7zM4 20h7v-4H4zM13 8h7V4h-7z" />
      </svg>
    );
  }

  if (name === 'Yarn') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M7 7c4 2 6 5 7.5 9M17 7c-3 2.5-4.5 6-5 10M4.5 14c4-1 8-3.5 10.5-7" />
      </svg>
    );
  }

  if (name === 'Materials') {
    return (
      <svg {...common}>
        <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z" />
        <path d="M4 8.5 12 13l8-4.5M12 13v7" />
      </svg>
    );
  }

  if (name === 'Completed') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="m8.2 12.3 2.6 2.6 5-5.6" />
      </svg>
    );
  }

  if (name === 'Customers') {
    return (
      <svg {...common}>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.3c1.7.6 2.8 2.2 3.1 4.7" />
      </svg>
    );
  }

  if (name === 'Monthly') {
    return (
      <svg {...common}>
        <path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4" />
        <path d="M8.5 17v-2.5M12 17v-4M15.5 17v-1.5" />
      </svg>
    );
  }

  if (name === 'Reminders') {
    return (
      <svg {...common}>
        <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" />
        <path d="M10 20.5a2 2 0 0 0 4 0M3.5 7.5 6 5M20.5 7.5 18 5" />
      </svg>
    );
  }

  if (name === 'Export') {
    return (
      <svg {...common}>
        <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
      </svg>
    );
  }

  if (name === 'Expenses') {
    return (
      <svg {...common}>
        <path d="M4 7.5h16v10H4zM7 5h10M8 12h8M8 15h5" />
      </svg>
    );
  }

  // Products icon
  return (
    <svg {...common}>
      <path d="M12 3.5c2.5 0 4 1.7 4 3.8 0 1.4-.8 2.4-1.8 3.2 2.4 1.1 4.3 3.3 4.3 6.2v3.8H5.5v-3.8c0-2.9 1.9-5.1 4.3-6.2C8.8 9.7 8 8.7 8 7.3c0-2.1 1.5-3.8 4-3.8z" />
    </svg>
  );
}

function Brand() {
  return (
    <Link href="/" className="brand">
      <svg viewBox="0 0 24 24" fill="none" stroke="#e8a0a8" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M6 7c4 2.5 6.5 6 8 11M18 7c-3.5 3-5 7-5.5 11M3.5 14.5c5-1 9.5-4 12-8.5" />
      </svg>
      <span>Nidsscrochet</span>
    </Link>
  );
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  window.location.assign('/login');
}

// Phones: a top bar with a menu button on the right that drops the links down.
// Wide screens: the same links as a side rail (see .side-nav in globals.css).
export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the menu after moving to another page.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  if (pathname === '/login') return null;

  const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const current = links.find((link) => isActive(link.href));

  const list = (
    <>
      {links.map((link) => {
        const active = isActive(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={active ? 'nav-link active' : 'nav-link'}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={link.label} />
            <span>{link.label}</span>
          </Link>
        );
      })}
      <button type="button" className="nav-link nav-logout" onClick={logout}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4.5h4.5v15H14M10 8l-4 4 4 4M6 12h9" />
        </svg>
        <span>Log out</span>
      </button>
    </>
  );

  return (
    <>
      <header className="topbar">
        <Brand />
        {current && current.href !== '/' && <span className="topbar-page">{current.label}</span>}
        <button
          type="button"
          className={open ? 'menu-btn open' : 'menu-btn'}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="menu-panel"
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
          <span />
        </button>
      </header>

      {open && <div className="menu-backdrop" onClick={() => setOpen(false)} />}
      <nav id="menu-panel" className={open ? 'menu-panel open' : 'menu-panel'} aria-label="Main navigation" hidden={!open}>
        {list}
      </nav>

      <nav className="side-nav" aria-label="Main navigation">
        <Brand />
        {list}
      </nav>
    </>
  );
}