import { BadRequest, respond } from '../../../server/http.js'
import { checkId, chart } from '../../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => {
    checkId(req.query.id)
    const days = Number(req.query.days ?? 7)
    if (!Number.isInteger(days)) throw new BadRequest('Periodo no admitido')
    return chart(req.query.id, days)
  })
}
