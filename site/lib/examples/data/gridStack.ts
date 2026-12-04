import type { ExampleDatum } from '../types'

/**
 * GridPlot 正負值、分組堆疊、人口金字塔範例的資料（T-GRID-1）
 * series 名稱不含空格（漸層的 id 會使用 series 名稱）
 */

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 正負值長條圖：每月收入（正值）與支出（負值），單位：千美元 */
export const profitLossData: ExampleDatum[] = [
  ...[420, 380, 460, 510, 490, 560, 610, 580, 530, 600, 650, 720]
    .map((value, i) => ({ series: 'Income', category: months[i], value })),
  ...[-310, -350, -330, -380, -420, -400, -450, -470, -440, -430, -480, -520]
    .map((value, i) => ({ series: 'Expense', category: months[i], value })),
]

const quarters = ['2024Q1', '2024Q2', '2024Q3', '2024Q4', '2025Q1', '2025Q2']

/** 分組堆疊長條圖：兩個地區各自堆疊線上與門市營收（stackGroups 依地區分組），單位：千美元 */
export const groupedStackData: ExampleDatum[] = [
  ...[620, 680, 720, 790, 760, 840].map((value, i) => ({ series: 'North-Online', category: quarters[i], value })),
  ...[410, 400, 430, 470, 450, 460].map((value, i) => ({ series: 'North-Retail', category: quarters[i], value })),
  ...[480, 520, 560, 610, 640, 700].map((value, i) => ({ series: 'South-Online', category: quarters[i], value })),
  ...[520, 500, 490, 530, 510, 500].map((value, i) => ({ series: 'South-Retail', category: quarters[i], value })),
]

const ageGroups = ['80+', '70-79', '60-69', '50-59', '40-49', '30-39', '20-29', '10-19', '0-9']

/** 人口金字塔：各年齡層男女人口（千人）；類別由高齡到低齡，橫向排列時低齡在下 */
export const populationData: ExampleDatum[] = [
  ...[260, 640, 1480, 1830, 1920, 1790, 1530, 1210, 980].map((value, i) => ({ series: 'Male', category: ageGroups[i], value })),
  ...[390, 760, 1560, 1870, 1930, 1760, 1460, 1130, 920].map((value, i) => ({ series: 'Female', category: ageGroups[i], value })),
]
