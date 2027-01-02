// Almacenamiento de transferencias de Bitcoin en Upstash Redis (API REST).
//
// Variables de entorno (las crea la integración de Upstash en Vercel):
//   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
//   (o KV_REST_API_URL / KV_REST_API_TOKEN, según cómo se haya creado la base)
//
// Modelo:
//   btc:tx:<txid>  -> JSON de la transacción (expira a los 2 días; evita duplicados con NX)
//   btc:recent     -> índice ordenado por tiempo (score = blockTime, miembro = txid)

const INDEX = 'btc:recent'
const TTL_SECONDS = 2 * 24 * 3600
const CHUNK = 500

function config() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  if (!url || !token) {
    throw new Error('Falta la configuración de Redis (UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN)')
  }
  return { url: url.replace(/\/$/, ''), token }
}

/** Envía comandos en un solo request (pipeline) y devuelve el resultado de cada uno. */
async function pipeline(commands) {
  if (commands.length === 0) return []
  const { url, token } = config()
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Redis respondió HTTP ${res.status}`)
  const out = await res.json()
  return out.map((item) => {
    if (item.error) throw new Error(`Redis: ${item.error}`)
    return item.result
  })
}

async function pipelineInChunks(commands) {
  const results = []
  for (let i = 0; i < commands.length; i += CHUNK) {
    results.push(...(await pipeline(commands.slice(i, i + CHUNK))))
  }
  return results
}

/** Guarda las transacciones nuevas. Las que ya existían se ignoran (dedupe por txid). */
export async function saveBitcoinTransfers(transfers) {
  if (transfers.length === 0) return { stored: 0 }

  const setResults = await pipelineInChunks(
    transfers.map((t) => ['SET', `btc:tx:${t.txid}`, JSON.stringify(t), 'NX', 'EX', String(TTL_SECONDS)]),
  )
  const fresh = transfers.filter((_, i) => setResults[i] === 'OK')

  const now = Math.floor(Date.now() / 1000)
  await pipelineInChunks(
    fresh.map((t) => ['ZADD', INDEX, String(Number.isFinite(t.blockTime) ? t.blockTime : now), t.txid]),
  )
  await pipeline([['ZREMRANGEBYSCORE', INDEX, '-inf', String(now - TTL_SECONDS)]])

  return { stored: fresh.length }
}

/** Transferencias de los últimos `windowSeconds`, de la más nueva a la más vieja. */
export async function recentBitcoinTransfers(windowSeconds = 600, limit = 200) {
  const now = Math.floor(Date.now() / 1000)
  const [ids] = await pipeline([
    ['ZREVRANGEBYSCORE', INDEX, '+inf', String(now - windowSeconds), 'LIMIT', '0', String(limit)],
  ])
  if (!ids || ids.length === 0) return []

  const values = await pipelineInChunks(ids.map((id) => ['GET', `btc:tx:${id}`]))
  return values.filter(Boolean).map((v) => JSON.parse(v))
}
