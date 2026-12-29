import SectionPage from './SectionPage.jsx'
import { useCoinData } from './useCoinData.js'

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
    </SectionPage>
  )
}

export default MiningPage
