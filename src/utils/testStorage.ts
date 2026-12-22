/** A stand-in for localStorage in tests; `limit` (characters) makes it fail like a full one */
export function fakeStorage(limit = Infinity): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => {
      let used = v.length
      for (const [key, value] of map) if (key !== k) used += value.length
      if (used > limit) throw new DOMException('full', 'QuotaExceededError')
      map.set(k, v)
    },
  }
}
