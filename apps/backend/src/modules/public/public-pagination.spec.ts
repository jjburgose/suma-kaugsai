import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { PublicController } from './public.controller';

function buildControllerWithSettings(settings: Array<{ key: string; value: unknown }>) {
  const prismaMock = {
    setting: { findMany: jest.fn(() => 'settings-query') },
    ceremony: { count: jest.fn(() => 'ceremonies-count') },
    taita: { count: jest.fn(() => 'taitas-count') },
    product: { count: jest.fn(() => 'products-count') },
    faq: { findMany: jest.fn(() => 'faqs-query') },
    testimonial: { findMany: jest.fn(() => 'testimonials-query') },
    $transaction: jest.fn().mockResolvedValue([settings, 4, 2, 10, [], []]),
  };

  return new PublicController(prismaMock as never);
}

describe('PublicController — configuración global de paginación', () => {
  it('usa 6 elementos por página de forma predeterminada cuando no hay settings guardados', async () => {
    const controller = buildControllerWithSettings([]);
    const overview = await controller.getOverview();

    expect(overview.pagination).toEqual({
      defaultPageSize: DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
      homePageSize: 6,
      ceremoniesPageSize: 6,
      cabinsPageSize: 6,
      taitasPageSize: 6,
      storePageSize: 6,
      culturalEventsPageSize: 6,
      memoriesPageSize: 6,
    });
  });

  it('hereda el valor global configurado y respeta overrides por sección acotados entre 1 y 48', async () => {
    const controller = buildControllerWithSettings([
      { key: 'pagination.default_page_size', value: 9 },
      { key: 'pagination.home_page_size', value: 6 },
      { key: 'pagination.store_page_size', value: 12 },
      { key: 'pagination.cabins_page_size', value: 999 },
      { key: 'pagination.taitas_page_size', value: -5 },
    ]);

    const overview = await controller.getOverview();

    expect(overview.pagination).toEqual({
      defaultPageSize: 9,
      homePageSize: 6,
      ceremoniesPageSize: 9,
      cabinsPageSize: 48,
      taitasPageSize: 9,
      storePageSize: 12,
      culturalEventsPageSize: 9,
      memoriesPageSize: 9,
    });
  });

  it('expone modulesVisibility con todos activos en modo all y respeta ocultamiento en modo custom', async () => {
    const allController = buildControllerWithSettings([
      { key: 'home.visibility_mode', value: 'all' },
      { key: 'home.show_nav_ceremonies', value: false },
      { key: 'home.show_nav_store', value: false },
    ]);
    const allOverview = await allController.getOverview();
    expect(allOverview.modulesVisibility).toEqual({
      ceremonies: true,
      spiritualCleansings: true,
      culturalEvents: true,
      cabins: true,
      taitas: true,
      memories: true,
      store: true,
    });

    const customController = buildControllerWithSettings([
      { key: 'home.visibility_mode', value: 'custom' },
      { key: 'home.show_nav_ceremonies', value: false },
      { key: 'home.show_nav_spiritual_cleansings', value: false },
      { key: 'home.show_nav_cultural_events', value: true },
      { key: 'home.show_nav_cabins', value: true },
      { key: 'home.show_nav_taitas', value: false },
      { key: 'home.show_nav_memories', value: false },
      { key: 'home.show_nav_store', value: true },
    ]);
    const customOverview = await customController.getOverview();
    expect(customOverview.modulesVisibility).toEqual({
      ceremonies: false,
      spiritualCleansings: false,
      culturalEvents: true,
      cabins: true,
      taitas: false,
      memories: false,
      store: true,
    });
  });
});
