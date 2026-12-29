import { useCoinData } from './useCoinData.js'
import './NewsList.css'

const REFRESH_MS = 5 * 60000
const dateFormat = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** coin: { id, name } para ver solo las noticias de esa moneda; sin coin, las generales. */
function NewsList({ coin }) {
  const { data: news, error } = useCoinData(
    coin ? `/api/coins/${encodeURIComponent(coin.id)}/news` : '/api/news',
    REFRESH_MS,
  )

  let status = null
  if (!news) {
    status = error ? 'No se pudieron cargar las noticias. Reintentando...' : 'Cargando noticias...'
  } else if (news.length === 0) {
    status = coin
      ? `No encontramos noticias de ${coin.name} en los últimos 30 días.`
      : 'No hay noticias recientes.'
  }

  return (
    <section className="news-section">
      <h2>Noticias de {coin ? coin.name : 'criptomonedas'}</h2>
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <>
          <ul className="news">
            {news.map((item) => (
              <li key={item.link}>
                <a href={item.link} target="_blank" rel="noreferrer">
                  {item.title}
                </a>
                <span>
                  {item.source && `${item.source} · `}
                  <time dateTime={item.publishedAt}>{dateFormat.format(new Date(item.publishedAt))}</time>
                </span>
              </li>
            ))}
          </ul>
          <p className="news__credit">Titulares de Google Noticias. Cada enlace abre la nota en su medio.</p>
        </>
      )}
    </section>
  )
}

export default NewsList
