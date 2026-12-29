// Todas las peticiones van a nuestro backend, que consulta CoinGecko.
// Guardamos cada respuesta un rato y compartimos las que están en curso
// para no pedir dos veces lo mismo.
const cache = new Map()

export async function getJson(url, maxAgeMs) {
  const cached = cache.get(url)
  if (cached && Date.now() - cached.time < maxAgeMs) return cached.promise

  const promise = request(url)
  const entry = { time: Date.now(), promise }
  cache.set(url, entry)
  try {
    return await promise
  } catch (err) {
    if (cache.get(url) === entry) cache.delete(url)
    throw err
  }
}

async function request(url) {
  let res
  try {
    res = await fetch(url)
  } catch {
    throw new Error('sin conexión con el servidor')
  }
  if (!res.ok) {
    const err = new Error(errorMessage(res.status))
    err.status = res.status
    // El backend indica cuándo volverá a poder consultar CoinGecko.
    const seconds = Number(res.headers.get('Retry-After'))
    if (seconds > 0) err.retryMs = seconds * 1000
    throw err
  }
  return res.json()
}

function errorMessage(status) {
  if (status === 503) return 'CoinGecko no está disponible por ahora'
  if (status >= 500) return 'el backend no responde'
  return `HTTP ${status}`
}
