import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { getJson } from './api.js'
import { compactFormat, formatPrice, numberFormat } from './format.js'
import HashRateChart from './HashRateChart.jsx'
import NewsList from './NewsList.jsx'
import PriceChart from './PriceChart.jsx'
import './CoinPage.css'

const REFRESH_MS = 10000
const RETRY_MS = 15000
const priceFormat = { format: formatPrice }

function coinUrl(id) {
  return `/api/coins/${encodeURIComponent(id)}`
}

function show(value, formatter) {
  return value == null ? '—' : formatter.format(value)
}

// La descripción puede traer HTML: nos quedamos solo con el texto.
function plainText(html) {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent.trim()
}

function Change({ value }) {
  if (value == null) return '—'
  return <span className={value >= 0 ? 'up' : 'down'}>{value.toFixed(2)}%</span>
}

function CoinTitle({ image, name, symbol, rank }) {
  return (
    <div className="coin__title">
      {image && <img src={image} alt="" width="56" height="56" />}
      <h1>{name}</h1>
      <span className="coin__symbol">{symbol.toUpperCase()}</span>
      {rank && <span className="coin__rank">#{rank}</span>}
    </div>
  )
}

/** preview: datos básicos que ya tenía la lista o el buscador. newsFirst: noticias antes que los gráficos. */
function CoinDetail({ id, preview, newsFirst }) {
  const [coin, setCoin] = useState(null)
  const [error, setError] = useState(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const data = await getJson(coinUrl(id), REFRESH_MS - 1000)
        if (!active) return
        setCoin(data)
        setError(null)
        timer = setTimeout(load, REFRESH_MS)
      } catch (err) {
        if (!active) return
        if (err.status === 404) {
          setNotFound(true)
          return
        }
        const retryMs = err.retryMs ?? RETRY_MS
        setError(
          `No se pudieron cargar los datos (${err.message}). Se reintenta solo en ${Math.round(retryMs / 1000)} segundos.`,
        )
        timer = setTimeout(load, retryMs)
      }
    }

    window.scrollTo(0, 0)
    load()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id])

  const name = coin?.name
  useEffect(() => {
    if (!name) return
    document.title = `${name} | info-chain`
    return () => {
      document.title = 'info-chain'
    }
  }, [name])

  if (notFound) return <p>No encontramos la moneda «{id}».</p>

  if (!coin) {
    return (
      <>
        {preview && <CoinTitle {...preview} />}
        <p className={error ? 'coin__status coin__error' : 'coin__status'} role="status">
          {error ?? 'Cargando información...'}
        </p>
      </>
    )
  }

  const market = coin.market_data ?? {}
  const symbol = coin.symbol.toUpperCase()
  const description = plainText(coin.description?.es || coin.description?.en || '')
  const homepage = coin.links?.homepage?.find((url) => /^https?:\/\//.test(url))
  const supply = (value) => (value == null ? '—' : `${numberFormat.format(value)} ${symbol}`)

  const stats = [
    ['Capitalización', show(market.market_cap?.usd, compactFormat)],
    ['Volumen 24h', show(market.total_volume?.usd, compactFormat)],
    ['Máximo 24h', show(market.high_24h?.usd, priceFormat)],
    ['Mínimo 24h', show(market.low_24h?.usd, priceFormat)],
    ['Variación 7 días', <Change key="7d" value={market.price_change_percentage_7d} />],
    ['Variación 30 días', <Change key="30d" value={market.price_change_percentage_30d} />],
    ['Variación 1 año', <Change key="1y" value={market.price_change_percentage_1y} />],
    ['Máximo histórico', show(market.ath?.usd, priceFormat)],
    ['En circulación', supply(market.circulating_supply)],
    ['Suministro máximo', market.max_supply_infinite ? 'Sin límite' : supply(market.max_supply)],
    // Solo las monedas de prueba de trabajo (proof of work) tienen algoritmo de hash.
    ...(coin.hashing_algorithm ? [['Algoritmo de hash', coin.hashing_algorithm]] : []),
  ]

  const news = <NewsList coin={{ id, name: coin.name }} />

  return (
    <>
      {error && <p className="coin__error">{error}</p>}

      <CoinTitle
        image={coin.image?.large}
        name={coin.name}
        symbol={coin.symbol}
        rank={coin.market_cap_rank}
      />

      {market.current_price?.usd == null ? (
        <p className="coin__status">CoinGecko no tiene un precio disponible para esta moneda.</p>
      ) : (
        <p className="coin__price">
          {show(market.current_price?.usd, priceFormat)}{' '}
          <small>
            <Change value={market.price_change_percentage_24h} /> en 24h
          </small>
        </p>
      )}

      {newsFirst && news}

      <PriceChart id={id} name={coin.name} />

      {coin.categories?.includes('Proof of Work (PoW)') && <HashRateChart id={id} name={coin.name} />}

      <dl className="coin__stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <h2>Sobre {coin.name}</h2>
      <p className="coin__description">
        {description || 'CoinGecko todavía no tiene una descripción de esta moneda.'}
      </p>

      {homepage && (
        <p>
          <a className="coin__link" href={homepage} target="_blank" rel="noreferrer">
            Sitio oficial
          </a>
        </p>
      )}

      {!newsFirst && news}
    </>
  )
}

function CoinPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const fromNews = state?.from === 'novedades'

  return (
    <section className="coin">
      <Link className="coin__link coin__back" to={fromNews ? '/novedades' : '/'}>
        ← {fromNews ? 'Volver a novedades' : 'Volver a la lista'}
      </Link>
      <CoinDetail key={id} id={id} preview={state?.preview} newsFirst={fromNews} />
    </section>
  )
}

export default CoinPage
