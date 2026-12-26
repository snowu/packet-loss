/** Seconds for gold, silver and bronze. Silver suits a clean run of the plain way; gold on the towers needs shortcuts. */
export const MEDALS: Record<string, [number, number, number]> = { zero: [30, 36, 52], one: [63, 69, 86], five: [26.2, 30, 42], two: [48, 59, 80], three: [36, 43, 62], seven: [42, 58, 84], eight: [45, 69, 100], six: [55, 66, 95], four: [60, 72, 105], nine: [84, 100, 180] }
const NAMES = ['Gold', 'Silver', 'Bronze']
export function medal(course: string, time: number) {
  const i = time ? MEDALS[course].findIndex((t) => time <= t) : -1
  return { name: i < 0 ? '' : NAMES[i], next: i === 0 ? null : { name: NAMES[i < 0 ? 2 : i - 1], time: MEDALS[course][i < 0 ? 2 : i - 1] } }
}
