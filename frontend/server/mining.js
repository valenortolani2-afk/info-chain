// Rentabilidad de minería: ASIC (con datos de Coin Metrics) y placas de video
// (con el estado de las redes de WoolyPooly y los precios de CoinGecko).
import { cached } from './cache.js'
import { failureOf, getText } from './http.js'
import { prices } from './coins.js'

const MIN = 60_000
const HOUR = 60 * MIN
const RETRY_AFTER = 30_000

// ---------- ASIC ----------

const COIN_METRICS_ASICS_URL = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics'
  + '?assets=btc,ltc,doge,zec,xmr,dash&metrics=HashRate,IssTotNtv,FeeTotNtv,PriceUSD'
  + '&frequency=1d&limit_per_asset=7&page_size=100'

/**
 * unit convierte la tasa de hash de Coin Metrics a hashes por segundo. minerShare es
 * la parte de las monedas emitidas que cobran los mineros: en Zcash el resto va a
 * fondos de desarrollo, y en Dash a masternodes y a la tesorería.
 */
const ASSETS = {
  btc: { unit: 1e12, minerShare: 1 },
  ltc: { unit: 1e12, minerShare: 1 },
  doge: { unit: 1e12, minerShare: 1 },
  zec: { unit: 1e9, minerShare: 0.8 },
  xmr: { unit: 1, minerShare: 1 },
  dash: { unit: 1e9, minerShare: 0.25 },
}

/** Los equipos Scrypt minan Litecoin y Dogecoin a la vez, y cobran las dos. */
const ALGORITHMS = {
  SHA256: { label: 'SHA-256', unitName: 'TH/s', unit: 1e12, assets: ['btc'] },
  SCRYPT: { label: 'Scrypt', unitName: 'GH/s', unit: 1e9, assets: ['ltc', 'doge'] },
  EQUIHASH: { label: 'Equihash', unitName: 'kSol/s', unit: 1e3, assets: ['zec'] },
  RANDOMX: { label: 'RandomX', unitName: 'kH/s', unit: 1e3, assets: ['xmr'] },
  X11: { label: 'X11', unitName: 'GH/s', unit: 1e9, assets: ['dash'] },
}

/** Tasa de hash y consumo nominales. Para sumar un equipo al ranking, basta con agregarlo aquí. */
const MODELS = [
  model('Bitmain Antminer S23 XP Hyd', 'SHA256', 600, 5340),
  model('Bitmain Antminer S23 Hyd', 'SHA256', 580, 5510),
  model('Bitmain Antminer S23 Hyd 3U', 'SHA256', 1160, 11020),
  model('Bitmain Antminer S23e Hyd 2U', 'SHA256', 865, 8650),
  model('Bitmain Antminer S23', 'SHA256', 318, 3500),
  model('Bitmain Antminer S21 XP Hyd', 'SHA256', 473, 5676),
  model('Bitmain Antminer S21 XP', 'SHA256', 270, 3645),
  model('Bitmain Antminer S21 Pro', 'SHA256', 234, 3510),
  model('Bitdeer Sealminer A4 Ultra Hydro', 'SHA256', 886, 8373),
  model('Bitdeer Sealminer A4 Pro Air', 'SHA256', 336, 3662),
  model('MicroBT Whatsminer M70S+', 'SHA256', 244, 3140),
  model('Bitdeer Sealminer DL1 Hydro', 'SCRYPT', 52.5, 7850),
  model('Bitdeer Sealminer DL1 Air', 'SCRYPT', 25, 3725),
  model('Bitmain Antminer L11 Hyd 2U', 'SCRYPT', 35, 5775),
  model('Bitmain Antminer L11 Pro', 'SCRYPT', 21, 3610),
  model('Bitmain Antminer L9', 'SCRYPT', 17, 3570),
  model('ElphaPex DG2+', 'SCRYPT', 20.5, 3900),
  model('Bitmain Antminer Z15 Pro', 'EQUIHASH', 840, 2780),
  model('Bitmain Antminer Z15k', 'EQUIHASH', 565, 2672),
  model('Bitmain Antminer Z15', 'EQUIHASH', 420, 1510),
  model('Bitmain Antminer X9', 'RANDOMX', 1000, 2472),
  model('Bitmain Antminer X5', 'RANDOMX', 212, 1350),
  model('Bitmain Antminer D9', 'X11', 1770, 2839),
]

function model(name, algorithm, hashRate, watts) {
  return { name, algorithm, hashRate, watts }
}

/** Dólares por día por equipo, sin descontar la electricidad. */
export const asics = () => cached('asics', HOUR, () => failureOf(loadAsics()), RETRY_AFTER)

async function loadAsics() {
  const body = JSON.parse(await getText(COIN_METRICS_ASICS_URL))
  if (!Array.isArray(body?.data)) throw new Error('respuesta vacía')
  const points = body.data.map(toPoint)

  const revenue = {}
  for (const [code, asset] of Object.entries(ASSETS)) {
    const own = points.filter((p) => p.asset === code && complete(p))
    if (own.length) revenue[code] = revenuePerHash(asset, own)
  }

  const result = []
  for (const m of MODELS) {
    const algorithm = ALGORITHMS[m.algorithm]
    // Sin datos de una moneda no se puede calcular: mejor omitir el equipo que mostrarlo mal.
    if (algorithm.assets.every((code) => Object.hasOwn(revenue, code))) {
      const perHash = algorithm.assets.reduce((sum, code) => sum + revenue[code], 0)
      result.push({
        name: m.name,
        algorithm: algorithm.label,
        coins: algorithm.assets.map((code) => code.toUpperCase()),
        hashRate: m.hashRate,
        hashRateUnit: algorithm.unitName,
        watts: m.watts,
        revenue: m.hashRate * algorithm.unit * perHash,
      })
    }
  }
  if (!result.length) throw new Error('respuesta sin datos')
  return result
}

function toPoint(p) {
  return {
    asset: p.asset,
    hashRate: num(p.HashRate),
    issued: num(p.IssTotNtv),
    fees: num(p.FeeTotNtv),
    price: num(p.PriceUSD),
  }
}

function num(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function complete(p) {
  return p.hashRate != null && p.hashRate > 0 && p.issued != null && p.fees != null && p.price != null
}

/** Dólares por día por cada hash por segundo: media de la semana al último precio. */
function revenuePerHash(asset, points) {
  const coins = points.reduce(
    (sum, p) => sum + (p.issued * asset.minerShare + p.fees) / (p.hashRate * asset.unit),
    0,
  ) / points.length
  // Coin Metrics devuelve los días del más antiguo al más reciente.
  return coins * points[points.length - 1].price
}

// ---------- Placas de video ----------

const WOOLYPOOLY_URL = 'https://api.woolypooly.com/api/stats'
const SECONDS_PER_DAY = 86400

/**
 * blockSeconds es cada cuánto sale un bloque minado. No se usa el del pool porque en
 * Zano da 60 s contando los bloques de staking, que no cobran los mineros.
 */
const COINS = {
  PRL: { poolId: 'prl-1', priceId: 'pearl-2', algorithm: 'Pearl', unitName: 'TH/s', unit: 1e12, blockSeconds: 194 },
  ZANO: { poolId: 'zano-1', priceId: 'zano', algorithm: 'ProgPowZ', unitName: 'MH/s', unit: 1e6, blockSeconds: 120 },
  CFX: { poolId: 'cfx-1', priceId: 'conflux-token', algorithm: 'Octopus', unitName: 'MH/s', unit: 1e6, blockSeconds: 0.5 },
}

const prl = (hashRate, watts) => ({ coin: 'PRL', hashRate, watts })
const zano = (hashRate, watts) => ({ coin: 'ZANO', hashRate, watts })
const cfx = (hashRate, watts) => ({ coin: 'CFX', hashRate, watts })
const card = (name, ...rates) => ({ name, rates })

/** Valores habituales con la placa ajustada para minar. Para sumar una al ranking, basta con agregarla aquí. */
const CARDS = [
  card('NVIDIA RTX 5090', prl(415, 560), zano(100, 480), cfx(175, 400)),
  card('NVIDIA RTX 5080', prl(210, 200), zano(61, 280), cfx(122, 240)),
  card('NVIDIA RTX 5070 Ti', prl(175, 180), zano(46, 220), cfx(88, 180)),
  card('NVIDIA RTX 5070', prl(120, 130), zano(41, 180), cfx(85, 170)),
  card('NVIDIA RTX 5060 Ti', prl(90, 100), zano(32, 150), cfx(57, 110)),
  card('NVIDIA RTX 4090', prl(320, 340), zano(64, 330), cfx(120, 280)),
  card('NVIDIA RTX 4080 Super', prl(200, 210), zano(47, 260), cfx(95, 250)),
  card('NVIDIA RTX 4080', prl(190, 200), zano(45, 260), cfx(92, 260)),
  card('NVIDIA RTX 4070 Ti Super', prl(165, 190), zano(42, 250), cfx(83, 220)),
  card('NVIDIA RTX 4070 Ti', prl(150, 180), zano(32, 190), cfx(67, 190)),
  card('NVIDIA RTX 4070 Super', prl(140, 170), zano(32, 190), cfx(67, 180)),
  card('NVIDIA RTX 4070', prl(115, 120), zano(31, 190), cfx(62, 160)),
  card('NVIDIA RTX 3090 Ti', prl(130, 230), zano(49, 360), cfx(122, 380)),
  card('NVIDIA RTX 3090', prl(125, 200), zano(46, 330), cfx(100, 300)),
  card('NVIDIA RTX 3080 Ti', prl(120, 220), zano(40, 300), cfx(100, 310)),
  card('NVIDIA RTX 3080', prl(100, 170), zano(38.9, 250), cfx(93, 300)),
  card('NVIDIA RTX 3070', prl(69, 120), zano(27.4, 180)),
  card('NVIDIA RTX 3060 Ti', prl(59, 110), zano(26, 190)),
  card('AMD RX 9070 XT', prl(145, 320), cfx(79, 230)),
  card('AMD RX 9070', prl(105, 250), cfx(79, 230)),
  card('AMD RX 7900 XTX', prl(48, 240), zano(56, 320), cfx(111, 310)),
]

/** Una entrada por cada placa y moneda: cuál conviene depende del costo de la electricidad. */
export const gpus = () => cached('gpus', 5 * MIN, () => failureOf(loadGpus()), RETRY_AFTER)

async function loadGpus() {
  const network = await networkRates()
  const ids = Object.values(COINS).map((c) => c.priceId).join(',')
  const usd = JSON.parse(await prices(ids))

  const result = []
  for (const c of CARDS) {
    for (const rate of c.rates) {
      const coin = COINS[rate.coin]
      const price = Number(usd?.[coin.priceId]?.usd) || 0
      // Sin datos de una moneda no se puede calcular: mejor omitirla que mostrarla mal.
      if (price > 0 && network[rate.coin] !== undefined) {
        result.push({
          name: c.name,
          algorithm: coin.algorithm,
          coins: [rate.coin],
          hashRate: rate.hashRate,
          hashRateUnit: coin.unitName,
          watts: rate.watts,
          revenue: rate.hashRate * coin.unit * network[rate.coin] * price,
        })
      }
    }
  }
  if (!result.length) throw new Error('sin datos')
  return result
}

/** Monedas por día que cobra cada hash por segundo. */
const networkRates = () => cached('wooly', 10 * MIN, () => failureOf(loadNetwork()), RETRY_AFTER)

async function loadNetwork() {
  const pools = JSON.parse(await getText(WOOLYPOOLY_URL))
  const result = {}
  for (const [code, coin] of Object.entries(COINS)) {
    const pool = pools?.[coin.poolId] ?? {}
    const hashRate = Number(pool.netHashrate) || 0
    const reward = Number(pool.blockReward) || 0
    if (hashRate > 0 && reward > 0) {
      result[code] = (reward * SECONDS_PER_DAY) / coin.blockSeconds / hashRate
    }
  }
  if (!Object.keys(result).length) throw new Error('respuesta sin datos')
  return result
}
