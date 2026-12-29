import { Link } from 'react-router'
import CoinSearch from './CoinSearch.jsx'
import CoinTable from './CoinTable.jsx'
import { useCoinData } from './useCoinData.js'
import './CryptoPrices.css'

const NO_COINS = []

function CryptoPrices() {
  const { data, error } = useCoinData('/api/coins', 10000)
  const coins = data ?? NO_COINS
  // Hora real de los datos: el backend puede devolver los últimos guardados.
  const updatedAt = coins[0] ? new Date(coins[0].last_updated) : null

  return (
    <section className="crypto">
      <h1>Top 10 criptomonedas</h1>
      <p className="crypto__meta">
        Datos de CoinGecko, actualización cada minuto
        {updatedAt && <> · Última: {updatedAt.toLocaleTimeString('es-AR')}</>}
      </p>

      <nav className="crypto__nav" aria-label="Secciones">
        <Link to="/mineria">Minería</Link>
        <Link to="/novedades">Novedades</Link>
      </nav>

      <CoinSearch topCoins={coins} />

      {error && <p className="crypto__error">{error}</p>}

      <CoinTable coins={coins} />
    </section>
  )
}

export default CryptoPrices
