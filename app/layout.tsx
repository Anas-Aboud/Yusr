import type { Metadata, Viewport } from 'next';
import { Tajawal } from 'next/font/google';
import VisitorAnalytics from '@/components/VisitorAnalytics';
import './globals.css';

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700', '800', '900'],
  display: 'swap',
  variable: '--font-tajawal',
});

export const metadata: Metadata = {
  title: 'يُسر',
  description: 'مساعد ذكي يفهم مشروعك ويختار أنشطته الرسمية من كتالوج بلدي.',
  icons: { icon: '/favicon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#06172d',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={tajawal.variable}>
      <body>
        {children}
        {process.env.VERCEL_ENV === 'production' && <VisitorAnalytics />}
      </body>
    </html>
  );
}
