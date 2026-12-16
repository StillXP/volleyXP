import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  compiler: {
    styledComponents: true,
  },
  webpack(config) {
    config.resolve.alias['@volley/bracket'] = path.resolve(__dirname, '../bracket/src/index.ts')
    config.resolve.alias['@volley/bracket-model'] = path.resolve(__dirname, '../bracket/src/bracket-model/index.ts')
    return config
  },
}

export default nextConfig
