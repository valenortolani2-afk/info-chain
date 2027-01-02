import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import './CryptoPrices.css'
import './CoinPage.css'
import './SectionPage.css'

const REFRESH_MS = 30_000
const clock = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
const btc = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 8 })

/** Sats (la unidad más chica de bitcoin) a BTC. Asumimos satoshis hasta confirmar el primer mensaje real. */
const toBtc = (sats) => btc.format(Number(sats) / 1e8)

const short = (txid) => `${txid.slice(0, 10)}…${txid.slice(-6)}`

function TransfersPage() {
  const [state, setState] = useState({ transfers: null, error: null, updatedAt: null })

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'Transferencias | info-chain'
    return () => {
      document.title = 'info-chain'
    }
  }, [])

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const res = await fetch('/api/transfers/bitcoin')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body = await res.json()
        if (!active) return
        setState({ transfers: body.transfers, error: null, updatedAt: new Date() })
      } catch (err) {
        if (!active) return
        setState((prev) => ({
          ...prev,
          error: `No se pudieron cargar las transferencias (${err.message}). Reintentando...`,
        }))
      }
      if (active) timer = setTimeout(load, REFRESH_MS)
    }

    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  const { transfers, error, updatedAt } = state

  return (
    <article className="coin section">
      <Link className="coin__link coin__back" to="/">
        ← Volver al inicio
      </Link>
      <h1>Transferencias de Bitcoin</h1>
      <p>
        Transacciones de los últimos 10 minutos que ya están guardadas. Se actualiza cada{' '}
        {REFRESH_MS / 1000} segundos. Son datos públicos de la red; no es una recomendación.
      </p>

      {error && <p className="crypto__error">{error}</p>}
      {!transfers && !error && <p>Cargando...</p>}

      {transfers && transfers.length === 0 && (
        <p>
          Todavía no hay transferencias guardadas en los últimos 10 minutos. Aparecen cuando el stream de
          QuickNode esté activo.
        </p>
      )}

      {transfers && transfers.length > 0 && (
        <>
          <p className="miners__note">
            {transfers.length} transferencias · actualizado a las {clock.format(updatedAt)}
          </p>
          <table className="crypto__table">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Transacción</th>
                <th className="num">Monto (BTC)</th>
                <th className="num">Comisión (BTC)</th>
                <th className="num">Bloque</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.txid}>
                  <td>{clock.format(new Date(t.blockTime * 1000))}</td>
                  <td>
                    <a href={t.explorerUrl} target="_blank" rel="noreferrer">
                      {short(t.txid)}
                    </a>
                  </td>
                  <td className="num">{toBtc(t.valueSats)}</td>
                  <td className="num">{toBtc(t.feesSats)}</td>
                  <td className="num">{t.blockHeight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </article>
  )
}

export default TransfersPage
