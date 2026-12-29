// Utilidades HTTP compartidas por las funciones de /api (equivalen a los
// controladores y excepciones del backend de Spring).

export class NotFound extends Error {}

export class BadRequest extends Error {}

export class Unavailable extends Error {
  constructor(retryAfterSeconds) {
    super('unavailable')
    this.retryAfter = retryAfterSeconds
  }
}

/** Pide una URL y devuelve el cuerpo como texto. Lanza un error con status si la respuesta no es ok. */
export async function getText(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} al consultar ${new URL(url).host}`)
    err.status = res.status
    err.retryAfter = Number(res.headers.get('retry-after'))
    throw err
  }
  return res.text()
}

/** Convierte un error de la aplicación 1:1 en la respuesta HTTP que espera el frontend. */
export function failureOf(promise) {
  // Un 404 de un servicio externo no debe confundirse con "moneda no encontrada".
  return promise.catch((err) => {
    throw new Error(err.message)
  })
}

/** Ejecuta `run` y responde JSON (o el texto tal cual, si ya viene como JSON). */
export async function respond(res, run) {
  try {
    const body = await run()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).send(typeof body === 'string' ? body : JSON.stringify(body))
  } catch (err) {
    if (err instanceof NotFound) {
      return res.status(404).json({ error: 'no encontrado' })
    }
    if (err instanceof BadRequest) {
      return res.status(400).json({ error: err.message })
    }
    if (err instanceof Unavailable) {
      res.setHeader('Retry-After', String(err.retryAfter))
      return res.status(503).end()
    }
    console.error(err)
    return res.status(500).json({ error: 'error interno' })
  }
}
