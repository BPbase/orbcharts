function seriesRows(series: string, categories: string[], values: number[]) {
  return categories.map((category, i) => ({ series, category, value: values[i] }))
}

export const cashBridge = seriesRows('Cash', ['Opening', 'Sales', 'Payroll', 'Rent', 'Closing'], [45, 32, -18, -9, 50])
export const defectCounts = [
  { category: 'Seal', value: 48 }, { category: 'Label', value: 26 }, { category: 'Dent', value: 15 },
  { category: 'Finish', value: 8 }, { category: 'Other', value: 3 }
]

const channels = ['Direct', 'Retail', 'Partner', 'Online']
export const channelChange = [
  ...seriesRows('2025', channels, [38, 62, 48, 55]),
  ...seriesRows('2026', channels, [56, 51, 72, 82])
]

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']
export const trafficMix = [
  ...seriesRows('Search', months, [26, 33, 49, 41, 29, 25, 37, 52]),
  ...seriesRows('Direct', months, [31, 42, 38, 25, 34, 48, 55, 40]),
  ...seriesRows('Referral', months, [18, 12, 17, 30, 38, 27, 17, 21])
]

const questions = ['Delivery', 'Quality', 'Support', 'Value']
export const surveyScores = [
  ...seriesRows('Disagree', questions, [19, 14, 24, 18]),
  ...seriesRows('Strongly disagree', questions, [11, 6, 14, 8]),
  ...seriesRows('Neutral', questions, [20, 14, 18, 24]),
  ...seriesRows('Agree', questions, [32, 36, 29, 31]),
  ...seriesRows('Strongly agree', questions, [18, 30, 15, 19])
]

export const channelRevenue = [
  ...seriesRows('Hardware', channels, [42, 67, 18, 38]),
  ...seriesRows('Software', channels, [76, 22, 31, 52]),
  ...seriesRows('Services', channels, [52, 11, 42, 16])
]
