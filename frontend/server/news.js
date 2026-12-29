import { cached } from './cache.js'
import { failureOf, getText } from './http.js'

const MIN = 60_000
const MAX_NEWS = 20
const TTL = 15 * MIN
const RETRY_AFTER = 60_000
const NEWS_URL = 'https://news.google.com/rss/search?hl=es-419&gl=AR&ceid=AR:es-419&q='
const QUERY = 'criptomonedas when:3d'

/** Páginas de cotización que Google mezcla con las noticias: "1 LIT a BTC", "Precio de X hoy: gráfico...". */
const QUOTE_PAGE = /^[\d.,]+ \S+ a .*|^precio .*(gráfico|tasa|tipo de cambio).*/iu

function feed(query, titleFilter) {
  return cached(
    `news:${query}`,
    TTL,
    () => failureOf(getText(NEWS_URL + encodeURIComponent(query)).then((xml) => parse(xml, titleFilter))),
    RETRY_AFTER,
  )
}

export const latestNews = () => feed(QUERY, () => true)

/** Solo las noticias cuyo titular nombra a la moneda. */
export function coinNews(name, symbol) {
  const mentions = mentionsFn(name, symbol)
  const query = `"${name.replace(/"/g, ' ')}" (criptomoneda OR criptomonedas OR cripto OR token) when:30d`
  return feed(query, (title) => mentions(title) && !QUOTE_PAGE.test(title))
}

/** El símbolo va en mayúsculas exactas: "LIT" es la moneda, "lit" puede ser cualquier cosa. */
function mentionsFn(name, symbol) {
  const byName = wholeWord(name, 'iu')
  if (symbol.length < 3) return (title) => byName.test(title)
  const bySymbol = wholeWord(symbol.toUpperCase(), 'u')
  return (title) => byName.test(title) || bySymbol.test(title)
}

function wholeWord(word, flags) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, flags)
}

/** Lee el RSS con expresiones regulares (no hay DOM en Node). */
function parse(xml, titleFilter) {
  const news = []
  for (const [, block] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    if (news.length >= MAX_NEWS) break
    const source = tag(block, 'source')
    let title = tag(block, 'title')
    const link = tag(block, 'link')
    const date = Date.parse(tag(block, 'pubDate'))
    if (!title || Number.isNaN(date) || !link.startsWith('https://')) continue
    // El titular termina en " - Medio", que ya mostramos aparte.
    const suffix = ` - ${source}`
    if (source && title.endsWith(suffix)) title = title.slice(0, -suffix.length)
    if (titleFilter(title)) {
      news.push({ title, source, link, publishedAt: new Date(date).toISOString() })
    }
  }
  // Google las ordena por relevancia: mostramos las más recientes primero.
  return news.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}

function tag(block, name) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))
  return match ? decode(match[1]) : ''
}

function decode(raw) {
  const text = raw.trim()
  const cdata = text.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/)
  if (cdata) return cdata[1].trim()
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}
