import catalog from '../../../server/catalog/gpus.json' with { type: 'json' }
import { BadRequest, respond } from '../../../server/http.js'

// Quita espacios y pasa a minúsculas: "rtx3060ti" encuentra "RTX 3060 Ti".
const compact = (text) => String(text).toLowerCase().replace(/\s+/g, '')

// "super" se escribe a veces como "s" (GTX 1660 SUPER = "1660s").
const short = (text) => text.replace('super', 's')

function keysOf(placa) {
  const full = compact([placa.nombre, placa.variante ?? '', ...(placa.alias ?? [])].join(' '))
  return [full, short(full)]
}

function matches(placa, terms) {
  const keys = keysOf(placa)
  return terms.every((term) => keys.some((key) => key.includes(term)))
}

/** Lista las placas del catálogo. Con ?q= filtra por nombre, variante, fabricante o alias. */
export default function handler(req, res) {
  return respond(res, () => {
    const raw = String(req.query.q ?? '').trim()
    if (raw.length > 40) throw new BadRequest('La búsqueda es demasiado larga')

    const terms = raw.split(/\s+/).map(compact).filter(Boolean)
    const placas = catalog.placas.filter((placa) => terms.length === 0 || matches(placa, terms))

    return {
      total: catalog.placas.length,
      resultados: placas.map((placa) => ({
        id: placa.id,
        nombre: placa.nombre,
        variante: placa.variante ?? null,
        fabricante: placa.fabricante,
        nota: placa.nota ?? null,
        prl: placa.mining?.PRL ?? null,
      })),
    }
  })
}
