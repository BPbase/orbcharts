import type { ExampleData, ExampleDataKey } from '../types'
import { gridData } from './grid'
import { partitionData } from './partition'
import { scatterData } from './scatter'
import { networkData } from './network'
import { treeData } from './tree'
import { racingData } from './racing'
import { rankedData } from './ranked'
import { categoricalData } from './categorical'
import { rangeData } from './range'
import { wideData } from './wide'
import { panelData } from './panel'
import { profitLossData, groupedStackData, populationData } from './gridStack'

/** 共用資料總表 — ExampleSpec.dataKey 由此解析 */
export const exampleDataMap: Record<ExampleDataKey, ExampleData> = {
  gridData,
  partitionData,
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
}

export {
  gridData,
  partitionData,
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
}
