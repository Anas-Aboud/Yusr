import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // This folder sits inside another project; pin the root so Next doesn't pick up the parent's lockfile.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
