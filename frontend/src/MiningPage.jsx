import { Link } from 'react-router'
import { miningTopics } from './miningTopics.js'
import SectionPage from './SectionPage.jsx'
import { useCoinData } from './useCoinData.js'
import './Mining.css'

function MiningPage() {
  const { data, error } = useCoinData('/api/coins/mining', 60000)

  return (
    <SectionPage title="Minería" tableTitle="Principales monedas minables" coins={data} error={error}>
      <p>
        Minar es usar computadoras para validar transacciones y agregar bloques a una blockchain. Los
        mineros compiten por resolver un cálculo (la prueba de trabajo) y quien lo logra primero
        recibe monedas nuevas y las comisiones del bloque.
      </p>
      <p>
        La ganancia depende del precio de la moneda, la dificultad de la red, el equipo y el costo de
        la electricidad. Entra en cada moneda para ver su tasa de hash
        actual, los picos anteriores y su evolución.
      </p>
      <p>
        <Link className="coin__link" to="/mineria/en-vivo">
          Ver la rentabilidad en vivo →
        </Link>
      </p>
      <div className="mining-cards">
        {miningTopics.map(({ slug, title, summary, image }) => (
          <Link key={slug} className="mining-card" to={`/mineria/${slug}`}>
            <img src={image.src} alt="" width={image.width} height={image.height} />
            <div className="mining-card__text">
              <h2>{title}</h2>
              <p>{summary}</p>
            </div>
          </Link>
        ))}
      </div>
    </SectionPage>
  )
}

export default MiningPage
