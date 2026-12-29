import { useEffect, useState } from 'react'
import { getJson } from './api.js'
import { formatPrice } from './format.js'
import { HEIGHT, roundTicks } from './chartScale.js'
import LineChart from './LineChart.jsx'
import './PriceChart.css'

const RANGES = [
  { days: 1, label: '24 h' },
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 365, label: '1 año' },
]
const REFRESH_MS = 5 * 60000
const RETRY_MS = 15000

const hourLabel = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
const dayLabel = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })
const monthLabel = new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit' })
const dateTimeLabel = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const dateLabel = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })

const priceTicks = (min, max) => roundTicks(min, max, { style: 'currency', currency: 'USD' })

// Marcas del eje de tiempo en horas en punto, medianoches o primeros de mes.
function timeTicks(start, end, days, maxCount) {
  const date = new Date(start)
  if (days === 1) date.setMinutes(0, 0, 0)
  else date.setHours(0, 0, 0, 0)
  if (days === 365) date.setDate(1)

  const times = []
  while (date.getTime() <= end) {
    if (date.getTime() >= start) times.push(date.getTime())
    if (days === 1) date.setTime(date.getTime() + 3600000)
    else if (days === 365) date.setMonth(date.getMonth() + 1)
    else date.setDate(date.getDate() + 1)
  }
  const format = days === 1 ? hourLabel : days === 365 ? monthLabel : dayLabel
  const every = Math.max(1, Math.ceil(times.length / maxCount))
  return times
    .filter((_, i) => i % every === 0)
    .map((value) => ({ value, label: format.format(value) }))
}

function DataTable({ points, days }) {
  const [open, setOpen] = useState(false)
  const format = days === 365 ? dateLabel : dateTimeLabel

  return (
    <details className="chart__data" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Ver datos en tabla</summary>
      {open && (
        <div className="chart__scroll">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Precio</th>
              </tr>
            </thead>
            <tbody>
              {points.toReversed().map(([time, price]) => (
                <tr key={time}>
                  <td>{format.format(time)}</td>
                  <td>{formatPrice(price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

function PriceChart({ id, name }) {
  const [days, setDays] = useState(7)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const url = `/api/coins/${encodeURIComponent(id)}/chart?days=${days}`
        const { prices } = await getJson(url, REFRESH_MS - 1000)
        if (!active) return
        setData({ days, points: prices.filter(([, price]) => price != null) })
        setError(null)
        timer = setTimeout(load, REFRESH_MS)
      } catch (err) {
        if (!active) return
        const retryMs = err.retryMs ?? RETRY_MS
        setError(
          `No se pudo cargar el gráfico (${err.message}). Se reintenta solo en ${Math.round(retryMs / 1000)} segundos.`,
        )
        timer = setTimeout(load, retryMs)
      }
    }

    load()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id, days])

  function changeRange(next) {
    setError(null)
    setDays(next)
  }

  // Mientras llega otro periodo se mantiene el gráfico anterior, atenuado.
  const loading = data?.days !== days
  const points = data?.points ?? []
  const hasPlot = points.length > 1
  const change = hasPlot && !loading ? (points.at(-1)[1] / points[0][1] - 1) * 100 : null

  return (
    <section className="chart" aria-busy={loading}>
      <h2>Evolución del precio</h2>
      <div className="chart__controls">
        {RANGES.map((range) => (
          <button
            key={range.days}
            type="button"
            aria-pressed={range.days === days}
            onClick={() => changeRange(range.days)}
          >
            {range.label}
          </button>
        ))}
        {change != null && (
          <span className="chart__change">
            <span className={change >= 0 ? 'up' : 'down'}>{change.toFixed(2)}%</span> en el periodo
          </span>
        )}
      </div>

      {error && <p className="coin__error">{error}</p>}

      {hasPlot ? (
        <div className={loading ? 'chart__body chart__body--loading' : 'chart__body'}>
          <LineChart
            key={data.days}
            points={points}
            label={`Gráfico del precio de ${name}`}
            formatValue={formatPrice}
            formatTime={(data.days === 365 ? dateLabel : dateTimeLabel).format}
            getYTicks={priceTicks}
            getXTicks={(start, end, maxCount) => timeTicks(start, end, data.days, maxCount)}
          />
          <DataTable points={points} days={data.days} />
        </div>
      ) : (
        <div className="chart__empty" style={{ height: HEIGHT }}>
          {loading ? !error && 'Cargando gráfico...' : 'No hay datos de precio para este periodo.'}
        </div>
      )}
    </section>
  )
}

export default PriceChart
