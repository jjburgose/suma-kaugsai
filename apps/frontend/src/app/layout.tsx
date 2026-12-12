import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import { QueryProvider } from '@/components/providers/query-provider';
import { FloatingCartButton } from '@/components/layout/floating-cart-button';
import { AuthProvider } from '@/features/auth/components/auth-provider';
import './globals.css';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Suma Kaugsai — Vivir Bonito',
  description:
    'Maloca de sanación ancestral dedicada a la transmisión de saberes tradicionales, acompañamiento espiritual y productos tradicionales.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1E3A2F',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${cormorant.variable} ${jakarta.variable}`}>
      <body className="min-h-screen overflow-x-hidden font-sans">
        <QueryProvider>
          <AuthProvider>
            {children}
            <FloatingCartButton />
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
