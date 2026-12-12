'use client';

import type { PublicOverview } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, HelpCircle, Quote } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest } from '@/services/api-client';

export function PublicCommunitySections() {
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['public', 'overview'],
    queryFn: () => apiRequest<PublicOverview>('/public/overview', { skipAuth: true }),
  });

  const testimonials = overviewQuery.data?.testimonials ?? [];
  const faqs = overviewQuery.data?.faqs ?? [];

  if (testimonials.length === 0 && faqs.length === 0) {
    return null;
  }

  return (
    <>
      {/* Testimonios autorizados */}
      {testimonials.length > 0 && (
        <section
          id="testimonios"
          className="border-t border-brand-forest/10 bg-white/70 py-16"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Voces de la Comunidad
              </p>
              <h2 className="font-serif text-4xl font-semibold text-brand-forest">
                Testimonios compartidos
              </h2>
              <p className="text-sm text-brand-ink/70">
                Experiencias personales publicadas únicamente con autorización expresa de cada
                participante.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((t) => (
                <Card
                  key={t.id}
                  className="flex flex-col justify-between border-brand-forest/15 bg-brand-cream/55"
                >
                  <CardContent className="flex h-full flex-col justify-between pt-6">
                    <div>
                      <Quote className="mb-3 h-6 w-6 text-brand-ochre/80" />
                      <p className="text-sm italic leading-relaxed text-brand-ink/85">
                        &ldquo;{t.content}&rdquo;
                      </p>
                    </div>
                    <div className="mt-5 border-t border-brand-forest/10 pt-3">
                      <p className="font-serif text-lg font-semibold text-brand-forest">
                        {t.authorName}
                      </p>
                      {t.location && (
                        <p className="text-xs text-brand-ink/60">{t.location}</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Preguntas Frecuentes (FAQ) */}
      {faqs.length > 0 && (
        <section
          id="faq"
          className="border-t border-brand-forest/10 bg-brand-cream py-16"
        >
          <div className="mx-auto max-w-4xl px-6">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Orientación Clara
              </p>
              <h2 className="mt-2 font-serif text-4xl font-semibold text-brand-forest">
                Preguntas frecuentes
              </h2>
            </div>

            <div className="mt-8 space-y-3">
              {faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="overflow-hidden rounded-xl border border-brand-forest/15 bg-white transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-brand-sand/25"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <HelpCircle className="h-4 w-4 shrink-0 text-brand-moss" />
                        <Badge variant="muted" className="text-[10px]">
                          {faq.category}
                        </Badge>
                        <span className="font-medium text-brand-forest">{faq.question}</span>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-brand-forest transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-brand-forest/10 bg-brand-cream/40 px-5 py-4 text-sm leading-relaxed text-brand-ink/80">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
