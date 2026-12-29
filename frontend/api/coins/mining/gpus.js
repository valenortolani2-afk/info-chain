import { respond } from '../../../server/http.js'
import { gpus } from '../../../server/mining.js'

export default function handler(req, res) {
  return respond(res, () => gpus())
}
