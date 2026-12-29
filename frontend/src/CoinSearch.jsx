import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { getJson } from './api.js'
import { coinPreview } from './format.js'
import './CoinSearch.css'

const MIN_LENGTH = 2
const MAX_RESULTS = 8
const DEBOUNCE_MS = 350
const RETRY_MS = 15000
const CACHE_MS = 10 * 60000

function matches(coin, query) {
  return coin.name.toLowerCase().includes(query) || coin.symbol.toLowerCase().includes(query)
}

/** topCoins: monedas ya cargadas en la tabla, para mostrar coincidencias al instante. */
function CoinSearch({ topCoins }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [found, setFound] = useState({ query: '', coins: [] })
  const [failedQuery, setFailedQuery] = useState(null)

  const query = text.trim().toLowerCase()
  const searchable = query.length >= MIN_LENGTH

  useEffect(() => {
    if (!searchable) return
    let active = true
    let timer = setTimeout(search, DEBOUNCE_MS)

    async function search() {
      try {
        const data = await getJson(`/api/coins/search?q=${encodeURIComponent(query)}`, CACHE_MS)
        if (!active) return
        setFound({ query, coins: data.coins })
        setFailedQuery(null)
      } catch (err) {
        if (!active) return
        setFailedQuery(query)
        timer = setTimeout(search, err.retryMs ?? RETRY_MS)
      }
    }

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, searchable])

  const done = found.query === query
  const failed = !done && failedQuery === query
  const local = query ? topCoins.filter((coin) => matches(coin, query)) : []
  const localIds = new Set(local.map((coin) => coin.id))
  const remote = done ? found.coins.filter((coin) => !localIds.has(coin.id)) : []
  const results = [...local, ...remote].slice(0, MAX_RESULTS)
  const active = Math.min(activeIndex, results.length - 1)

  let status = null
  if (failed) status = 'CoinGecko no responde. Por ahora solo buscamos en el top 10; reintentando...'
  else if (searchable && !done) status = 'Buscando...'
  else if (results.length === 0) {
    status = searchable ? `No encontramos monedas para «${text.trim()}».` : 'Escribe al menos 2 letras.'
  }

  const showPanel = open && query !== ''

  function goTo(coin) {
    navigate(`/moneda/${encodeURIComponent(coin.id)}`, { state: { preview: coinPreview(coin) } })
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      // Con la lista abierta, Escape solo la cierra; sin ella, el navegador borra el texto.
      if (showPanel) event.preventDefault()
      setOpen(false)
    } else if (event.key === 'Enter') {
      if (showPanel && results[active]) goTo(results[active])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!showPanel) {
        setOpen(true)
        return
      }
      if (results.length === 0) return
      const move = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((active + move + results.length) % results.length)
    }
  }

  return (
    <div className="search">
      <input
        type="search"
        className="search__input"
        placeholder="Buscar moneda por nombre o símbolo"
        aria-label="Buscar moneda por nombre o símbolo"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls="search-results"
        aria-activedescendant={showPanel && results[active] ? `search-option-${active}` : undefined}
        autoComplete="off"
        spellCheck="false"
        maxLength={50}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setActiveIndex(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />

      {/* preventDefault evita que el campo pierda el foco antes del clic. */}
      <div className="search__panel" hidden={!showPanel} onMouseDown={(event) => event.preventDefault()}>
        <ul id="search-results" role="listbox" aria-label="Monedas encontradas">
          {results.map((coin, index) => (
            <li
              key={coin.id}
              id={`search-option-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => setActiveIndex(index)}
              onClick={() => goTo(coin)}
            >
              <img src={coin.image ?? coin.thumb} alt="" width="24" height="24" />
              <span className="search__name">{coin.name}</span>
              <span className="search__symbol">{coin.symbol.toUpperCase()}</span>
              {coin.market_cap_rank && <span className="search__rank">#{coin.market_cap_rank}</span>}
            </li>
          ))}
        </ul>
        <p className="search__status" role="status">
          {status}
        </p>
      </div>
    </div>
  )
}

export default CoinSearch
