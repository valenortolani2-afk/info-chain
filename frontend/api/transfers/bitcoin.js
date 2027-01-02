import { respond } from '../../server/http.js'
import { recentBitcoinTransfers } from '../../server/transfers-store.js'

// Ventana que muestra la página: las transferencias de los últimos 10 minutos.
const WINDOW_SECONDS = 600

export default function handler(req, res) {
  return respond(res, async () => {
    const transfers = await recentBitcoinTransfers(WINDOW_SECONDS)
    return { windowSeconds: WINDOW_SECONDS, count: transfers.length, transfers }
  })
}
