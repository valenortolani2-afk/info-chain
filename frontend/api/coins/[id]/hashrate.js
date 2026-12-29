import { respond } from '../../../server/http.js'
import { hashRate } from '../../../server/hashrate.js'

export default function handler(req, res) {
  return respond(res, () => hashRate(req.query.id))
}
