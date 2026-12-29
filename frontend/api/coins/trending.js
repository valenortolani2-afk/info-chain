import { respond } from '../../server/http.js'
import { trending } from '../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => trending())
}
