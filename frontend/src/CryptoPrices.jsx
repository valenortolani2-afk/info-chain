import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getJson } from './api.js'
import CoinSearch from './CoinSearch.jsx'
import { coinPreview, compactFormat, priceFormat } from './format.js'
import './CryptoPrices.css'

const API_URL = '/api/coins'
const REFRESH_MS = 10000

function CryptoPrices() {
  const [coins, setCoins] = useState([])
  const [error, setError] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const data = await getJson(API_URL, REFRESH_MS - 1000)
        if (!active) return
        setCoins(data)
        setError(null)
        // Hora real de los datos: el backend puede devolver los últimos guardados.
        setUpdatedAt(data[0] ? new Date(data[0].last_updated) : null)
      } catch (err) {
        if (active) {
          setError(`No se pudieron cargar los precios (${err.message}). Reintentando...`)
        }
      } finally {
        if (active) {
          timer = setTimeout(load, REFRESH_MS)
        }
      }
    }

    load()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  return (
    <section className="crypto">
      <h1>Top 10 criptomonedas</h1>
      <p className="crypto__meta">
        Datos de CoinGecko, actualización cada minuto
        {updatedAt && <> · Última: {updatedAt.toLocaleTimeString('es-AR')}</>}
      </p>

      <CoinSearch topCoins={coins} />

      {error && <p className="crypto__error">{error}</p>}

      <table className="crypto__table">
        <thead>
          <tr>
            <th>#</th>
            <th>Moneda</th>
            <th className="num">Precio</th>
            <th className="num">24h</th>
            <th className="num">Capitalización</th>
          </tr>
        </thead>
        <tbody>
          {coins.map((coin) => {
            const change = coin.price_change_percentage_24h ?? 0
            return (
              <tr key={coin.id}>
                <td>{coin.market_cap_rank}</td>
                <td>
                  <Link
                    className="crypto__link"
                    to={`/moneda/${coin.id}`}
                    state={{ preview: coinPreview(coin) }}
                  >
                    <img src={coin.image} alt="" width="20" height="20" />
                    {coin.name} <span className="crypto__symbol">{coin.symbol.toUpperCase()}</span>
                  </Link>
                </td>
                <td className="num">{priceFormat.format(coin.current_price)}</td>
                <td className={`num ${change >= 0 ? 'up' : 'down'}`}>
                  {change.toFixed(2)}%
                </td>
                <td className="num">{compactFormat.format(coin.market_cap)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

export default CryptoPrices
