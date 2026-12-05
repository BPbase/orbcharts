import { makePreset } from './makePreset.js'

/** Harbor · 港灣 */
export const harbor = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#256883', '#CC6939', '#419B9A', '#E9B744', '#866698',
      '#83915D', '#A71E36', '#183567', '#544628', '#B9A3BD',
      '#97C204', '#66456D', '#27C0A1', '#4E6A44', '#F2966D',
      '#C15066', '#8F4D2F', '#887314', '#234D58', '#234AB3',
    ],
  },
  dark: {
    data: [
      '#59A7C1', '#DA8053', '#58B3AC', '#F5C65B', '#AC88B5',
      '#9FAC7D', '#DA1D3E', '#3D70BA', '#876F3B', '#D2BCD2',
      '#C0F604', '#9F5DA0', '#78D7C0', '#6C955E', '#FBA57F',
      '#CF677C', '#BE6034', '#C4A412', '#3B7D87', '#6D8CD4',
    ],
    background: '#10232B',
  }
})
