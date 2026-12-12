const enableStandalone =
  process.platform !== 'win32' || process.env.NEXT_OUTPUT_STANDALONE === 'true';

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(enableStandalone ? { output: 'standalone' } : {}),
  transpilePackages: ['@suma-kaugsai/shared-types', '@suma-kaugsai/shared-validation'],
  images: {
    unoptimized: false,
  },
  webpack: (config, { dev }) => {
    // En Windows (especialmente bajo OneDrive), la caché persistente en disco de Webpack
    // suele provocar errores EBUSY al recompilar rutas en desarrollo.
    if (dev && process.platform === 'win32') {
      config.cache = { type: 'memory' };
    }
    return config;
  },
};

module.exports = nextConfig;
