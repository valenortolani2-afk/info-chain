// Verificación y normalización de los mensajes que QuickNode Streams envía a un
// destino de tipo webhook. Documentación: firma HMAC-SHA256 sobre
// nonce + timestamp + body (JSON descomprimido), en el header X-QN-Signature.

import { createHmac, timingSafeEqual } from 'node:crypto'

const SIGNATURE_RE = /^[0-9a-f]{64}$/i
// La documentación no indica la unidad del timestamp (segundos o milisegundos),
// así que se acepta cualquiera de las dos y se compara con una ventana de 5 minutos.
const MAX_AGE_MS = 5 * 60 * 1000

/** Devuelve true si la firma corresponde al body, con el token secreto del stream. */
export function verifySignature({ secret, nonce, timestamp, rawBody, signature }) {
  if (!secret || !nonce || !timestamp || typeof rawBody !== 'string' || !signature) return false
  if (!SIGNATURE_RE.test(signature)) return false

  const expected = createHmac('sha256', secret)
    .update(nonce + timestamp + rawBody)
    .digest()
  const given = Buffer.from(signature, 'hex')
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** Descarta mensajes con timestamp viejo o futuro (protección básica contra replay). */
export function isFresh(timestamp, now = Date.now()) {
  const n = Number(timestamp)
  if (!Number.isFinite(n)) return false
  const ms = n < 1e12 ? n * 1000 : n
  return Math.abs(now - ms) <= MAX_AGE_MS
}

/**
 * Extrae las transacciones de un mensaje. Un stream de bloques de Bitcoin
 * entrega `data` con una lista de bloques; cada bloque trae `txs`.
 * Los montos vienen como string. La unidad no está documentada: se asume
 * satoshis, y hay que confirmarlo con el primer mensaje real.
 */
export function extractBitcoinTransfers(payload) {
  const blocks = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
  const transfers = []

  for (const block of blocks) {
    for (const tx of block.txs ?? []) {
      transfers.push({
        chain: 'bitcoin',
        txid: tx.txid,
        blockHeight: Number(tx.blockHeight ?? block.height),
        blockTime: Number(tx.blockTime ?? block.time),
        valueSats: String(tx.value ?? '0'),
        feesSats: String(tx.fees ?? '0'),
        explorerUrl: `https://mempool.space/tx/${tx.txid}`,
      })
    }
  }
  return transfers
}
