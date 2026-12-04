import type { ExampleDatum } from '../types'

export const weeklyOrders: ExampleDatum[] = [74, 83, 69, 105, 98, 117, 92].map((value, i) => ({
  series: 'Orders', category: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i], value
}))

export const slopeData: ExampleDatum[] = [
  ['Direct', 38, 56], ['Search', 54, 55], ['Referral', 63, 42], ['Social', 32, 54]
].flatMap(([series, before, after]) => [
  { series, category: '2024', value: before }, { series, category: '2025', value: after }
])

export const sprintData: ExampleDatum[] = [40, 39, 32, 32, 24, 21, null, null, null].map((actual, i) => ({
  date: '2026-03-' + String(2 + i).padStart(2, '0'), actual, ideal: 40 - 5 * i
}))

export const goalData: ExampleDatum[] = [
  { item: 'Online', value: 83, target: 90 }, { item: 'Retail', value: 76, target: 70 },
  { item: 'Wholesale', value: 65, target: 80 }, { item: 'Partner', value: 91, target: 85 }
]
