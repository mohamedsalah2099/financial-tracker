import { useEffect, useState } from 'react'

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

/** { usdToEgp, gold: { 24: { buy, sell }, … }, date } from eDahab, or null. */
async function fetchEdahab() {
  try {
    const res = await fetch(PRICES_URL, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) return null
    const data = await res.json()
    return { usdToEgp: Number(data.usdToEgp) || null, gold: data.gold ?? {}, date: data.fetchedAt?.slice(0, 10) }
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

async function fetchPrices() {
  const edahab = await fetchEdahab()
  const gold = edahab && Object.keys(edahab.gold).length ? edahab.gold : null
  if (edahab?.usdToEgp) {
    return { rate: edahab.usdToEgp, date: edahab.date, source: 'eDahab', gold }
  }
  const backup = await fetchCurrencyApi()
  if (!backup && !gold) return null
  return backup
    ? { ...backup, source: 'currency API', gold }
    : { rate: null, date: edahab.date, source: 'eDahab', gold }
}

/**
 * Today's EGP per $1 and gold prices (EGP per gram, by karat). Starts from the last
 * fetched prices (or the fallback rate), then updates once the sources answer.
 * Returns { rate, date, source, gold, status: 'live' | 'cached' | 'fallback' }.
 */
export function useLivePrices(fallbackRate) {
  const [state, setState] = useState(() => {
    const cached = readCache()
    return cached
      ? { ...cached, status: 'cached' }
      : { rate: fallbackRate, date: null, source: null, gold: null, status: 'fallback' }
  })

  useEffect(() => {
    let cancelled = false
    fetchPrices().then((live) => {
      if (cancelled || !live) return
      setState((prev) => {
        // Keep the last known value for anything this fetch couldn't get.
        const next = {
          ...live,
          rate: live.rate ?? prev.rate,
          gold: live.gold ?? prev.gold,
          status: 'live',
        }
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ ...next, status: undefined }))
        } catch {
          // the prices are still used for this visit
        }
        return next
      })
    })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
