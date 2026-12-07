/**
 * Reads gold and dollar prices from eDahab's home page (https://edahabapp.com/).
 * Used on the server only (api/prices.js and prices-plugin.js): the site doesn't
 * allow browsers on other sites to read it directly.
 */

export const EDAHAB_URL = 'https://edahabapp.com/'

const toNumber = (text) => Number(String(text).replace(/,/g, ''))

/** Turns the page into { gold: { 24: { sell, buy }, 21: …, … }, usdToEgp } (EGP per gram / per $1). */
export function parseEdahab(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

  // A table row, sell then buy: "الذهب عيار 24 6,766 جنيه 6,743 جنيه". The labels are optional
  // because the older layout had them: "الذهب عيار 24: بيع: 6634 جنيه شراء: 6611 جنيه".
  const gold = {}
  for (const m of text.matchAll(/الذهب عيار\s*(\d+)\s*:?\s+(?:بيع\s*:?\s*)?([\d,.]+)\s*جنيه\s*(?:شراء\s*:?\s*)?([\d,.]+)\s*جنيه/g)) {
    const sell = toNumber(m[2])
    const buy = toNumber(m[3])
    if (sell > 0 && buy > 0) gold[m[1]] = { sell, buy }
  }

  // "الدولار الأمريكي: 54.77 جنيه" in the official-market currency list.
  const usd = text.match(/الدولار الأمريكي\s*:?\s*([\d,.]+)/)
  const usdToEgp = usd ? toNumber(usd[1]) : NaN

  return { gold, usdToEgp: usdToEgp > 0 ? usdToEgp : null }
}

/** Fetches and parses the page; throws if the prices can't be found. */
export async function fetchEdahabPrices() {
  const res = await fetch(EDAHAB_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (personal finance tracker)', Accept: 'text/html' },
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error(`eDahab answered HTTP ${res.status}`)
  const prices = parseEdahab(await res.text())
  if (!Object.keys(prices.gold).length && !prices.usdToEgp) throw new Error('prices not found on eDahab')
  return { ...prices, source: 'eDahab', fetchedAt: new Date().toISOString() }
}
