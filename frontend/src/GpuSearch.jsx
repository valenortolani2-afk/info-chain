import { useEffect, useState } from 'react'
import './CryptoPrices.css'
import './MinerRanking.css'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Buscador de todas las placas del catálogo. Sin texto muestra la lista completa. */
function GpuSearch() {
  const [text, setText] = useState('')
  const [state, setState] = useState({ loading: true, error: null, total: 0, resultados: [] })

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/coins/mining/gpu-catalog?q=${encodeURIComponent(text)}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body = await res.json()
        setState({ loading: false, error: null, ...body })
      } catch (err) {
        if (err.name === 'AbortError') return
        setState((prev) => ({ ...prev, loading: false, error: 'No se pudo buscar. Probá de nuevo.' }))
      }
    }, 200)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text])

  return (
    <section>
      <h2>Buscar placa de video</h2>
      <label className="miners__cost">
        Modelo (por ejemplo: 3060 ti, rx 7900, gtx 1660)
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Escribí el modelo"
        />
      </label>
      {state.error && <p className="crypto__error">{state.error}</p>}
      {!state.error && (
        <p className="miners__note">
          {state.resultados.length} de {state.total} placas
        </p>
      )}
      {state.resultados.length > 0 && (
        <table className="crypto__table miners__table">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Fabricante</th>
              <th className="num miners__spec">PRL: tasa de hash</th>
              <th className="num miners__spec">Consumo</th>
            </tr>
          </thead>
          <tbody>
            {state.resultados.map((placa) => (
              <tr key={placa.id}>
                <td>
                  {placa.nombre}
                  {placa.variante && <span className="crypto__symbol"> · {placa.variante}</span>}
                  {placa.nota && <div className="crypto__symbol">{placa.nota}</div>}
                </td>
                <td>{placa.fabricante}</td>
                {placa.prl ? (
                  <>
                    <td className="num miners__spec">
                      {placa.prl.tasaHash} {placa.prl.unidad}
                    </td>
                    <td className="num miners__spec">{placa.prl.watts} W</td>
                  </>
                ) : (
                  <td className="num miners__spec" colSpan={2}>
                    Sin datos de minería
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!state.loading && !state.error && state.resultados.length === 0 && (
        <p>No hay placas que coincidan con la búsqueda.</p>
      )}
    </section>
  )
}

export default GpuSearch
