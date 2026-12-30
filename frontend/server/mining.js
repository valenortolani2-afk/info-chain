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
  + '?assets=btc,ltc,doge,zec,xmr,dash,etc,kas&metrics=HashRate,IssTotNtv,FeeTotNtv,PriceUSD'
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
  etc: { unit: 1e12, minerShare: 1 },
}

/** Coin Metrics solo tiene el precio de Kaspa: la recompensa y la tasa de hash las da su propia red. */
const KASPA_URL = 'https://api.kaspa.org/info/'
const KASPA_BLOCKS_PER_SECOND = 10

/** Los equipos Scrypt minan Litecoin y Dogecoin a la vez, y cobran las dos. */
const ALGORITHMS = {
  SHA256: { label: 'SHA-256', unitName: 'TH/s', unit: 1e12, assets: ['btc'] },
  SCRYPT: { label: 'Scrypt', unitName: 'GH/s', unit: 1e9, assets: ['ltc', 'doge'] },
  EQUIHASH: { label: 'Equihash', unitName: 'kSol/s', unit: 1e3, assets: ['zec'] },
  RANDOMX: { label: 'RandomX', unitName: 'kH/s', unit: 1e3, assets: ['xmr'] },
  X11: { label: 'X11', unitName: 'GH/s', unit: 1e9, assets: ['dash'] },
  KHEAVYHASH: { label: 'kHeavyHash', unitName: 'TH/s', unit: 1e12, assets: ['kas'] },
  ETCHASH: { label: 'Etchash', unitName: 'GH/s', unit: 1e9, assets: ['etc'] },
}

/** Tasa de hash y consumo nominales. Para sumar un equipo al ranking, basta con agregarlo aquí. */
const MODELS = [
  model('Bitmain Antminer S23 XP Hyd', 'SHA256', 600, 5340),
  model('Bitmain Antminer S23 Hyd', 'SHA256', 580, 5510),
  model('Bitmain Antminer S23 Hyd 3U', 'SHA256', 1160, 11020),
  model('Bitmain Antminer S23e Hyd 2U', 'SHA256', 865, 8650),
  model('Bitmain Antminer S23 Immersion', 'SHA256', 442, 5300),
  model('Bitmain Antminer S23', 'SHA256', 318, 3500),
  model('Bitmain Antminer S21 XP+ Hyd', 'SHA256', 500, 5500),
  model('Bitmain Antminer S21 XP Hyd', 'SHA256', 473, 5676),
  model('Bitmain Antminer S21 XP Immersion', 'SHA256', 300, 4050),
  model('Bitmain Antminer S21 XP', 'SHA256', 270, 3645),
  model('Bitmain Antminer S21 Pro', 'SHA256', 234, 3510),
  model('Bitmain Antminer S21+ Hyd', 'SHA256', 319, 4785),
  model('Bitmain Antminer S21+', 'SHA256', 216, 3564),
  model('Bitmain Antminer S21 Hyd', 'SHA256', 335, 5360),
  model('Bitmain Antminer S21', 'SHA256', 200, 3500),
  model('Bitmain Antminer T21', 'SHA256', 190, 3610),
  model('Bitmain Antminer S19 XP Hyd', 'SHA256', 257, 5350),
  model('Bitmain Antminer S19 XP', 'SHA256', 140, 3010),
  model('Bitmain Antminer S19k Pro', 'SHA256', 120, 2760),
  model('Bitmain Antminer S19j Pro+', 'SHA256', 122, 3355),
  model('Bitmain Antminer S19j Pro', 'SHA256', 104, 3068),
  model('Bitmain Antminer S19 Pro', 'SHA256', 110, 3250),
  model('Bitmain Antminer S19', 'SHA256', 95, 3250),
  model('Bitmain Antminer T19', 'SHA256', 84, 3150),
  model('Bitdeer Sealminer A4 Ultra Hydro', 'SHA256', 886, 8373),
  model('Bitdeer Sealminer A4 Pro Hydro', 'SHA256', 680, 7412),
  model('Bitdeer Sealminer A4 Pro Air', 'SHA256', 336, 3662),
  model('Bitdeer Sealminer A3 Pro Hydro', 'SHA256', 660, 8250),
  model('Bitdeer Sealminer A3 Pro Air', 'SHA256', 290, 3625),
  model('Bitdeer Sealminer A2 Pro Air', 'SHA256', 255, 3790),
  model('MicroBT Whatsminer M79S', 'SHA256', 1350, 20000),
  model('MicroBT Whatsminer M76S+', 'SHA256', 390, 5200),
  model('MicroBT Whatsminer M73S+', 'SHA256', 540, 7200),
  model('MicroBT Whatsminer M70S+', 'SHA256', 244, 3140),
  model('MicroBT Whatsminer M70S', 'SHA256', 250, 3375),
  model('MicroBT Whatsminer M66S++', 'SHA256', 356, 5518),
  model('MicroBT Whatsminer M66S', 'SHA256', 298, 5513),
  model('MicroBT Whatsminer M63S++', 'SHA256', 464, 7200),
  model('MicroBT Whatsminer M63S', 'SHA256', 390, 7250),
  model('MicroBT Whatsminer M60S++', 'SHA256', 226, 3600),
  model('MicroBT Whatsminer M60S+', 'SHA256', 200, 3600),
  model('MicroBT Whatsminer M60S', 'SHA256', 170, 3150),
  model('MicroBT Whatsminer M50S', 'SHA256', 126, 3276),
  model('MicroBT Whatsminer M30S++', 'SHA256', 110, 3410),
  model('MicroBT Whatsminer M30S', 'SHA256', 88, 3344),
  model('Canaan Avalon A16XP', 'SHA256', 300, 3850),
  model('Canaan Avalon A16', 'SHA256', 282, 3900),
  model('Canaan Avalon A15 Pro', 'SHA256', 218, 3662),
  model('Canaan Avalon A1466', 'SHA256', 150, 3230),
  model('Canaan Avalon A1366', 'SHA256', 130, 3250),
  model('Canaan Avalon A1246', 'SHA256', 90, 3420),
  model('Canaan Avalon Q', 'SHA256', 90, 1675),
  model('Canaan Avalon Mini 3', 'SHA256', 37.5, 800),
  model('Canaan Avalon Nano 3S', 'SHA256', 6, 140),
  model('NerdQaxe++', 'SHA256', 4.8, 76),
  model('Bitaxe Gamma', 'SHA256', 1.2, 17),
  model('Bitdeer Sealminer DL1 Hydro', 'SCRYPT', 52.5, 7850),
  model('Bitdeer Sealminer DL1 Air', 'SCRYPT', 25, 3725),
  model('Bitmain Antminer L11 Hyd 2U', 'SCRYPT', 35, 5775),
  model('Bitmain Antminer L11 Pro', 'SCRYPT', 21, 3610),
  model('Bitmain Antminer L11', 'SCRYPT', 20, 3680),
  model('Bitmain Antminer L9', 'SCRYPT', 17, 3570),
  model('Bitmain Antminer L7', 'SCRYPT', 9.5, 3425),
  model('ElphaPex DG2+', 'SCRYPT', 20.5, 3900),
  model('ElphaPex DG2', 'SCRYPT', 18, 3960),
  model('ElphaPex DG1+', 'SCRYPT', 14.4, 3950),
  model('ElphaPex DG1', 'SCRYPT', 11, 3420),
  model('VolcMiner D1 Pro', 'SCRYPT', 20, 3700),
  model('VolcMiner D1', 'SCRYPT', 18.5, 3900),
  model('Fluminer L3', 'SCRYPT', 9.5, 1700),
  model('Goldshell Mini-DOGE III Plus', 'SCRYPT', 0.81, 500),
  model('Bitmain Antminer Z15 Pro', 'EQUIHASH', 840, 2780),
  model('Bitmain Antminer Z15k', 'EQUIHASH', 565, 2672),
  model('Bitmain Antminer Z15', 'EQUIHASH', 420, 1510),
  model('Bitmain Antminer Z11', 'EQUIHASH', 135, 1418),
  model('Bitmain Antminer X9', 'RANDOMX', 1000, 2472),
  model('Bitmain Antminer X5', 'RANDOMX', 212, 1350),
  model('Bitmain Antminer D9', 'X11', 1770, 2839),
  model('Bitmain Antminer D7', 'X11', 1286, 3148),
  model('Bitmain Antminer KS7', 'KHEAVYHASH', 40, 3080),
  model('Bitmain Antminer KS5 Pro', 'KHEAVYHASH', 21, 3150),
  model('Bitmain Antminer KS5', 'KHEAVYHASH', 20, 3000),
  model('Bitmain Antminer KS3', 'KHEAVYHASH', 8.3, 3200),
  model('IceRiver KS7', 'KHEAVYHASH', 30, 3500),
  model('IceRiver KS7 Lite', 'KHEAVYHASH', 4.2, 500),
  model('IceRiver KS5M', 'KHEAVYHASH', 15, 3400),
  model('IceRiver KS5L', 'KHEAVYHASH', 12, 3400),
  model('IceRiver KS3', 'KHEAVYHASH', 8, 3200),
  model('IceRiver KS2', 'KHEAVYHASH', 2, 1200),
  model('IceRiver KS0 Ultra', 'KHEAVYHASH', 0.4, 100),
  model('Goldshell E-KA1M', 'KHEAVYHASH', 5.5, 1800),
  model('Bitmain Antminer E11', 'ETCHASH', 9, 2340),
  model('Bitmain Antminer E9 Pro', 'ETCHASH', 3.68, 2200),
  model('Bitmain Antminer E9', 'ETCHASH', 2.4, 1920),
  model('Jasminer X44-P', 'ETCHASH', 23.4, 2550),
  model('Jasminer X16-P', 'ETCHASH', 5.8, 1900),
  model('Jasminer X16-Q Pro', 'ETCHASH', 2.05, 520),
  model('Jasminer X16-Q', 'ETCHASH', 1.95, 620),
  model('Jasminer X4-Q', 'ETCHASH', 1.04, 480),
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

  const kaspaPrice = points.findLast((p) => p.asset === 'kas' && p.price != null)?.price
  const kaspa = kaspaPrice ? await kaspaRevenuePerHash(kaspaPrice) : null
  if (kaspa) revenue.kas = kaspa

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

/** Si la API de Kaspa falla devuelve null: solo faltan sus equipos. */
async function kaspaRevenuePerHash(price) {
  try {
    const [reward, network] = await Promise.all(
      ['blockreward', 'hashrate'].map(async (path) => JSON.parse(await getText(KASPA_URL + path))),
    )
    // La tasa de hash viene en terahashes por segundo.
    if (!(reward.blockreward > 0 && network.hashrate > 0)) return null
    const coinsPerDay = reward.blockreward * KASPA_BLOCKS_PER_SECOND * SECONDS_PER_DAY
    return (coinsPerDay / (network.hashrate * 1e12)) * price
  } catch (err) {
    console.warn(`Falló la consulta de Kaspa: ${err.message}`)
    return null
  }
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
  card('NVIDIA RTX 5060', prl(65.1, 80), zano(22, 120)),
  card('NVIDIA RTX 4090', prl(320, 340), zano(64, 330), cfx(120, 280)),
  card('NVIDIA RTX 4080 Super', prl(200, 210), zano(47, 260), cfx(95, 250)),
  card('NVIDIA RTX 4080', prl(190, 200), zano(45, 260), cfx(92, 260)),
  card('NVIDIA RTX 4070 Ti Super', prl(165, 190), zano(42, 250), cfx(83, 220)),
  card('NVIDIA RTX 4070 Ti', prl(150, 180), zano(32, 190), cfx(67, 190)),
  card('NVIDIA RTX 4070 Super', prl(140, 170), zano(32, 190), cfx(67, 180)),
  card('NVIDIA RTX 4070', prl(115, 120), zano(31, 190), cfx(62, 160)),
  card('NVIDIA RTX 4060 Ti', prl(85, 90), zano(18, 110), cfx(38, 110)),
  card('NVIDIA RTX 4060', prl(60, 80), zano(16, 100)),
  card('NVIDIA RTX 3090 Ti', prl(130, 230), zano(49, 360), cfx(122, 380)),
  card('NVIDIA RTX 3090', prl(125, 200), zano(46, 330), cfx(100, 300)),
  card('NVIDIA RTX 3080 Ti', prl(120, 220), zano(40, 300), cfx(100, 310)),
  card('NVIDIA RTX 3080 12GB', prl(100, 170), zano(38, 250), cfx(95, 320)),
  card('NVIDIA RTX 3080', prl(100, 170), zano(38.9, 250), cfx(93, 300)),
  card('NVIDIA RTX 3070 Ti', prl(76, 140), zano(34.5, 210)),
  card('NVIDIA RTX 3070', prl(69, 120), zano(27.4, 180)),
  card('NVIDIA RTX 3060 Ti', prl(59, 110), zano(26, 190)),
  card('NVIDIA RTX 3060', prl(41, 70), zano(21.5, 140), cfx(42, 140)),
  card('NVIDIA RTX 3050', prl(22, 60)),
  card('NVIDIA RTX 2080 Ti', prl(90, 220), zano(31.5, 220), cfx(79, 220)),
  card('NVIDIA RTX 2080 Super', prl(70, 190), zano(23, 148)),
  card('NVIDIA RTX 2080', prl(65, 170), zano(26.5, 190)),
  card('NVIDIA RTX 2070 Super', prl(60, 150), zano(19.3, 139)),
  card('NVIDIA RTX 2070', prl(51, 140), zano(21, 150)),
  card('NVIDIA RTX 2060 Super', prl(38, 90), zano(15.9, 124)),
  card('NVIDIA RTX 2060', prl(37, 90), zano(18, 130)),
  card('NVIDIA GTX 1660 Ti', zano(13.3, 90)),
  card('NVIDIA GTX 1660 Super', zano(11.3, 100)),
  card('NVIDIA GTX 1660', zano(10.7, 90)),
  card('NVIDIA GTX 1080 Ti', zano(21.5, 200)),
  card('NVIDIA GTX 1080', zano(16.9, 160)),
  card('NVIDIA GTX 1070 Ti', zano(15, 130)),
  card('NVIDIA GTX 1070', zano(14.5, 130)),
  card('NVIDIA GTX 1060 6GB', zano(9, 90)),
  card('AMD RX 9070 XT', prl(145, 320), cfx(79, 230)),
  card('AMD RX 9070', prl(105, 250), cfx(79, 230)),
  card('AMD RX 9060 XT', prl(61, 169)),
  card('AMD RX 7900 XTX', prl(48, 240), zano(56, 320), cfx(111, 310)),
  card('AMD RX 7900 XT', prl(41, 240), zano(46, 290), cfx(81, 250)),
  card('AMD RX 7800 XT', prl(30, 220), zano(35, 240), cfx(67, 220)),
  card('AMD RX 7700 XT', prl(26.9, 143), zano(26.6, 172), cfx(51.1, 152)),
  card('AMD RX 7600', prl(15.9, 84), zano(12.1, 83)),
  card('AMD RX 6950 XT', prl(26, 240), zano(35, 220), cfx(66, 200)),
  card('AMD RX 6900 XT', prl(25, 240), zano(33, 220), cfx(65, 200)),
  card('AMD RX 6800 XT', prl(24, 220), zano(32, 220), cfx(66, 180)),
  card('AMD RX 6800', prl(21, 210), zano(26, 180), cfx(65, 190)),
  card('AMD RX 6750 XT', prl(17, 160), zano(22, 180), cfx(46, 150)),
  card('AMD RX 6700 XT', prl(16, 150), zano(19, 140), cfx(45, 150)),
  card('AMD RX 6650 XT', prl(12, 140), zano(16, 130)),
  card('AMD RX 6600 XT', prl(11, 130), zano(16, 130)),
  card('AMD RX 6600', prl(8, 110), zano(14, 110)),
  card('AMD RX 5700 XT', zano(12.5, 150)),
  card('AMD RX 5700', zano(12, 150)),
  card('AMD RX 5600 XT', zano(11, 130)),
  card('AMD Radeon VII', zano(27, 250)),
  card('AMD RX Vega 64', zano(17.5, 270)),
  card('AMD RX Vega 56', zano(15.5, 250)),
  card('AMD RX 580 8GB', zano(9.4, 140)),
  card('AMD RX 570 8GB', zano(7.8, 130)),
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
