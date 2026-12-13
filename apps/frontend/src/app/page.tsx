import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PublicHomeContent } from '@/features/public/components/public-home-content';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="flex-1">
        <PublicHomeContent />
      </main>

      <SiteFooter />
    </div>
  );
}
