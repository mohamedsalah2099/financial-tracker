import { fetchEdahabPrices } from '../src/lib/edahab.js'

/**
 * GET /api/prices -> today's gold (EGP per gram, by karat) and dollar prices from eDahab.
 * Runs on the server because eDahab doesn't let browsers on other sites read it.
 * Vercel's CDN keeps the answer for 15 minutes, so eDahab is read at most that often.
 */
export async function GET() {
  try {
    const prices = await fetchEdahabPrices()
    return new Response(JSON.stringify(prices), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
      },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }
}
