import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import GpuSearch from './GpuSearch.jsx'
import { useCoinData } from './useCoinData.js'
import './CryptoPrices.css'
import './MinerRanking.css'
import './CoinPage.css'
import './SectionPage.css'
import './Mining.css'

const REFRESH_MS = 15_000
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const clock = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

const keyOf = (miner) => `${miner.name}|${miner.coins.join('+')}`

/** Variación relativa. null significa que todavía no hay un valor de comparación. */
function change(value) {
  if (value == null) return { text: '—', className: '' }
  if (Math.abs(value) < 1e-9) return { text: '0.00 %', className: '' }
  const sign = value > 0 ? '+' : ''
  return { text: `${sign}${(value * 100).toFixed(2)} %`, className: value > 0 ? 'up' : 'down' }
}

/** Tabla que se actualiza sola. Compara los ingresos con la consulta anterior y con la primera de la sesión. */
function LiveTable({ id, title, url, cost }) {
  const { data, error } = useCoinData(url, REFRESH_MS)
  const [rows, setRows] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const previous = useRef(new Map())
  const opening = useRef(new Map())

  useEffect(() => {
    if (!data) return
    const current = new Map()
    const next = data.map((miner) => {
      const key = keyOf(miner)
      current.set(key, miner.revenue)
      if (!opening.current.has(key)) opening.current.set(key, miner.revenue)
      const last = previous.current.get(key)
      const first = opening.current.get(key)
      return {
        ...miner,
        key,
        sinceLast: last ? (miner.revenue - last) / last : null,
        sinceOpen: first ? (miner.revenue - first) / first : null,
      }
    })
    previous.current = current
    setRows(next)
    setUpdatedAt(new Date())
  }, [data])

  const ranked =
    rows &&
    rows
      .map((row) => ({ ...row, profit: row.revenue - (row.watts / 1000) * 24 * cost }))
      .sort((a, b) => b.profit - a.profit)

  return (
    <section id={id}>
      <h2>{title}</h2>
      {error && <p className="crypto__error">{error}</p>}
      {!rows && !error && <p>Cargando...</p>}
      {ranked && (
        <>
          <p className="miners__note">
            Actualizado a las {clock.format(updatedAt)} · consulta cada {REFRESH_MS / 1000} s
          </p>
          <table className="crypto__table miners__table">
            <thead>
              <tr>
                <th>#</th>
                <th>Equipo</th>
                <th className="num">Ingresos por día</th>
                <th className="num">Ganancia por día</th>
                <th className="num">Último cambio</th>
                <th className="num">Desde que abriste</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((row, index) => {
                const last = change(row.sinceLast)
                const open = change(row.sinceOpen)
                return (
                  <tr key={row.key}>
                    <td>{index + 1}</td>
                    <td>
                      {row.name}
                      <div className="crypto__symbol">
                        {row.coins.join(' + ')} · {row.algorithm}
                      </div>
                    </td>
                    <td className="num">{usd.format(row.revenue)}</td>
                    <td className={`num ${row.profit >= 0 ? 'up' : 'down'}`}>{usd.format(row.profit)}</td>
                    <td className={`num ${last.className}`}>{last.text}</td>
                    <td className={`num ${open.className}`}>{open.text}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

function MiningLivePage() {
  const [costText, setCostText] = useState('0.10')
  const cost = Math.max(0, Number(costText.replace(',', '.')) || 0)

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'Rentabilidad en vivo | info-chain'
    return () => {
      document.title = 'info-chain'
    }
  }, [])

  return (
    <article className="coin section">
      <Link className="coin__link coin__back" to="/mineria">
        ← Volver a minería
      </Link>
      <h1>Rentabilidad minera en vivo</h1>
      <p>
        Cada fila muestra cuánto cambió la rentabilidad desde la última consulta y desde que abriste la
        página. Los ASIC usan promedios diarios de Coin Metrics, así que cambian como mucho una vez por
        día. Las placas de video cambian con los precios y con la dificultad de la red, que el servidor
        actualiza cada pocos minutos.
      </p>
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
      <nav className="crypto__nav">
        <a href="#placas-de-video">Placas de video</a>
      </nav>
      <GpuSearch />
      <LiveTable title="ASIC" url="/api/coins/mining/asics" cost={cost} />
      <LiveTable id="placas-de-video" title="Placas de video" url="/api/coins/mining/gpus" cost={cost} />
    </article>
  )
}

export default MiningLivePage
