import type {
  DeepPartial,
  Size,
  ChartEntity,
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
  declare resize: (sizeConfig: SizeConfig) => void
  declare setData: (data: RawData) => void
  // setEncoding: (partial: DeepPartial<Encoding>) => void
  declare updateEncoding: (patch: DeepPartial<Encoding>) => void
  declare forceReplaceEncoding: (full: Encoding) => void
  declare getEncoding: () => Readonly<Encoding>
  declare setPlugins: (plugins: PluginEntity<any, any, any>[]) => void
  declare addPlugin: (plugin: PluginEntity<any, any, any>) => void
  declare removePlugin: (id: string) => void
  // setTheme: (theme: Theme) => void
  declare updateTheme: (patch: DeepPartial<Theme>) => void
  declare forceReplaceTheme: (full: ThemePreset) => void
  declare getTheme: () => Readonly<Theme>
  declare updateLocale: (locale: 'auto' | string) => void
  declare getLocale: () => string
  declare destroy: () => void;
  declare context: ChartEntity['context']

  constructor(element: HTMLElement | Element, options: PartialChartOptions) {
    return createChart(element, options)
  }
}