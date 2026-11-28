import { GET } from './api/prices.js'

/** Serves /api/prices on the dev and preview servers with the same code Vercel runs. */
export default function prices() {
  const handler = async (req, res, next) => {
    if (req.url.split('?')[0] !== '/api/prices') return next()
    const response = await GET()
    res.statusCode = response.status
    response.headers.forEach((value, key) => res.setHeader(key, value))
    res.end(await response.text())
  }

  return {
    name: 'prices',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
