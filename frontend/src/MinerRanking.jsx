import { useState } from 'react'
import { numberFormat } from './format.js'
import { useCoinData } from './useCoinData.js'
import './CryptoPrices.css'
import './MinerRanking.css'

const TOP = 10

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Deja una fila por equipo: la moneda con la que más gana. miners viene ordenado por ganancia. */
function bestPerMiner(miners) {
  const seen = new Set()
  return miners.filter(({ name }) => !seen.has(name) && seen.add(name))
}

/** Los equipos que más ganan por día, ya descontada la electricidad. */
function MinerRanking({ title, url, refreshMs, note }) {
  const { data, error } = useCoinData(url, refreshMs)
  const [costText, setCostText] = useState('0.10')
  const cost = Math.max(0, Number(costText.replace(',', '.')) || 0)

  const ranking =
    data &&
    bestPerMiner(
      data
        .map((miner) => ({ ...miner, profit: miner.revenue - (miner.watts / 1000) * 24 * cost }))
        .sort((a, b) => b.profit - a.profit),
    ).slice(0, TOP)

  return (
    <section>
      <h2>{title}</h2>
      <label className="miners__cost">
        Costo de la electricidad (USD por kWh)
        <input
          type="text"
          inputMode="decimal"
          maxLength={6}
          value={costText}
          onChange={(event) => setCostText(event.target.value)}
        />
      </label>
      {error && <p className="crypto__error">No se pudo cargar el ranking. Reintentando...</p>}
      {!data && !error && <p>Cargando...</p>}
      {ranking && (
        <table className="crypto__table miners__table">
          <thead>
            <tr>
              <th>#</th>
              <th>Equipo</th>
              <th className="num miners__spec">Tasa de hash</th>
              <th className="num miners__spec">Consumo</th>
              <th className="num">Ingresos por día</th>
              <th className="num">Ganancia por día</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((miner, index) => (
              <tr key={miner.name}>
                <td>{index + 1}</td>
                <td>
                  {miner.name}
                  <div className="crypto__symbol">
                    {miner.coins.join(' + ')} · {miner.algorithm}
                  </div>
                </td>
                <td className="num miners__spec">
                  {miner.hashRate} {miner.hashRateUnit}
                </td>
                <td className="num miners__spec">{numberFormat.format(miner.watts)} W</td>
                <td className="num">{usd.format(miner.revenue)}</td>
                <td className={`num ${miner.profit >= 0 ? 'up' : 'down'}`}>{usd.format(miner.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="miners__note">{note}</p>
    </section>
  )
}

export default MinerRanking
