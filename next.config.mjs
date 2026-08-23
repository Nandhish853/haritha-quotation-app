/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.bsh-group.com',
      },
      {
        protocol: 'https',
        hostname: 'www.bosch-home.in',
      },
      {
        protocol: 'https',
        hostname: 'www.siemens-home.bsh-group.in',
      },
    ],
  },
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3', 'sharp', 'puppeteer-core'],
  },
};

export default nextConfig;
