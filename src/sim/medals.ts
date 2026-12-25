/** Seconds for gold, silver and bronze. Silver suits a clean run of the plain way; gold on the towers needs shortcuts. */
export const MEDALS: Record<string, [number, number, number]> = { one: [55, 60, 75], two: [40, 48, 65], three: [30, 36, 52] }
const NAMES = ['Gold', 'Silver', 'Bronze']
export function medal(course: string, time: number) {
  const i = time ? MEDALS[course].findIndex((t) => time <= t) : -1
  return { name: i < 0 ? '' : NAMES[i], next: i === 0 ? null : { name: NAMES[i < 0 ? 2 : i - 1], time: MEDALS[course][i < 0 ? 2 : i - 1] } }
}
