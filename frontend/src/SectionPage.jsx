import { useEffect } from 'react'
import { Link } from 'react-router'
import CoinTable from './CoinTable.jsx'
import './CoinPage.css'
import './SectionPage.css'

/** Página con introducción, tabla de monedas y contenido final opcional. coins es null mientras carga. */
function SectionPage({ title, tableTitle, coins, error, children, after, from }) {
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${title} | info-chain`
    return () => {
      document.title = 'info-chain'
    }
  }, [title])

  return (
    <section className="coin section">
      <Link className="coin__link coin__back" to="/">
        ← Volver al inicio
      </Link>
      <h1>{title}</h1>
      {children}
      <h2>{tableTitle}</h2>
      {error && <p className="coin__error">{error}</p>}
      {coins ? <CoinTable coins={coins} from={from} /> : !error && <p role="status">Cargando información...</p>}
      {after}
    </section>
  )
}

export default SectionPage
