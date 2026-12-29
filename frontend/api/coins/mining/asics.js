import { respond } from '../../../server/http.js'
import { asics } from '../../../server/mining.js'

export default function handler(req, res) {
  return respond(res, () => asics())
}
