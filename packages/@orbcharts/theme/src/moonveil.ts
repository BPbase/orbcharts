import { makePreset } from './makePreset.js'

/** Moonveil · 月暈 */
export const moonveil = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#484389', '#AD83C7', '#EAC991', '#6584AD', '#C57594',
      '#8580A3', '#9A353E', '#9F3998', '#B7A03D', '#2E354C',
      '#EB4826', '#355C67', '#7DB8BD', '#76436A', '#965F5B',
      '#C2447B', '#DBA3AD', '#B558BB', '#D67C18', '#75419F',
    ],
  },
  dark: {
    data: [
      '#918AC9', '#C6A8DB', '#F1DABB', '#91AACC', '#D99AB1',
      '#B3AEC6', '#CB4E56', '#CA59C5', '#CDB66E', '#626EA4',
      '#EE7564', '#4C97AD', '#A6D4D8', '#AA5D96', '#B68580',
      '#D7709B', '#E7BBC2', '#CB84D2', '#E8964D', '#9764C6',
    ],
    background: '#202035',
  }
})
