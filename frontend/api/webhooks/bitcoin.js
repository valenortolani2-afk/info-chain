// Destino del stream de QuickNode (bloques de Bitcoin). Vercel la ejecuta en
// POST https://<dominio>/api/webhooks/bitcoin
//
// Variable de entorno requerida en Vercel: QUICKNODE_STREAM_TOKEN
// (el "Security token" del stream en el dashboard de QuickNode).

import { verifySignature, isFresh, extractBitcoinTransfers } from '../../server/quicknode.js'
import { saveBitcoinTransfers } from '../../server/transfers-store.js'

// Necesitamos el body crudo para verificar la firma; no dejamos que Vercel lo parsee.
export const config = { api: { bodyParser: false } }

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'método no permitido' })
  }

  const secret = process.env.QUICKNODE_STREAM_TOKEN
  if (!secret) {
    console.error('Falta QUICKNODE_STREAM_TOKEN')
    return res.status(500).json({ error: 'error interno' })
  }

  // El stream debe tener la compresión en "None": la firma se calcula sobre el JSON sin comprimir.
  if (req.headers['content-encoding']) {
    return res.status(415).json({ error: 'desactivar la compresión del stream' })
  }

  const rawBody = await readRawBody(req)
  const ok = verifySignature({
    secret,
    nonce: req.headers['x-qn-nonce'],
    timestamp: req.headers['x-qn-timestamp'],
    rawBody,
    signature: req.headers['x-qn-signature'],
  })
  if (!ok) return res.status(401).json({ error: 'firma inválida' })

  if (!isFresh(req.headers['x-qn-timestamp'])) {
    return res.status(401).json({ error: 'mensaje vencido' })
  }

  let payload
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return res.status(400).json({ error: 'JSON inválido' })
  }

  const transfers = extractBitcoinTransfers(payload)
  const result = await saveBitcoinTransfers(transfers)

  // 2xx: QuickNode no reintenta. Si el guardado falla, devolvemos 500 para que reintente.
  return res.status(200).json({ received: transfers.length, ...result })
}
