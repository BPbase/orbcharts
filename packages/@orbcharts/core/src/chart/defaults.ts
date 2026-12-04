import type { Encoding, Theme, SizeConfig } from '../types'

// export const DEFAULT_CHART_WIDTH = 800

// export const DEFAULT_CHART_HEIGHT = 500

export const DEFAULT_SIZE_CONFIG: SizeConfig = {
  width: 'auto',
  height: 'auto',
  resizeDebounce: 50
}

export const DEFAULT_DATA_ENCODING: Encoding = {
  dataset: {
    from: 'dataset',
    sort: 'original',
    ignore: false
  },
  series: {
    from: 'series',
    sort: 'original',
    ignore: false
  },
  category: {
    from: 'category',
    sort: 'original',
    ignore: false,
    type: 'text'
  },
  value: {
    from: 'value',
    sort: 'original',
    aggregate: 'none',
    fold: 'none'
  },
  multivariate: [
    { from: 'x', name: 'x' },
    { from: 'y', name: 'y' },
    { from: 'z', name: 'z' },
  ],
  color: {
    by: 'series',
    scale: 'sequential',
    domain: 'auto',
    midpoint: 0,
    dimension: 'auto',
    assign: 'auto'
  }
}

export const DEFAULT_THEME: Theme = {
  // colorScheme: 'light',
  // colors: {
  //   light: {
  //     data: ['#5B8FF9', '#61DDAA', '#65789B', '#F6BD16', '#7262FD', '#78D3F8', '#9661BC', '#F6903D', '#008685', '#F08BB4'],
  //     primary: '#000000',
  //     secondary: '#595959',
  //     dataContrast: ['#FF4D4F', '#FAAD14', '#52C41A', '#1890FF', '#722ED1', '#EB2F96', '#13C2C2', '#FA541C', '#2F54EB', '#A0D911'],
  //     background: '#FFFFFF'
  //   },
  //   dark: {
  //     data: ['#5B8FF9', '#61DDAA', '#65789B', '#F6BD16', '#7262FD', '#78D3F8', '#9661BC', '#F6903D', '#008685', '#F08BB4'],
  //     primary: '#FFFFFF',
  //     secondary: '#BFBFBF',
  //     dataContrast: ['#FF4D4F', '#FAAD14', '#52C41A', '#1890FF', '#722ED1', '#EB2F96', '#13C2C2', '#FA541C', '#2F54EB', '#A0D911'],
  //     background: '#1F1F1F'
  //   }
  // },
  // fontSize: '12px'
  colorScheme: 'light',
  colors: {
    light: {
      data: [
        // "#0088FF",
        // "#FF3232",
        // "#38BEA8",
        // "#6F3BD5",
        // "#314285",
        // "#42C724",
        // "#D52580",
        // "#F4721B",
        // "#D117EA",
        // "#7E7D7D"
        '#4E79A7', // blue
        '#F28E2B', // orange
        '#E15759', // red
        '#76B7B2', // teal
        '#59A14F', // green
        '#EDC948', // yellow (已調過不刺眼)
        '#B07AA1', // purple
        '#FF9DA7', // pink
        '#9C755F', // brown
        '#BAB0AC', // gray
        // 11 ~ 20（INF-7 新增，與上方 10 色的 OKLab 色差相當）
        '#28744A', // deep green
        '#7F99EF', // periwinkle
        '#834D7E', // plum
        '#9C470D', // rust
        '#B79C51', // khaki
        '#5957AA', // indigo
        '#4999C3', // sky
        '#239382', // jade
        '#888500', // olive
        '#C68E85', // rosy brown
      ],
      primary: '#000000',
      secondary: '#e0e0e0',
      dataContrast: ['#ffffff', '#000000'],
      background: '#FFFFFF',
      // 連續色階：淺藍 → 分類色的藍 → 深藍
      sequential: ['#DCE9F5', '#4E79A7', '#1E3A5F'],
      // 發散色階：分類色的紅 → 淺灰 → 分類色的藍
      diverging: ['#E15759', '#F2F2F2', '#4E79A7']
      // positive / negative 未設定時依 trendColor 取預設值（見 utils/colorScale.ts）
    },
    dark: {
      data: [
        // "#4BABFF",
        // "#FF6C6C",
        // "#7DD3C4",
        // "#8E6BC9",
        // "#5366AC",
        // "#86DC72",
        // "#FF72BB",
        // "#F9B052",
        // "#EF76FF",
        // "#C4C4C4"
        '#7EA6E0', // blue (亮化)
        '#FFB86B', // orange
        '#FF7A7A', // red
        '#6ED0CC', // teal
        '#7ED97A', // green
        '#FFE06E', // yellow
        '#D4A5D8', // purple
        '#FFB3BA', // pink
        '#C89F7A', // brown
        '#D3D3D3', // gray
        // 11 ~ 20（INF-7 新增，與淺色版的色相對應）
        '#239E60', // deep green
        '#7E74E1', // periwinkle
        '#C25AA5', // plum
        '#CF6305', // rust
        '#C1B508', // khaki
        '#A588F7', // indigo
        '#1892C1', // sky
        '#79A394', // jade
        '#8FA348', // olive
        '#BE8171', // rosy brown
      ],
      primary: '#FFFFFF',
      secondary: '#e0e0e0',
      dataContrast: ['#ffffff', '#000000'],
      background: '#000000',
      sequential: ['#1F2D3D', '#7EA6E0', '#D6E6FA'],
      diverging: ['#FF7A7A', '#3A3A3A', '#7EA6E0']
    }
  },
  fontSize: '0.875rem',
  trendColor: 'auto'
}