import { Link } from 'react-router'
import { coinPreview, compactFormat, priceFormat } from './format.js'
import './CryptoPrices.css'

/** from: página de origen, para que la de la moneda sepa qué mostrar primero. */
function CoinTable({ coins, from }) {
  return (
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
                  state={{ preview: coinPreview(coin), from }}
                >
                  <img src={coin.image} alt="" width="20" height="20" />
                  {coin.name} <span className="crypto__symbol">{coin.symbol.toUpperCase()}</span>
                </Link>
              </td>
              <td className="num">{coin.current_price == null ? '—' : priceFormat.format(coin.current_price)}</td>
              <td className={`num ${change >= 0 ? 'up' : 'down'}`}>
                {change.toFixed(2)}%
              </td>
              <td className="num">{coin.market_cap == null ? '—' : compactFormat.format(coin.market_cap)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export default CoinTable
