import type { DeepPartial, Encoding } from '@orbcharts/core'

const companies = [
  { id: 'aurora', names: ['極光遊戲', 'Aurora Games'], sector: 'games', market: 'business', capital: 18, revenue: 90, profit: 18, holdings: { pixel: 30 } },
  { id: 'pixel', names: ['像素工房', 'Pixel Works'], sector: 'games', market: 'consumer', capital: 4, revenue: 36, profit: 9, holdings: {} },
  { id: 'starport', names: ['星港互動', 'Starport'], sector: 'games', market: 'consumer', capital: 8, revenue: 54, profit: 12, holdings: {} },
  { id: 'bridge', names: ['星橋平台', 'Starbridge'], sector: 'platform', market: 'consumer', capital: 24, revenue: 108, profit: 27, holdings: { aurora: 20, starport: 35, lightbox: 15 } },
  { id: 'cloud', names: ['雲帆服務', 'Cloudsail'], sector: 'platform', market: 'business', capital: 12, revenue: 48, profit: 8, holdings: { bridge: 10 } },
  { id: 'lightbox', names: ['光盒科技', 'Lightbox'], sector: 'hardware', market: 'consumer', capital: 32, revenue: 120, profit: 10, holdings: { pixel: 12 } },
  { id: 'prism', names: ['稜鏡晶片', 'Prism Chips'], sector: 'hardware', market: 'business', capital: 20, revenue: 40, profit: 6, holdings: { lightbox: 25 } },
] as const

export function fields(locale: string) {
  return locale === 'zh'
    ? { sector: '產業', market: '主要市場', capital: '資本額', profit: '營業利益', margin: '營業利益率', revenue: '數值' }
    : { sector: 'sector', market: 'market', capital: 'capital', profit: 'profit', margin: 'margin', revenue: 'value' }
}

function buildDataset(language: 0 | 1) {
  const labels = { games: ['遊戲', 'Games'], platform: ['平台', 'Platforms'], hardware: ['硬體', 'Hardware'],
    business: ['企業客戶', 'Business'], consumer: ['消費者', 'Consumer'] }
  const f = fields(language === 0 ? 'zh' : 'en')
  const entities = companies.map(c => ({
    id: c.id, name: c.names[language], [f.sector]: labels[c.sector][language], [f.market]: labels[c.market][language],
    parent: c.sector, [f.revenue]: c.revenue, [f.capital]: c.capital, [f.profit]: c.profit,
    [f.margin]: Number((100 * c.profit / c.revenue).toFixed(1)),
  }))
  const treeGroups = [
    { id: 'root', name: ['全部公司', 'All companies'][language], [f.revenue]: null },
    ...Array.from(new Set(companies.map(c => c.sector)), sector => ({
      id: sector, name: labels[sector][language], parent: 'root', [f.revenue]: null,
    })),
  ]
  const edges = companies.flatMap(c => Object.entries(c.holdings).map(([target, pct]) => ({
    source: c.id, target, name: pct + '%', [f.revenue]: pct,
  })))
  return { entities, edges, treeGroups, flat: entities, graph: [...entities, ...edges], tree: [...entities, ...treeGroups] }
}

const datasets = { zh: buildDataset(0), en: buildDataset(1) }
export function homeDemoData(locale: string) {
  return locale === 'en' ? datasets.en : datasets.zh
}

export function homeEncoding(locale: string, view?: DemoViewKey): DeepPartial<Encoding> {
  const f = fields(locale)
  const categories = ['categoricalBubble', 'radar', 'waffle', 'rose'].includes(view ?? '')
  return {
    series: { from: f.sector, ignore: categories },
    category: { from: view === 'waffle' ? f.sector : 'name' },
    value: { from: f.revenue },
    color: { by: categories ? 'category' : 'series' },
    multivariate: [{ from: f.revenue, name: 'x' }, { from: f.margin, name: 'y' }, { from: f.capital, name: 'z' }],
  }
}
const axisText = {
  zh: { company: '公司', sector: '產業', market: '主要市場', revenue: '年營收（億元）', average: '平均年營收（億元）', margin: '營業利益率（%）' },
  en: { company: 'Company', sector: 'Sector', market: 'Market', revenue: 'Revenue (NT$100m)', average: 'Mean revenue (NT$100m)', margin: 'Operating margin (%)' },
}

export function companyAxes(locale: string, category: 'company' | 'sector' | 'market' = 'company', average = false) {
  const text = axisText[locale === 'en' ? 'en' : 'zh']
  return { CategoryAxis: { title: text[category] }, ValueAxis: { title: average ? text.average : text.revenue } }
}

export function financialAxes(locale: string) {
  const text = axisText[locale === 'en' ? 'en' : 'zh']
  return { XYAxes: { xAxis: { title: text.revenue }, yAxis: { title: text.margin } } }
}

/** 輪播的視覺呈現：對應要切換的 Plugin + Layer 組合 */
export const demoViews = [
  {
    key: 'bar',
    dataset: 'flat',
    code: (locale: string) => 'new GridPlot(' + JSON.stringify({ Bar: {}, ...companyAxes(locale) }, null, 2) + ')',
  },
  {
    key: 'networkBubble',
    dataset: 'graph',
    code: "new NetworkPlot({ graphicRenderer: 'svg', ForceDirectedBubble: {} })",
  },
  {
    key: 'xyBubble',
    dataset: 'flat',
    code: (locale: string) => 'new ScatterPlot(' + JSON.stringify({ Bubble: {}, ...financialAxes(locale) }, null, 2) + ')',
  },
  {
    key: 'bubble',
    dataset: 'flat',
    code: 'new PartitionPlot({ Bubble: {} })',
  },
  {
    key: 'categoricalBubble',
    dataset: 'flat',
    code: (locale: string) => 'new GridPlot(' + JSON.stringify({ CategoryBubble: {}, ...companyAxes(locale) }, null, 2) + ')',
  },
  {
    key: 'radar',
    dataset: 'flat',
    code: (locale: string) => 'new PolarPlot(' + JSON.stringify({ Radar: {}, PolarAxis: companyAxes(locale).ValueAxis }, null, 2) + ')',
  },
  {
    key: 'waffle',
    dataset: 'flat',
    code: 'new PartitionPlot({ Waffle: {} })',
  },
  {
    key: 'rose',
    dataset: 'flat',
    code: 'new PartitionPlot({ Rose: {}, RoseLabel: {} })',
  },
  {
    key: 'treeMap',
    dataset: 'tree',
    code: 'new HierarchyPlot()',
  },
] as const

export type DemoView = (typeof demoViews)[number]
export type DemoViewKey = DemoView['key']
export type DemoDataset = DemoView['dataset']
