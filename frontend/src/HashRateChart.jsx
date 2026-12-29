import { useEffect, useState } from 'react'
import { getJson } from './api.js'
import { roundTicks } from './chartScale.js'
import LineChart from './LineChart.jsx'
import './HashRateChart.css'

const DAY_MS = 86400000
const RANGES = [
  { days: 30, label: '30 días' },
  { days: 90, label: '90 días' },
  { days: 365, label: '1 año' },
  { days: 5 * 365, label: '5 años' },
  { days: Infinity, label: 'Todo' },
]
const CACHE_MS = 60 * 60000
const RETRY_MS = 30000

const UNITS = ['H/s', 'kH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s', 'ZH/s', 'YH/s']
const valueFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

// Cada dato corresponde a un día UTC: con la hora local se mostraría el día anterior.
const dateFormat = (options) => new Intl.DateTimeFormat('es-AR', { ...options, timeZone: 'UTC' })
const dateLabel = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' })
const dayLabel = dateFormat({ day: 'numeric', month: 'short' })
const monthLabel = dateFormat({ month: 'short', year: '2-digit' })
const yearLabel = dateFormat({ year: 'numeric' })

function unitIndex(value) {
  if (value < 1000) return 0
  return Math.min(UNITS.length - 1, Math.floor(Math.log10(value) / 3 + 1e-9))
}

function formatHashRate(value) {
  const index = unitIndex(value)
  return `${valueFormat.format(value / 1000 ** index)} ${UNITS[index]}`
}

// El eje empieza en cero y usa una sola unidad para todas las marcas.
function hashRateTicks(_, max) {
  const index = unitIndex(max)
  const scale = 1000 ** index
  return roundTicks(0, max / scale).map(({ value, label }) => ({
    value: value * scale,
    label: `${label} ${UNITS[index]}`,
  }))
}

// Marcas en días, primeros de mes o primeros de año, según el largo del periodo.
function dateTicks(start, end, maxCount) {
  const span = (end - start) / DAY_MS
  const unit = span <= 120 ? 'day' : span <= 1100 ? 'month' : 'year'
  const date = new Date(start)
  if (unit !== 'day') date.setUTCDate(1)
  if (unit === 'year') date.setUTCMonth(0)

  const times = []
  while (date.getTime() <= end) {
    if (date.getTime() >= start) times.push(date.getTime())
    if (unit === 'day') date.setUTCDate(date.getUTCDate() + 1)
    else if (unit === 'month') date.setUTCMonth(date.getUTCMonth() + 1)
    else date.setUTCFullYear(date.getUTCFullYear() + 1)
  }
  const format = { day: dayLabel, month: monthLabel, year: yearLabel }[unit]
  const every = Math.max(1, Math.ceil(times.length / maxCount))
  return times
    .filter((_, i) => i % every === 0)
    .map((value) => ({ value, label: format.format(value) }))
}

function highest(points) {
  return points.reduce((best, point) => (point[1] > best[1] ? point : best))
}

/** El día de mayor tasa de hash de cada año, del más reciente al más antiguo. */
function yearlyPeaks(points) {
  const years = new Map()
  for (const point of points) {
    const year = new Date(point[0]).getUTCFullYear()
    const best = years.get(year)
    if (!best || point[1] > best[1]) years.set(year, point)
  }
  return [...years].reverse()
}

function Stat({ label, value, detail }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        <small>{detail}</small>
      </dd>
    </div>
  )
}

function History({ source, points: all, name }) {
  const [days, setDays] = useState(365)

  const current = all.at(-1)
  const points = all.filter(([time]) => time >= current[0] - days * DAY_MS)
  const record = highest(all)
  const peak = highest(points)
  const change = points[0][1] > 0 ? (current[1] / points[0][1] - 1) * 100 : null
  const fromRecord = (1 - current[1] / record[1]) * 100

  return (
    <>
      <dl className="hashrate__stats">
        <Stat label="Actual" value={formatHashRate(current[1])} detail={dateLabel.format(current[0])} />
        <Stat label="Pico del periodo" value={formatHashRate(peak[1])} detail={dateLabel.format(peak[0])} />
        <Stat
          label="Pico histórico"
          value={formatHashRate(record[1])}
          detail={`${dateLabel.format(record[0])}${fromRecord > 0 ? ` · hoy ${fromRecord.toFixed(1)}% por debajo` : ''}`}
        />
      </dl>

      <div className="chart__controls">
        {RANGES.map((range) => (
          <button
            key={range.label}
            type="button"
            aria-pressed={range.days === days}
            onClick={() => setDays(range.days)}
          >
            {range.label}
          </button>
        ))}
        {/* Desde el origen de la red el porcentaje es enorme y no dice nada. */}
        {change != null && days !== Infinity && (
          <span className="chart__change">
            <span className={change >= 0 ? 'up' : 'down'}>{change.toFixed(2)}%</span> en el periodo
          </span>
        )}
      </div>

      <LineChart
        key={days}
        points={points}
        label={`Gráfico de la tasa de hash de ${name}`}
        formatValue={formatHashRate}
        formatTime={dateLabel.format}
        getYTicks={hashRateTicks}
        getXTicks={dateTicks}
        marker={peak}
      />
      <p className="hashrate__note">
        El círculo marca el pico del periodo. Un dato por día, según {source}; es una estimación y
        puede variar bastante de un día a otro.
      </p>

      <h3>Picos anteriores por año</h3>
      <div className="chart__scroll">
        <table>
          <thead>
            <tr>
              <th>Año</th>
              <th>Fecha del pico</th>
              <th>Tasa de hash</th>
            </tr>
          </thead>
          <tbody>
            {yearlyPeaks(all).map(([year, [time, value]]) => (
              <tr key={year}>
                <td>{year}</td>
                <td>{dayLabel.format(time)}</td>
                <td>{formatHashRate(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function HashRateChart({ id, name }) {
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('Cargando tasa de hash...')

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const result = await getJson(`/api/coins/${encodeURIComponent(id)}/hashrate`, CACHE_MS)
        if (active) setData(result)
      } catch (err) {
        if (!active) return
        if (err.status === 404) {
          setStatus('Todavía no tenemos el historial de tasa de hash de esta moneda.')
          return
        }
        setStatus('No se pudo cargar la tasa de hash. Se reintenta solo en unos segundos.')
        timer = setTimeout(load, err.retryMs ?? RETRY_MS)
      }
    }

    load()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id])

  return (
    <section className="chart hashrate">
      <h2>Tasa de hash</h2>
      {data?.points.length > 1 ? (
        <History source={data.source} points={data.points} name={name} />
      ) : (
        <p role="status">{data ? 'No hay datos de tasa de hash.' : status}</p>
      )}
    </section>
  )
}

export default HashRateChart
