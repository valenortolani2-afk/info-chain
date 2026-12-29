export const HEIGHT = 300

/** Marcas en números redondos (1, 2 o 5 por potencia de 10). */
export function roundTicks(min, max, formatOptions) {
  const rough = (max - min) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)
  const decimals = Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
  const format = new Intl.NumberFormat('en-US', {
    ...formatOptions,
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
