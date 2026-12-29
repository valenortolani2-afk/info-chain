export const priceFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 6,
})

export const compactFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
})

export const numberFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

const centsFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

const smallPriceFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 5,
})

// Centavos para precios normales; más decimales para monedas de pocos dólares.
export function formatPrice(value) {
  return (Math.abs(value) >= 10 ? centsFormat : smallPriceFormat).format(value)
}

/** Datos básicos de una moneda para mostrar su página mientras carga el resto. */
export function coinPreview(coin) {
  return {
    image: coin.large ?? coin.image,
    name: coin.name,
    symbol: coin.symbol,
    rank: coin.market_cap_rank,
  }
}
