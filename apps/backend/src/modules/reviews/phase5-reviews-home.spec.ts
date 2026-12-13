import {
  createProductReviewSchema,
  moderateReviewSchema,
  updateGlobalReviewModerationSchema,
  updateHomepageConfigSchema,
} from '@suma-kaugsai/shared-validation';
import {
  DEFAULT_HOMEPAGE_CONFIG,
  resolveEffectiveReviewModerationMode,
} from './reviews.service';

describe('Fase 5 — Configuración de Home y Moderación Jerárquica de Reseñas', () => {
  describe('updateHomepageConfigSchema', () => {
    it('acepta la configuración por defecto y el modo personalizado con límites válidos', () => {
      const parsedDefault = updateHomepageConfigSchema.parse(DEFAULT_HOMEPAGE_CONFIG);
      expect(parsedDefault.visibilityMode).toBe('all');
      expect(parsedDefault.productsSortMode).toBe('most_sold');
      expect(parsedDefault.cabinsSortMode).toBe('most_booked');

      const parsedCustom = updateHomepageConfigSchema.parse({
        ...DEFAULT_HOMEPAGE_CONFIG,
        visibilityMode: 'custom',
        showHero: true,
        showPillars: false,
        showTopProducts: true,
        topProductsLimit: 12,
        storeVisibilityMode: 'featured_only',
        showTopCabins: true,
        topCabinsLimit: 4,
        cabinsSortMode: 'top_rated',
        showFeaturedStores: false,
      });
      expect(parsedCustom.visibilityMode).toBe('custom');
      expect(parsedCustom.topProductsLimit).toBe(12);
      expect(parsedCustom.storeVisibilityMode).toBe('featured_only');
    });

    it('rechaza límites fuera del rango 1..24 o modos inválidos', () => {
      expect(
        updateHomepageConfigSchema.safeParse({
          ...DEFAULT_HOMEPAGE_CONFIG,
          topProductsLimit: 0,
        }).success,
      ).toBe(false);

      expect(
        updateHomepageConfigSchema.safeParse({
          ...DEFAULT_HOMEPAGE_CONFIG,
          topCabinsLimit: 30,
        }).success,
      ).toBe(false);

      expect(
        updateHomepageConfigSchema.safeParse({
          ...DEFAULT_HOMEPAGE_CONFIG,
          visibilityMode: 'parcial',
        }).success,
      ).toBe(false);
    });
  });

  describe('updateGlobalReviewModerationSchema', () => {
    it('acepta combinaciones válidas de moderación global', () => {
      const res = updateGlobalReviewModerationSchema.parse({
        productsModerationMode: 'automatica',
        cabinsModerationMode: 'revision_manual',
      });
      expect(res.productsModerationMode).toBe('automatica');
      expect(res.cabinsModerationMode).toBe('revision_manual');
    });

    it('rechaza heredar_global como modo global', () => {
      expect(
        updateGlobalReviewModerationSchema.safeParse({
          productsModerationMode: 'heredar_global',
          cabinsModerationMode: 'revision_manual',
        }).success,
      ).toBe(false);
    });
  });

  describe('createProductReviewSchema y moderateReviewSchema', () => {
    it('valida estrellas 1..5 y comentario mínimo de 5 caracteres', () => {
      const ok = createProductReviewSchema.parse({
        rating: 5,
        comment: 'Excelente calidad artesanal y empaque cuidado.',
      });
      expect(ok.rating).toBe(5);

      expect(
        createProductReviewSchema.safeParse({ rating: 6, comment: 'Muy bueno!' }).success,
      ).toBe(false);
      expect(
        createProductReviewSchema.safeParse({ rating: 4, comment: 'Ok' }).success,
      ).toBe(false);
    });

    it('valida estados finales permitidos en moderación administrativa', () => {
      expect(
        moderateReviewSchema.parse({
          moderationStatus: 'aprobada',
          moderationNotes: 'Verificada sin novedades',
        }).moderationStatus,
      ).toBe('aprobada');

      expect(
        moderateReviewSchema.safeParse({
          moderationStatus: 'pendiente_revision',
        }).success,
      ).toBe(false);
    });
  });

  describe('resolveEffectiveReviewModerationMode (jerarquía entidad -> global)', () => {
    it('prioriza el override de la entidad sobre la política global', () => {
      expect(resolveEffectiveReviewModerationMode('automatica', 'revision_manual')).toBe(
        'automatica',
      );
      expect(resolveEffectiveReviewModerationMode('revision_manual', 'automatica')).toBe(
        'revision_manual',
      );
    });

    it('hereda la política global cuando la entidad usa heredar_global o es nula', () => {
      expect(resolveEffectiveReviewModerationMode('heredar_global', 'automatica')).toBe(
        'automatica',
      );
      expect(resolveEffectiveReviewModerationMode('heredar_global', 'revision_manual')).toBe(
        'revision_manual',
      );
      expect(resolveEffectiveReviewModerationMode(null, 'automatica')).toBe('automatica');
      expect(resolveEffectiveReviewModerationMode(undefined, 'revision_manual')).toBe(
        'revision_manual',
      );
    });
  });
});
