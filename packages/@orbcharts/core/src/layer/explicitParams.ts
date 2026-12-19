import type { DeepPartial } from '../types'
import { deepOverwrite, isPlainObject } from '../utils/commonUtils'

// The merged object is also the snapshot emitted by layerParams$. Keep provenance
// off the public object (including frozen values) and release it with the snapshot.
const sources = new WeakMap<object, object>()

/**
 * Read the fields explicitly supplied for one Layer from its layerParams$ value
 * or getParams()[layerName]. Extract before copying or serializing. Plain objects
 * without provenance are treated as fully explicit.
 */
export function getExplicitLayerParams<T extends object>(params: T): DeepPartial<T> {
  return (sources.get(params) ?? params) as DeepPartial<T>
}

export function initialLayerParams<T extends object>(defaults: T): T {
  const initial = { ...defaults }
  sources.set(initial, {})
  return initial
}

type Fields = Record<string, unknown>

// Follow deepOverwrite's schema and array replacement semantics. In particular,
// an explicit false or zero must survive even when equal to the default.
function collect(full: Fields, previous: Fields, patch: Fields): Fields {
  const result = { ...previous }
  for (const key of Object.keys(patch)) {
    if (!Object.prototype.hasOwnProperty.call(full, key)) continue
    const value = full[key]
    result[key] = isPlainObject(value) && isPlainObject(patch[key])
      ? collect(value as Fields, isPlainObject(previous[key]) ? previous[key] as Fields : {}, patch[key] as Fields)
      : value
  }
  return result
}

export function mergeLayerParams<T extends Fields>(current: T, patch: DeepPartial<T>): T {
  const input = isPlainObject(patch) ? patch : {}
  const full = deepOverwrite(current, input)
  const explicit = sources.get(input) ?? collect(full, getExplicitLayerParams(current), input)
  sources.set(full, explicit)
  return full
}
