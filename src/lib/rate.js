import { useCallback, useEffect, useState } from 'react'

/** Gold and dollar prices from eDahab, read through our own server (api/prices.js). */
const PRICES_URL = '/api/prices'
/** Backup for the dollar rate; the second URL is the API's documented fallback mirror. */
const RATE_URLS = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
  'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
]
const CACHE_KEY = 'wedding-finance-live-prices'

function readCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    return Number(cached?.rate) > 0 ? cached : null
  } catch {
    return null
  }
}

/**
 * { usdToEgp, gold: { 24: { buy, sell }, … }, date, updatedAt } from eDahab, or null.
 * `fresh` skips the server's 15-minute cache (a unique URL), for the Update button.
 */
async function fetchEdahab(fresh) {
  try {
    const url = fresh ? `${PRICES_URL}?fresh=${Date.now()}` : PRICES_URL
    const res = await fetch(url, { cache: fresh ? 'no-store' : 'default', signal: AbortSignal.timeout(12000) })
    if (!res.ok) return null
    const data = await res.json()
    return {
      usdToEgp: Number(data.usdToEgp) || null,
      gold: data.gold ?? {},
      date: data.fetchedAt?.slice(0, 10),
      updatedAt: data.fetchedAt,
    }
  } catch {
    return null
  }
}

async function fetchCurrencyApi() {
  for (const url of RATE_URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (!res.ok) continue
      const data = await res.json()
      const rate = Number(data?.usd?.egp)
      if (rate > 0) return { rate: Math.round(rate * 100) / 100, date: data.date }
    } catch {
      // try the next URL
    }
  }
  return null
}

async function fetchPrices(fresh) {
  const edahab = await fetchEdahab(fresh)
  const gold = edahab && Object.keys(edahab.gold).length ? edahab.gold : null
  const updatedAt = edahab?.updatedAt ?? new Date().toISOString()
  if (edahab?.usdToEgp) {
    return { rate: edahab.usdToEgp, date: edahab.date, source: 'eDahab', gold, updatedAt }
  }
  const backup = await fetchCurrencyApi()
  if (!backup && !gold) return null
  return backup
    ? { ...backup, source: 'currency API', gold, updatedAt }
    : { rate: null, date: edahab.date, source: 'eDahab', gold, updatedAt }
}

/**
 * Today's EGP per $1 and gold prices (EGP per gram, by karat). Starts from the last
 * fetched prices (or the fallback rate), then updates once the sources answer.
 * Returns { rate, date, source, gold, updatedAt, status: 'live' | 'cached' | 'fallback',
 * loading, refresh }. `refresh()` fetches fresh prices and resolves to true if the gold price was updated.
 */
export function useLivePrices(fallbackRate) {
  const [state, setState] = useState(() => {
    const cached = readCache()
    return cached
      ? { ...cached, status: 'cached' }
      : { rate: fallbackRate, date: null, source: null, gold: null, updatedAt: null, status: 'fallback' }
  })
  const [loading, setLoading] = useState(false)

  /** Saves fetched prices, keeping the last known value for anything this fetch missed. */
  const apply = useCallback((live) => {
    setState((prev) => {
      const next = {
        ...live,
        rate: live.rate ?? prev.rate,
        gold: live.gold ?? prev.gold,
        // Don't show an old gold price as just updated.
        updatedAt: live.gold ? live.updatedAt : prev.updatedAt,
        status: 'live',
      }
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ...next, status: undefined }))
      } catch {
        // the prices are still used for this visit
      }
      return next
    })
  }, [])

  // On page open: a quiet load (the server may answer from its 15-minute cache).
  useEffect(() => {
    fetchPrices(false).then((live) => {
      if (live) apply(live)
    })
  }, [apply])

  // The Update button: fresh prices from eDahab, with a spinner while it loads.
  const refresh = useCallback(async () => {
    setLoading(true)
    const live = await fetchPrices(true)
    setLoading(false)
    if (!live) return false
    apply(live)
    return Boolean(live.gold)
  }, [apply])

  return { ...state, loading, refresh }
}
