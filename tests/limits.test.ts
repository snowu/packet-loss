import { expect, test } from 'vitest'
import { leap, limits } from './lab'

test('docs/LIMITS.md says what the game does (npm run limits writes it afresh)', { timeout: 100000 }, async () => {
  await expect(limits()).toMatchFileSnapshot('../docs/LIMITS.md')
})

test('no holes: between the soonest press that makes a leap and the latest, every press makes it', { timeout: 60000 }, () => {
  const holes: string[] = []
  for (const [v, from] of [[6.2, 'run'], [8, 'run'], [10, 'run'], [11.6, 'run'], [12.6, 'slide'], [14.5, 'slide']] as const) for (const rise of [1, 0, -2, -4]) for (let gap = v * 0.7; gap < v * 1.5; gap += 0.7) {
    let line = ''; for (let k = 50; k >= -16; k--) line += leap(gap, rise, v, k, from) ? 'x' : '.'
    if (/x\.+x/.test(line)) holes.push(`${v} m/s, ${gap.toFixed(1)} m, ${rise} up: ${line}`)
  }
  expect(holes).toEqual([])
})
