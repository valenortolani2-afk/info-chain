import { NotFound, Unavailable } from './http.js'

// Caché en memoria de cada función. En Vercel cada instancia tiene la suya,
// así que se comparte entre visitantes solo mientras la instancia esté activa.
const MAX_ENTRIES = 500
const store = new Map()
/** Hasta este momento no se llama a CoinGecko, porque avisó que superamos el límite. */
let blockedUntil = 0

/**
 * Devuelve el valor guardado si sigue vigente; si no, lo vuelve a pedir con `load`.
 * Si falla, devuelve el último valor guardado, o 503 si no hay ninguno.
 */
export async function cached(key, ttlMs, load, retryAfterMs = 10_000) {
  const now = Date.now()
  const entry = store.get(key) ?? { expiresAt: 0, retryAt: 0 }
  // Reinserta la entrada para que quede como la más reciente.
  store.delete(key)
  store.set(key, entry)
  while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value)

  if (entry.expiresAt > now) return unwrap(entry)
  if (blockedUntil > now) return stale(entry, blockedUntil - now)
  if (entry.retryAt > now) return stale(entry, entry.retryAt - now)

  try {
    entry.value = await load()
    entry.missing = false
    entry.expiresAt = Date.now() + ttlMs
    return entry.value
  } catch (err) {
    if (err.status === 404) {
      entry.missing = true
      entry.value = undefined
      entry.expiresAt = Date.now() + ttlMs
      throw new NotFound(key)
    }
    if (err.status === 429) {
      const cooldown = (err.retryAfter > 0 ? err.retryAfter : 30) * 1000
      blockedUntil = Date.now() + cooldown
      console.warn(`Límite de CoinGecko alcanzado, espero ${cooldown / 1000} s`)
      return stale(entry, cooldown)
    }
    console.warn(`Falló la consulta (${key}): ${err.message}`)
    entry.retryAt = Date.now() + retryAfterMs
    return stale(entry, retryAfterMs)
  }
}

function unwrap(entry) {
  if (entry.missing) throw new NotFound()
  return entry.value
}

function stale(entry, waitMs) {
  if (entry.value !== undefined && !entry.missing) return entry.value
  throw new Unavailable(Math.max(1, Math.ceil(waitMs / 1000)))
}
