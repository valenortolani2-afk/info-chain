import { cached } from './cache.js'
import { NotFound, failureOf, getText } from './http.js'

const DAY = 86_400_000
const HOUR = 60 * 60_000
const TTL = HOUR
const RETRY_AFTER = 30_000

/** Coin Metrics usa una unidad distinta para cada moneda: unit la convierte a hashes por segundo. */
const ASSETS = {
  bitcoin: { code: 'btc', unit: 1e12 },
  'bitcoin-cash': { code: 'bch', unit: 1e12 },
  litecoin: { code: 'ltc', unit: 1e12 },
  dogecoin: { code: 'doge', unit: 1e12 },
  'ethereum-classic': { code: 'etc', unit: 1e12 },
  dash: { code: 'dash', unit: 1e9 },
  zcash: { code: 'zec', unit: 1e9 },
  monero: { code: 'xmr', unit: 1 },
}

/** Historial diario de la tasa de hash. CoinGecko no tiene este dato: lo dan Coin Metrics y, para Kaspa, su propia API. */
export function hashRate(id) {
  if (id !== 'kaspa' && !Object.hasOwn(ASSETS, id)) throw new NotFound('moneda')
  return cached(
    `hashrate:${id}`,
    TTL,
    () => failureOf(id === 'kaspa' ? kaspa() : coinMetrics(ASSETS[id])),
    RETRY_AFTER,
  )
}

async function coinMetrics(asset) {
  const url = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics'
    + `?assets=${encodeURIComponent(asset.code)}&metrics=HashRate&frequency=1d&page_size=10000`
  const body = JSON.parse(await getText(url))
  if (!body?.data) throw new Error('respuesta vacía')
  const points = body.data
    .filter((p) => p.HashRate != null && Number.isFinite(parseFloat(p.HashRate)))
    .map((p) => [Date.parse(p.time), parseFloat(p.HashRate) * asset.unit])
  return { source: 'Coin Metrics', points }
}

async function kaspa() {
  const data = JSON.parse(await getText('https://api.kaspa.org/info/hashrate/history?resolution=1d'))
  if (!Array.isArray(data)) throw new Error('respuesta vacía')
  const points = [...data]
    .sort((a, b) => a.timestamp - b.timestamp)
    // Un punto por día (UTC), con la tasa en hashes por segundo.
    .map((p) => [Math.floor(p.timestamp / DAY) * DAY, p.hashrate_kh * 1e3])
  return { source: 'api.kaspa.org', points }
}
