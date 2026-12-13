import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: ['/', '/plan'], disallow: ['/admin', '/api/', '/legacy', '/for/', '/demo', '/investors', '/scan', '/start', '/new-world'] },
    sitemap: 'https://vbild.ai/sitemap.xml',
  }
}
