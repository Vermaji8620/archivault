import type { NextConfig } from 'next'

const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api').replace(/\/+$/, '')

const nextConfig: NextConfig = {
  async rewrites() {
    return [{
      source: '/api/:path*',
      destination: `${apiBase}/:path*`,
    }]
  },
}

export default nextConfig
