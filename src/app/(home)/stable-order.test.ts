import { describe, expect, it } from 'vitest'
import { inStableOrder } from './stable-order'

const key = (item: { id: string }) => item.id
const items = (...ids: string[]) => ids.map((id) => ({ id }))

describe('inStableOrder', () => {
  it('keeps the first order when the server moves an item to the top', () => {
    expect(inStableOrder(items('b', 'a', 'c'), key, ['a', 'b', 'c'])).toEqual(items('a', 'b', 'c'))
  })

  it('drops items that are gone', () => {
    expect(inStableOrder(items('c', 'a'), key, ['a', 'b', 'c'])).toEqual(items('a', 'c'))
  })

  it('puts new items last', () => {
    expect(inStableOrder(items('d', 'b', 'a'), key, ['a', 'b'])).toEqual(items('a', 'b', 'd'))
  })
})
