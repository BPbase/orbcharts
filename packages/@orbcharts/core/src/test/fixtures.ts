import type { Encoding, Theme } from '../types'
import { DEFAULT_DATA_ENCODING } from '../chart/defaults'

// 測試用色盤：顏色可直接對應索引，方便斷言
export const testTheme: Theme = {
  colorScheme: 'light',
  colors: {
    light: {
      data: ['#000000', '#111111', '#222222', '#333333', '#444444', '#555555'],
      primary: '#000000',
      secondary: '#666666',
      sequential: ['#fff', '#000'],
      diverging: ['#f00', '#fff', '#00f'],
      trendColors: { red: 'red', green: 'green' },
      dataContrast: ['#ffffff', '#000000'],
      background: '#ffffff'
    },
    dark: {
      data: ['#ffffff', '#eeeeee', '#dddddd', '#cccccc', '#bbbbbb', '#aaaaaa'],
      primary: '#ffffff',
      secondary: '#999999',
      sequential: ['#fff', '#000'],
      diverging: ['#f00', '#fff', '#00f'],
      trendColors: { red: 'red', green: 'green' },
      dataContrast: ['#000000', '#ffffff'],
      background: '#000000'
    }
  },
  fontSize: 12
}

// 以預設 encoding 為基礎，覆寫指定欄位
export function createEncoding (patch: Partial<Encoding> = {}): Encoding {
  return {
    ...DEFAULT_DATA_ENCODING,
    ...patch
  }
}
