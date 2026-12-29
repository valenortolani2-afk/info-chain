import { respond } from '../../server/http.js'
import { checkId, coin } from '../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => {
    checkId(req.query.id)
    return coin(req.query.id)
  })
}
