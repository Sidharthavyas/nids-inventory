'use client';

import { usePathname } from 'next/navigation';
import Nav from '@/components/Nav';
import ReminderSync from '@/components/ReminderSync';

// The app frame: menu + page. The login page gets the whole screen, with no menu column.
export default function Shell({ children }) {
  const bare = usePathname() === '/login';
  return (
    <div className={bare ? 'shell shell-bare' : 'shell'}>
      {!bare && <Nav />}
      {!bare && <ReminderSync />}
      <main>{children}</main>
    </div>
  );
}
