import { respond } from '../server/http.js'
import { latestNews } from '../server/news.js'

export default function handler(req, res) {
  return respond(res, () => latestNews())
}
