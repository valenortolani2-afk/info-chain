import { useEffect, useRef, useState } from 'react'
import { HEIGHT } from './chartScale.js'
import './PriceChart.css'

const MARGIN = { top: 12, right: 12, bottom: 28, left: 12 }

/**
 * points: pares [tiempo, valor]. getYTicks(min, max) y getXTicks(start, end, maxCount)
 * devuelven las marcas de cada eje; marker es un punto opcional para destacar.
 */
function LineChart({ points, label, formatValue, formatTime, getYTicks, getXTicks, marker }) {
  const frameRef = useRef(null)
  const [width, setWidth] = useState(0)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(frameRef.current)
    return () => observer.disconnect()
  }, [])

  const values = points.map(([, value]) => value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = max > min ? 0 : Math.abs(max) * 0.01 || 1
  const yTicks = getYTicks(min - pad, max + pad)
  const yMin = yTicks[0].value
  const yMax = yTicks.at(-1).value
  const labelWidth = Math.max(...yTicks.map((tick) => tick.label.length)) * 8 + 10

  const start = points[0][0]
  const end = points.at(-1)[0]
  const left = MARGIN.left + labelWidth
  const right = Math.max(left + 1, width - MARGIN.right)
  const bottom = HEIGHT - MARGIN.bottom
  const x = (time) => left + ((time - start) / (end - start)) * (right - left)
  const y = (value) => bottom - ((value - yMin) / (yMax - yMin)) * (bottom - MARGIN.top)
  const xTicks = getXTicks(start, end, Math.max(2, Math.floor((right - left) / 80)))

  const line = points.map(([time, value]) => `${x(time).toFixed(1)},${y(value).toFixed(1)}`).join(' ')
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
      aria-label={`${label}. Usa las flechas para recorrerlo.`}
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={selected == null ? points.length - 1 : Math.min(selected, points.length - 1)}
      aria-valuetext={(([time, value]) => `${formatValue(value)}, ${formatTime(time)}`)(point ?? points.at(-1))}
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
          {marker && <circle className="chart__marker" cx={x(marker[0])} cy={y(marker[1])} r="5" />}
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
          <strong>{formatValue(point[1])}</strong>
          <span>{formatTime(point[0])}</span>
        </div>
      )}
    </div>
  )
}

export default LineChart
