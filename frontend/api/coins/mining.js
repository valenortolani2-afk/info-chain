import { respond } from '../../server/http.js'
import { miningCoins } from '../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => miningCoins())
}
