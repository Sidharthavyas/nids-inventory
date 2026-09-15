import { Fraunces, Karla } from 'next/font/google';
import Nav from '@/components/Nav';
import './globals.css';

const display = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-display',
});

const body = Karla({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
});

export const metadata = {
  title: 'Nidsscrochet Inventory',
  description: 'Yarn, materials and products for Nidsscrochet.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#fbf5f0',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={display.variable + ' ' + body.variable}>
      <body>
        <div className="shell">
          <Nav />
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
