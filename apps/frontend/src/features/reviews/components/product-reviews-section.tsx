'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Loader2, MessageSquare, Star } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { ApiClientError } from '@/services/api-client';

interface ProductReviewsSectionProps {
  productId: string;
  productSlug: string;
  productName: string;
  ratingAvg: number;
  ratingCount: number;
}

export function ProductReviewsSection({
  productId,
  productSlug,
  productName,
  ratingAvg,
  ratingCount,
}: ProductReviewsSectionProps) {
  const queryClient = useQueryClient();
  const authStatus = useAuthStore((s) => s.status);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ['public', 'product-reviews', productId],
    queryFn: () => reviewsApi.listPublicProductReviews(productId),
    enabled: Boolean(productId),
  });

  const eligibleQuery = useQuery({
    queryKey: ['my', 'eligible-product-reviews'],
    queryFn: () => reviewsApi.listMyEligibleProducts(),
    enabled: authStatus === 'authenticated',
  });

  const myPurchasesForProduct = (eligibleQuery.data ?? []).filter((e) => e.productId === productId);
  const pendingReviewPurchase = myPurchasesForProduct.find((e) => !e.existingReview);
  const existingReviewPurchase = myPurchasesForProduct.find((e) => Boolean(e.existingReview));

  const submitMutation = useMutation({
    mutationFn: () =>
      reviewsApi.createProductReview(productId, {
        orderId: pendingReviewPurchase?.orderId,
        rating,
        comment: comment.trim(),
      }),
    onSuccess: (res) => {
      setComment('');
      setRating(5);
      setFeedback({
        type: res.publishedImmediately ? 'success' : 'info',
        message: res.message,
      });
      void queryClient.invalidateQueries({ queryKey: ['public', 'product-reviews', productId] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'product', productSlug] });
      void queryClient.invalidateQueries({ queryKey: ['my', 'eligible-product-reviews'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const reviews = reviewsQuery.data ?? [];

  return (
    <section className="mt-12 space-y-6 border-t border-brand-forest/15 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Opiniones Verificadas
          </p>
          <h2 className="font-serif text-3xl font-semibold text-brand-forest">
            Calificaciones de {productName}
          </h2>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-brand-forest/15 bg-white px-4 py-2.5">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`h-4 w-4 ${
                  n <= Math.round(ratingAvg)
                    ? 'fill-yellow-400 text-yellow-500'
                    : 'text-brand-ink/20'
                }`}
              />
            ))}
          </div>
          <span className="font-serif text-lg font-semibold text-brand-forest">
            {ratingCount > 0 ? ratingAvg.toFixed(1) : '—'}
          </span>
          <span className="text-xs text-brand-ink/60">
            ({ratingCount} reseña{ratingCount === 1 ? '' : 's'})
          </span>
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Formulario o estado del comprador */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquare className="h-4 w-4 text-brand-forest" />
            Tu calificación
          </CardTitle>
        </CardHeader>
        <CardContent>
          {authStatus !== 'authenticated' ? (
            <p className="text-sm text-brand-ink/75">
              ¿Compraste este producto?{' '}
              <Link
                href={`/auth/login?next=/tienda/${productSlug}`}
                className="font-semibold text-brand-forest underline"
              >
                Inicia sesión
              </Link>{' '}
              para compartir tu calificación verificada.
            </p>
          ) : pendingReviewPurchase ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (comment.trim().length < 5) {
                  setFeedback({
                    type: 'error',
                    message: 'Escribe un comentario de al menos 5 caracteres.',
                  });
                  return;
                }
                submitMutation.mutate();
              }}
            >
              <p className="text-xs text-brand-ink/70">
                Compra verificada en el pedido{' '}
                <span className="font-mono font-semibold text-brand-forest">
                  {pendingReviewPurchase.orderCode}
                </span>
                .
              </p>

              <div className="space-y-1.5">
                <Label>Calificación (1 a 5 estrellas)</Label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className="rounded p-1 transition-transform hover:scale-110"
                      aria-label={`${n} estrellas`}
                    >
                      <Star
                        className={`h-6 w-6 ${
                          n <= rating ? 'fill-yellow-400 text-yellow-500' : 'text-brand-ink/25'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-semibold text-brand-forest">{rating}/5</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Tu experiencia con el producto</Label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={2000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Cuéntanos sobre la calidad, elaboración y entrega del producto..."
                  className="w-full rounded-xl border border-brand-forest/20 bg-white px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>

              <Button type="submit" disabled={submitMutation.isPending}>
                {submitMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Enviar calificación
              </Button>
            </form>
          ) : existingReviewPurchase?.existingReview ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-brand-ink/80">
              {existingReviewPurchase.existingReview.moderationStatus === 'aprobada' ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>Ya calificaste este producto ({existingReviewPurchase.existingReview.rating}/5 ★) y tu reseña está publicada.</span>
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4 text-amber-600" />
                  <span>
                    Ya enviaste tu calificación ({existingReviewPurchase.existingReview.rating}/5 ★).
                    Estado actual:{' '}
                    <Badge variant="ochre">
                      {existingReviewPurchase.existingReview.moderationStatus === 'pendiente_revision'
                        ? 'Pendiente de revisión'
                        : existingReviewPurchase.existingReview.moderationStatus}
                    </Badge>
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-brand-ink/70">
              Las calificaciones están habilitadas únicamente para clientes con compra confirmada de
              este producto.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Listado de reseñas aprobadas */}
      {reviewsQuery.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando calificaciones...
        </div>
      ) : reviews.length === 0 ? (
        <p className="rounded-xl border border-dashed border-brand-forest/20 bg-white/70 p-6 text-center text-sm text-brand-ink/65">
          Este producto aún no tiene reseñas publicadas. ¡Sé la primera persona en calificarlo
          después de tu compra!
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reviews.map((rev) => (
            <Card key={rev.id}>
              <CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-brand-forest">{rev.authorName}</p>
                    <p className="text-[11px] text-brand-ink/55">
                      Compra verificada ·{' '}
                      {new Date(rev.createdAt).toLocaleDateString('es-CO', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`h-3.5 w-3.5 ${
                          n <= rev.rating ? 'fill-yellow-400 text-yellow-500' : 'text-brand-ink/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-brand-ink/85">
                  {rev.comment}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
