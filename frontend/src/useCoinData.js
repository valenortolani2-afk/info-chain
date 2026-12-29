import { useEffect, useState } from 'react'
import { getJson } from './api.js'

/** Pide los datos y los actualiza solo cada refreshMs. */
export function useCoinData(url, refreshMs) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    let timer

    async function load() {
      try {
        const result = await getJson(url, refreshMs - 1000)
        if (!active) return
        setData(result)
        setError(null)
        timer = setTimeout(load, refreshMs)
      } catch (err) {
        if (!active) return
        setError(`No se pudieron cargar los precios (${err.message}). Reintentando...`)
        timer = setTimeout(load, err.retryMs ?? 10000)
      }
    }

    load()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [url, refreshMs])

  return { data, error }
}
