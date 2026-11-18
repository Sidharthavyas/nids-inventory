import localFont from 'next/font/local';
import Shell from '@/components/Shell';
import './globals.css';

// Fraunces and Karla (Google Fonts, SIL Open Font License), kept in app/fonts so the build
// never has to download them. Each file is a variable font covering weights 400–600.
const display = localFont({
  src: './fonts/Fraunces-latin.woff2',
  weight: '400 600',
  display: 'swap',
  variable: '--font-display',
  fallback: ['Georgia', 'serif'],
});

const body = localFont({
  src: './fonts/Karla-latin.woff2',
  weight: '400 600',
  display: 'swap',
  variable: '--font-body',
  fallback: ['system-ui', 'sans-serif'],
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
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
