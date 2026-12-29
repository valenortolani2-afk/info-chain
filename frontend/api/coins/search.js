import { BadRequest, respond } from '../../server/http.js'
import { search } from '../../server/coins.js'

export default function handler(req, res) {
  return respond(res, () => {
    const query = String(req.query.q ?? '').trim().toLowerCase()
    if (query.length < 2 || query.length > 50) {
      throw new BadRequest('La búsqueda debe tener entre 2 y 50 caracteres')
    }
    return search(query)
  })
}
