import { makePreset } from './makePreset.js'

/** Signal · 晴電 */
export const signal = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#3969E0', '#FF8747', '#00AB96', '#BD54B9', '#E1B537',
      '#657998', '#8E270B', '#5F288D', '#1A6132', '#04CF51',
      '#D1A2D1', '#353B49', '#97811E', '#6FB9F2', '#AC3267',
      '#242CE5', '#D25C2D', '#038933', '#046080', '#71415D',
    ],
  },
  dark: {
    data: [
      '#458BFF', '#FF964C', '#00D7AC', '#EA68DA', '#F6CA43',
      '#93A5C0', '#CB3003', '#A00DF8', '#289947', '#04F54C',
      '#ECB6E6', '#5C6A8D', '#AF9E23', '#84D3FD', '#F82F75',
      '#3A54FC', '#D5703B', '#03BF37', '#069BBC', '#BC4680',
    ],
    background: '#101A26',
  }
})
