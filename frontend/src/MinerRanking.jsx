import { useState } from 'react'
import { numberFormat } from './format.js'
import { useCoinData } from './useCoinData.js'
import './CryptoPrices.css'
import './MinerRanking.css'

const TOP = 10

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Para poder buscar por el nombre de la moneda además de su símbolo. */
const COIN_NAMES = {
  BTC: 'Bitcoin',
  LTC: 'Litecoin',
  DOGE: 'Dogecoin',
  ZEC: 'Zcash',
  XMR: 'Monero',
  ETC: 'Ethereum Classic',
  KAS: 'Kaspa',
  PRL: 'Pearl',
  CFX: 'Conflux',
}

/** Sin espacios ni signos, para que "rtx4070ti" encuentre "RTX 4070 Ti". */
function normalize(text) {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** El equipo coincide si contiene todas las palabras buscadas, en cualquier orden. */
function matches({ name, algorithm, coins }, words) {
  const text = [name, algorithm, ...coins, ...coins.map((coin) => COIN_NAMES[coin] ?? '')]
    .map(normalize)
    .join('|')
  return words.every((word) => text.includes(word))
}

/** Deja una fila por equipo: la moneda con la que más gana. miners viene ordenado por ganancia. */
function bestPerMiner(miners) {
  const seen = new Set()
  return miners.filter(({ name }) => !seen.has(name) && seen.add(name))
}

/** Los equipos que más ganan por día, ya descontada la electricidad. */
function MinerRanking({ title, url, refreshMs, searchPlaceholder, note }) {
  const { data, error } = useCoinData(url, refreshMs)
  const [costText, setCostText] = useState('0.10')
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean)
  const searching = query.trim() !== ''
  const cost = Math.max(0, Number(costText.replace(',', '.')) || 0)

  const miners = data
    ?.map((miner) => ({ ...miner, profit: miner.revenue - (miner.watts / 1000) * 24 * cost }))
    .sort((a, b) => b.profit - a.profit)
  const ranking = miners && bestPerMiner(miners)
  // Se busca entre todos los equipos y monedas, no solo en los que se ven sin buscar.
  let shown = showAll ? ranking : ranking?.slice(0, TOP)
  if (miners && searching) {
    shown = words.length ? bestPerMiner(miners.filter((miner) => matches(miner, words))) : []
  }

  return (
    <section>
      <h2>{title}</h2>
      <input
        className="miners__search"
        type="search"
        aria-label={searchPlaceholder}
        placeholder={searchPlaceholder}
        maxLength={50}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <label className="miners__cost">
        Costo de la electricidad (USD por kWh)
        <input
          type="text"
          inputMode="decimal"
          maxLength={6}
          value={costText}
          onChange={(event) => setCostText(event.target.value)}
        />
      </label>
      {error && <p className="crypto__error">No se pudo cargar el ranking. Reintentando...</p>}
      {!data && !error && <p>Cargando...</p>}
      {shown?.length === 0 && <p role="status">No hay equipos que coincidan con «{query.trim()}».</p>}
      {shown?.length > 0 && (
        <table className="crypto__table miners__table">
          <thead>
            <tr>
              <th>#</th>
              <th>Equipo</th>
              <th className="num miners__spec">Tasa de hash</th>
              <th className="num miners__spec">Consumo</th>
              <th className="num">Ingresos por día</th>
              <th className="num">Ganancia por día</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((miner) => (
              <tr key={miner.name}>
                {/* Con otra moneda que no es la mejor del equipo, la fila no tiene puesto en el ranking. */}
                <td>{ranking.includes(miner) ? ranking.indexOf(miner) + 1 : '—'}</td>
                <td>
                  {miner.name}
                  <div className="crypto__symbol">
                    {miner.coins.join(' + ')} · {miner.algorithm}
                  </div>
                </td>
                <td className="num miners__spec">
                  {miner.hashRate} {miner.hashRateUnit}
                </td>
                <td className="num miners__spec">{numberFormat.format(miner.watts)} W</td>
                <td className="num">{usd.format(miner.revenue)}</td>
                <td className={`num ${miner.profit >= 0 ? 'up' : 'down'}`}>{usd.format(miner.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!searching && ranking?.length > TOP && (
        <button type="button" className="miners__all" onClick={() => setShowAll(!showAll)}>
          {showAll ? `Ver solo los ${TOP} primeros` : `Ver todos (${ranking.length})`}
        </button>
      )}
      <p className="miners__note">{note}</p>
    </section>
  )
}

export default MinerRanking
