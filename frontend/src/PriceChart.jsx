import { useEffect, useRef, useState } from 'react'
import { getJson } from './api.js'
import { formatPrice } from './format.js'
import './PriceChart.css'

const RANGES = [
  { days: 1, label: '24 h' },
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 365, label: '1 año' },
]
const REFRESH_MS = 5 * 60000
const RETRY_MS = 15000

const HEIGHT = 300
const MARGIN = { top: 12, right: 12, bottom: 28, left: 12 }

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

// Marcas del eje de precios en números redondos (1, 2 o 5 por potencia de 10).
function priceTicks(min, max) {
  const rough = (max - min) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)
  const decimals = Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const first = Math.floor(min / step)
  const last = Math.ceil(max / step)
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const value = (first + i) * step
    return { value, label: format.format(value) }
  })
}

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

function Plot({ points, days, name }) {
  const frameRef = useRef(null)
  const [width, setWidth] = useState(0)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(frameRef.current)
    return () => observer.disconnect()
  }, [])

  const prices = points.map(([, price]) => price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const pad = max > min ? 0 : Math.abs(max) * 0.01 || 1
  const yTicks = priceTicks(min - pad, max + pad)
  const yMin = yTicks[0].value
  const yMax = yTicks.at(-1).value
  const labelWidth = Math.max(...yTicks.map((tick) => tick.label.length)) * 8 + 10

  const start = points[0][0]
  const end = points.at(-1)[0]
  const left = MARGIN.left + labelWidth
  const right = Math.max(left + 1, width - MARGIN.right)
  const bottom = HEIGHT - MARGIN.bottom
  const x = (time) => left + ((time - start) / (end - start)) * (right - left)
  const y = (price) => bottom - ((price - yMin) / (yMax - yMin)) * (bottom - MARGIN.top)
  const xTicks = timeTicks(start, end, days, Math.max(2, Math.floor((right - left) / 80)))

  const line = points.map(([time, price]) => `${x(time).toFixed(1)},${y(price).toFixed(1)}`).join(' ')
  const formatTime = (days === 365 ? dateLabel : dateTimeLabel).format
  const point = selected == null ? null : points[Math.min(selected, points.length - 1)]

  function selectNearest(event) {
    const offset = event.clientX - frameRef.current.getBoundingClientRect().left
    let nearest = 0
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(points[i][0]) - offset) < Math.abs(x(points[nearest][0]) - offset)) nearest = i
    }
    setSelected(nearest)
  }

  function onKeyDown(event) {
    const last = points.length - 1
    const current = Math.min(selected ?? last, last)
    const jump = Math.max(1, Math.round(points.length / 50))
    const next = {
      ArrowLeft: Math.max(0, current - jump),
      ArrowRight: Math.min(last, current + jump),
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSelected(next)
  }

  return (
    <div
      ref={frameRef}
      className="chart__frame"
      style={{ height: HEIGHT }}
      role="slider"
      tabIndex={0}
      aria-label={`Gráfico del precio de ${name}. Usa las flechas para recorrerlo.`}
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={selected == null ? points.length - 1 : Math.min(selected, points.length - 1)}
      aria-valuetext={(([time, price]) => `${formatPrice(price)}, ${formatTime(time)}`)(point ?? points.at(-1))}
      onPointerMove={selectNearest}
      onPointerDown={selectNearest}
      onPointerLeave={() => setSelected(null)}
      onFocus={() => setSelected((current) => current ?? points.length - 1)}
      onBlur={() => setSelected(null)}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {yTicks.map((tick) => (
            <g key={tick.value}>
              <line className="chart__grid" x1={left} x2={right} y1={y(tick.value)} y2={y(tick.value)} />
              <text x={left - 10} y={y(tick.value)} dy="0.32em" textAnchor="end">
                {tick.label}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text
              key={tick.value}
              x={Math.min(Math.max(x(tick.value), left + 20), right - 20)}
              y={HEIGHT - 6}
              textAnchor="middle"
            >
              {tick.label}
            </text>
          ))}
          <polyline className="chart__line" points={line} />
          {point && (
            <>
              <line
                className="chart__crosshair"
                x1={x(point[0])}
                x2={x(point[0])}
                y1={MARGIN.top}
                y2={bottom}
              />
              <circle className="chart__dot" cx={x(point[0])} cy={y(point[1])} r="5" />
            </>
          )}
        </svg>
      )}
      {point && (
        <div
          className="chart__tooltip"
          style={
            x(point[0]) > (left + right) / 2
              ? { right: width - x(point[0]) + 12 }
              : { left: x(point[0]) + 12 }
          }
        >
          <strong>{formatPrice(point[1])}</strong>
          <span>{formatTime(point[0])}</span>
        </div>
      )}
    </div>
  )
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
          <Plot key={data.days} points={points} days={data.days} name={name} />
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
