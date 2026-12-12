import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { ContactFormSection } from '@/features/public/components/contact-form-section';

export default function ContactoPage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />
      <main className="flex-1">
        <ContactFormSection />
      </main>
      <SiteFooter />
    </div>
  );
}
