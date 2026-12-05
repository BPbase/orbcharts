import type {
  DeepPartial,
  Size,
  ChartEntity,
  ChartContext,
  PartialChartOptions,
  Encoding,
  PluginEntity,
  RawData,
  Theme,
  ThemePreset,
  SizeConfig
} from './types'
import { createChart } from './chart/createChart'

export class OrbCharts implements ChartEntity {
  resize: (sizeConfig: SizeConfig) => void
  setData: (data: RawData) => void
  // setEncoding: (partial: DeepPartial<Encoding>) => void
  updateEncoding: (patch: DeepPartial<Encoding>) => void
  forceReplaceEncoding: (full: Encoding) => void
  getEncoding: () => Readonly<Encoding>
  setPlugins: (plugins: PluginEntity<any, any, any>[]) => void
  addPlugin: (plugin: PluginEntity<any, any, any>) => void
  removePlugin: (id: string) => void
  // setTheme: (theme: Theme) => void
  updateTheme: (patch: DeepPartial<Theme>) => void
  forceReplaceTheme: (full: ThemePreset) => void
  getTheme: () => Readonly<Theme>
  updateLocale: (locale: 'auto' | string) => void
  getLocale: () => string
  destroy: () => void;
  context: ChartContext<unknown>

  constructor(element: HTMLElement | Element, options: PartialChartOptions) {
    return createChart(element, options)
  }
}