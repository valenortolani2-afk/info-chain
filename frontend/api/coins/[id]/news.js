import { respond } from '../../../server/http.js'
import { checkId, coin } from '../../../server/coins.js'
import { coinNews } from '../../../server/news.js'

export default function handler(req, res) {
  return respond(res, async () => {
    checkId(req.query.id)
    // Se busca con el nombre que da CoinGecko, no con texto libre del visitante.
    const data = JSON.parse(await coin(req.query.id))
    return coinNews(data.name ?? '', data.symbol ?? '')
  })
}
