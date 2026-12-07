import type { ExampleData, ExampleDataKey } from '../types'
import { gridData, companyRevenue } from './grid'
import { partitionData, groupedPieData, categoryPieData, funnelData, progressData, gaugeData, ringData } from './partition'
import { scatterData } from './scatter'
import { networkData } from './network'
import { treeData } from './tree'
import { racingData } from './racing'
import { rankedData } from './ranked'
import { categoricalData } from './categorical'
import { rangeData, temperatureData } from './range'
import { wideData } from './wide'
import { panelData, stockData } from './panel'
import { profitLossData, groupedStackData, populationData } from './gridStack'
import { wordCloudData } from './wordcloud'
import { weeklyOrders, slopeData, sprintData, goalData } from './gridAnnotations'
import { punchCardData, calendarData } from './matrix'
import { distributionData } from './distribution'
import { setData } from './set'
import { bubbleGroupData, tagCloudData } from './partitionOrb'
import { densityData } from './density'
import { orbitData, radialData } from './orbit'
import { cashBridge, defectCounts, channelChange, trafficMix, surveyScores, channelRevenue } from './gridSpecial'

import { regionalHistory } from './scatterSequence'
import { timelineData, releaseEvents } from './timeline'

/** 共用資料總表 — ExampleSpec.dataKey 由此解析 */
export const exampleDataMap: Record<ExampleDataKey, ExampleData> = {
  gridData,
  companyRevenue,
  partitionData,
  groupedPieData,
  categoryPieData,
  funnelData,
  progressData,
  gaugeData,
  ringData,
  scatterData,
  networkData,
  treeData,
  racingData,
  rankedData,
  categoricalData,
  rangeData,
  wideData,
  panelData,
  profitLossData,
  groupedStackData,
  populationData,
  stockData,
  temperatureData,
  weeklyOrders,
  slopeData,
  sprintData,
  goalData,
  punchCardData,
  calendarData,
  distributionData,
  setData,
  wordCloudData,
  bubbleGroupData,
  tagCloudData,
  densityData,
  orbitData,
  radialData,
  cashBridge,
  defectCounts,
  channelChange,
  trafficMix,
  surveyScores,
  channelRevenue,
  regionalHistory,
  timelineData,
  releaseEvents,
}

export {
  gridData,
  partitionData,
  groupedPieData,
  categoryPieData,
  scatterData,
  networkData,
  treeData,
  racingData,
  rankedData,
  categoricalData,
  rangeData,
  wideData,
  panelData,
  profitLossData,
  groupedStackData,
  populationData,
  stockData,
  temperatureData,
  weeklyOrders,
  slopeData,
  sprintData,
  goalData,
  punchCardData,
  calendarData,
  distributionData,
  setData,
  wordCloudData,
  densityData,
}
