# info-chain (blockchain-app)

Sitio de criptomonedas en español: precios (CoinGecko), noticias, historial de tasa de hash y rankings de rentabilidad de minería (ASIC y placas de video).

## Estructura

- `frontend/`: Vite + React (`src/`). Es la app que se publica en Vercel.
- `frontend/api/`: funciones serverless de Vercel. Una por endpoint (`/api/coins`, `/api/coins/[id]`, `/api/coins/mining/asics`, `/api/coins/mining/gpus`, `/api/news`, etc.).
- `frontend/server/`: lógica compartida de esas funciones.
  - `cache.js`: caché en memoria con tiempos por recurso y manejo de límite (429) y errores.
  - `coins.js`: consultas a CoinGecko.
  - `mining.js`: rentabilidad de ASIC (Coin Metrics) y de placas de video (WoolyPooly + CoinGecko). **Acá están las listas de equipos.**
  - `news.js`, `hashrate.js`: noticias (RSS de Google Noticias) y tasa de hash (Coin Metrics, api.kaspa.org).
- `frontend/vercel.json`: reescribe las rutas de la app a `index.html` (excepto `/api/`).
- `backend/`: versión Spring Boot original. Ya no se publica; sirve de referencia. Su comportamiento está replicado en `frontend/api` y `frontend/server`.
- `info-chain/`: carpeta vacía salvo por `.git`.

## Deploy

- Vercel despliega desde GitHub: `valenortolani2-afk/info-chain`.
- Root Directory en Vercel: la carpeta donde está el `package.json` de Vite (`frontend`).
- Para probar igual que Vercel en local: `npx vercel dev` desde `frontend/`. `npm run dev` (puerto 5173) todavía usa el proxy hacia el backend de Spring en el 8080.
- La variable opcional `COINGECKO_API_KEY` se configura en Vercel.

## Rankings de minería: reglas de datos

- Cada equipo o placa en `server/mining.js` tiene que tener una fuente y una fecha de verificación en un comentario. No agregar valores sin fuente.
- Las fuentes se contradicen (por ejemplo, Pearl en RTX 3080: 87 TH/s en Kryptex y 100 en el código; Z15 Pro: 2780 W y 2560 W). Antes de cambiar un valor, verificar la fuente más reciente y anotar cuál se usó.
- Si una moneda no tiene datos, el equipo se omite (es el comportamiento actual). Para mostrar "sin datos" en lugar de omitir, hay que cambiar el backend y el frontend (`MinerRanking.jsx`, que hoy corta en 10 filas con `TOP`).
- Cálculos: ASIC = tasa de hash × ingresos por hash (Coin Metrics, media de 7 días). Placas = tasa de hash × recompensa por hash de la red × precio. La ganancia se calcula en el frontend restando electricidad (`consumo × 24 × costo`).

## Pendiente

- Catálogo completo de ASIC y placas compatibles con PRL, ZANO y CFX. Las listas actuales son parciales (23 ASIC y 21 placas). Hace falta una fuente estructurada, verificada y con fecha.
