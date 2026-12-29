import { respond } from '../../server/http.js'
import { topCoins } from '../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => topCoins())
}
