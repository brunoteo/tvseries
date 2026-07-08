import { describe, it, expect } from 'vitest'
import { runWithConcurrency } from './run-with-concurrency'

describe('runWithConcurrency', () => {
  it('processes every item exactly once', async () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    const processed: number[] = []

    await runWithConcurrency(items, 3, async (item) => {
      processed.push(item)
    })

    expect(processed.sort((a, b) => a - b)).toEqual(items)
  })

  it('never runs more than the given limit concurrently', async () => {
    const items = Array.from({ length: 20 }, (_, i) => i)
    let active = 0
    let maxActive = 0

    await runWithConcurrency(items, 4, async () => {
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active -= 1
    })

    expect(maxActive).toBeLessThanOrEqual(4)
  })

  it('does not abort the batch when an item throws', async () => {
    const items = [1, 2, 3, 4, 5]
    const processed: number[] = []

    await expect(
      runWithConcurrency(items, 2, async (item) => {
        if (item === 3) {
          throw new Error('boom')
        }
        processed.push(item)
      }),
    ).resolves.toBeUndefined()

    expect(processed.sort((a, b) => a - b)).toEqual([1, 2, 4, 5])
  })
})
