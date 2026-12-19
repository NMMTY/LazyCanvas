/** @type {import('next').NextConfig} */
import withMDX from '@next/mdx'

const withMDXConfig = withMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
})

const nextConfig = {
  sassOptions: {
    compiler: "modern",
    silenceDeprecations: ["legacy-js-api", "if-function"],
  },
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  transpilePackages: ["next-mdx-remote"],
  serverExternalPackages: ["@napi-rs/canvas"],
  experimental: {
    serverMinification: true,
    serverActions: {
      bodySizeLimit: '2mb',
    },
    // Optimize package imports for react-icons
    optimizePackageImports: ['react-icons'],
  },
  // Configure image optimization
  images: {
    formats: ['image/avif', 'image/webp', "image/png", "image/jpeg"],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  // Reduce webpack cache size
  webpack: (config, { dev, isServer }) => {
    // yoga-layout (used by @nmmty/lazycanvas) loads its wasm with a top-level
    // await, which webpack only emits correctly with these two switched on.
    config.experiments = { ...config.experiments, topLevelAwait: true };
    config.output.environment = { ...config.output.environment, asyncFunction: true };

    // Only enable source maps in development
    if (!dev) {
      config.devtool = false;
    }
    
    // Optimize bundle size
    config.optimization = {
      ...config.optimization,
      moduleIds: 'deterministic',
    };
    
    // Disable persistent caching in production to reduce size
    if (!dev) {
      config.cache = false;
    }
    
    return config;
  },
  // Disable webpack cache in production
  generateBuildId: async () => {
    return `build-${Date.now()}`;
  },
};

export default withMDXConfig(nextConfig);
