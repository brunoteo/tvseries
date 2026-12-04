/**
 * Puts `items` in the order their keys had in `order`; keys not seen before go
 * last, in their own order. Keeps rows from moving under the user's finger.
 */
export function inStableOrder<T>(items: T[], keyOf: (item: T) => string, order: string[]): T[] {
  const position = new Map(order.map((key, index) => [key, index]))
  const known = items.filter((item) => position.has(keyOf(item)))
  const added = items.filter((item) => !position.has(keyOf(item)))
  known.sort((a, b) => position.get(keyOf(a))! - position.get(keyOf(b))!)
  return [...known, ...added]
}
