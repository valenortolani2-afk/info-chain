import { cached } from './cache.js'
import { BadRequest, NotFound, getText } from './http.js'

const MIN = 60_000
const HOUR = 60 * MIN

const BASE_URL = 'https://api.coingecko.com/api/v3'
const LIST_PATH = '/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1&sparkline=false'
const MINING_PATH = LIST_PATH + '&category=proof-of-work-pow'
const TRENDING_PATH = '/search/trending'

/** Periodos del gráfico, en días, y cuánto se guarda cada uno. */
const CHART_TTL = { 1: 5 * MIN, 7: 15 * MIN, 30: 30 * MIN, 365: 6 * HOUR }

/** Formato de los id de CoinGecko. "markets" y "list" son otras rutas de su API. */
const COIN_ID = /^(?!(?:markets|list)$)[a-z0-9_-][a-z0-9._-]{0,99}$/

function coingecko(path) {
  const headers = { accept: 'application/json' }
  // Clave opcional: se configura en Vercel como variable de entorno COINGECKO_API_KEY.
  if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY
  return getText(BASE_URL + path, headers)
}

export function checkId(id) {
  if (!COIN_ID.test(id ?? '')) throw new NotFound('moneda')
}

export const topCoins = () => cached('list', MIN, () => coingecko(LIST_PATH))

/** Las monedas de prueba de trabajo (minables) con mayor capitalización. */
export const miningCoins = () => cached('mining', 5 * MIN, () => coingecko(MINING_PATH))

/** Las monedas más buscadas en CoinGecko en las últimas 24 horas. */
export const trending = () => cached('trending', 10 * MIN, () => coingecko(TRENDING_PATH))

export const coin = (id) =>
  cached(`coin:${id}`, 2 * MIN, () =>
    coingecko(`/coins/${id}?tickers=false&community_data=false&developer_data=false`))

/** Solo el precio en dólares de varias monedas. ids: separados por comas. */
export const prices = (ids) =>
  cached(`prices:${ids}`, 5 * MIN, () =>
    coingecko(`/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`))

export const search = (query) =>
  cached(`search:${query}`, HOUR, () => coingecko(`/search?query=${encodeURIComponent(query)}`))

export function chart(id, days) {
  if (CHART_TTL[days] === undefined) throw new BadRequest('Periodo no admitido')
  return cached(`chart:${days}:${id}`, CHART_TTL[days], () =>
    coingecko(`/coins/${id}/market_chart?vs_currency=usd&days=${days}`))
}
