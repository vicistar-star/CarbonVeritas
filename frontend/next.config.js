/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'carbonveritas.io',
      },
    ],
  },
};

module.exports = nextConfig;
