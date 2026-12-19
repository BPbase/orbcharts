import type { ModelType, RenderDatumGraphEdge } from '@orbcharts/core'
import type {
  ModelDatumBase,
  ModelDatumSeries,
  ModelDatumGrid,
  ModelDatumMultivariate,
  ModelDatumGraphNode,
  ModelDatumGraphEdge,
  ModelDatumTree,
  RenderDatum,
} from '@orbcharts/core'


export interface ComputedDatumSeries extends RenderDatum<'series'> {
  visible: boolean
  seq: number
}

export interface ComputedDatumGrid extends RenderDatum<'grid'> {
  panelBy?: 'series' | 'category'
  visible: boolean
}

export interface ComputedDatumMultivariate extends RenderDatum<'multivariate'> {
  panelBy?: 'series' | 'category'
  visible: boolean
}

export interface ComputedDatumGraphNode extends RenderDatum<'graph'> {
  visible: boolean
}

export interface ComputedDatumGraphEdge extends RenderDatumGraphEdge {
  visible: boolean
}

export interface ComputedDatumTree extends RenderDatum<'tree'> {
  visible: boolean
  children: ComputedDatumTree[]
}

export type ComputedDatum<T extends ModelType> = T extends 'series' ? ComputedDatumSeries
  : T extends 'grid' ? ComputedDatumGrid
  : T extends 'multivariate' ? ComputedDatumMultivariate
  : T extends 'graph' ? ComputedDatumGraphNode
  : T extends 'tree' ? ComputedDatumTree
  : unknown

export type ComputedData<T extends ModelType> = T extends 'series' ? ComputedDatumSeries[]
  : T extends 'grid' ? ComputedDatumGrid[][]
  : T extends 'multivariate' ? ComputedDatumMultivariate[][]
  : T extends 'graph' ? {
      nodes: ComputedDatumGraphNode[]
      edges: ComputedDatumGraphEdge[]
    }
  : T extends 'tree' ? ComputedDatumTree
  : unknown