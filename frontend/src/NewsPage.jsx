import { useMemo } from 'react'
import NewsList from './NewsList.jsx'
import SectionPage from './SectionPage.jsx'
import { useCoinData } from './useCoinData.js'

// Las tendencias vienen con otro formato: las pasamos al de la lista principal.
function toCoin({ item }) {
  const marketCap = Number(item.data?.market_cap?.replace(/[^\d.]/g, ''))
  return {
    id: item.id,
    name: item.name,
    symbol: item.symbol,
    image: item.large,
    market_cap_rank: item.market_cap_rank,
    current_price: item.data?.price,
    price_change_percentage_24h: item.data?.price_change_percentage_24h?.usd,
    market_cap: marketCap || null,
  }
}

function NewsPage() {
  const { data, error } = useCoinData('/api/coins/trending', 60000)
  const coins = useMemo(() => data?.coins.map(toCoin) ?? null, [data])

  return (
    <SectionPage
      title="Novedades"
      tableTitle="Monedas en tendencia"
      coins={coins}
      error={error}
      from="novedades"
      after={<NewsList />}
    >
      <p>
        Las monedas más buscadas en CoinGecko durante las últimas 24 horas. Que una moneda sea
        tendencia no significa que sea una buena inversión. Elige una para ver solo sus noticias.
      </p>
    </SectionPage>
  )
}

export default NewsPage
