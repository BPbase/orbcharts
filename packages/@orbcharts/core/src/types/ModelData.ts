export type ModelType = 'series' | 'grid' | 'multivariate' | 'graph' | 'tree'

export interface ModelDatumBase {
  id: string
  index: number // 在同類別中的索引
  modelType: ModelType
  name: string // 原始資料的 name 欄位
  data: any // 原始資料的 data 欄位
  value: number | null // 經過 aggregate 後的數值
  color: string // 經過色彩對應後的顏色（hex）
  // rawData: RawDatum // 原始資料
}

/** encoding.value.fold 展開後，該筆資料對應的展開項目 */
export interface ModelDatumFold {
  /** fold 項目的 name */
  name: string
  /** fold 項目的 from，也就是數值的來源欄位 */
  from: string
  /** 展開前的 series。未設定 series 或 series.ignore 為 true 時為空字串 */
  series: string
}

export interface ModelDatumSeries extends ModelDatumBase {
  /** True when core supplied the ID because the source row omitted it. */
  idGenerated?: boolean
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
  /** encoding.category.type 為 'time' 時，類別解析後的時間（epoch 毫秒）；無法解析或類別不是時間時為 null */
  categoryTime?: number | null
  /** 使用 encoding.value.fold 時，該筆資料由哪個展開項目產生；未使用 fold 時不會有此欄位 */
  fold?: ModelDatumFold
}

export interface ModelDatumGrid extends ModelDatumBase {
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
  /** encoding.category.type 為 'time' 時，類別解析後的時間（epoch 毫秒）；無法解析或類別不是時間時為 null */
  categoryTime?: number | null
  /** 使用 encoding.value.fold 時，該筆資料由哪個展開項目產生；未使用 fold 時不會有此欄位 */
  fold?: ModelDatumFold
}

export interface ModelDatumMultivariate extends ModelDatumBase {
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
  /** encoding.category.type 為 'time' 時，類別解析後的時間（epoch 毫秒）；無法解析或類別不是時間時為 null */
  categoryTime?: number | null
  multivariate: Array<{
    index: number // 維度
    name: string // multivariate 的 label
    value: number | null
  }>
}

export interface ModelDatumGraphNode extends ModelDatumBase {
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
}

export interface ModelDatumGraphEdge extends ModelDatumBase {
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
  source: string // 來源節點名稱
  sourceIndex: number // 來源節點在所有節點中的索引
  target: string // 目標節點名稱
  targetIndex: number // 目標節點在所有節點中的索引
}

export interface ModelDatumTree extends ModelDatumBase {
  parent: string | null // 父節點名稱
  parentIndex: number | null // 父節點在所有節點中的索引
  depth: number // 節點深度（根節點為 0）
  seq: number // 同一層級中的順序
  children: ModelDatumTree[] // 子節點
  series: string
  seriesIndex: number
  category: string
  categoryIndex: number
}

export type ModelDatum<T extends ModelType> = T extends 'series' ? ModelDatumSeries
  : T extends 'grid' ? ModelDatumGrid
  : T extends 'multivariate' ? ModelDatumMultivariate
  : T extends 'graph' ? ModelDatumGraphNode
  : T extends 'tree' ? ModelDatumTree
  : unknown

export type ModelDataSeries = ModelDatum<'series'>[][]

export type ModelDataGrid = ModelDatum<'grid'>[][]

export type ModelDataMultivariate = ModelDatum<'multivariate'>[][]

export interface ModelDataGraph {
  nodes: ModelDatumGraphNode[]
  edges: ModelDatumGraphEdge[]
}

export type ModelDataTree = ModelDatum<'tree'>

export type ModelData<T extends ModelType = ModelType> = T extends 'series' ? ModelDataSeries
  : T extends 'grid' ? ModelDataGrid
  : T extends 'multivariate' ? ModelDataMultivariate
  : T extends 'graph' ? ModelDataGraph
  : T extends 'tree' ? ModelDataTree
  : unknown