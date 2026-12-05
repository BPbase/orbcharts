import { makePreset } from './makePreset.js'

/** Apogee · 遠地點 */
export const apogee = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#203C66', '#D4A446', '#7696A6', '#347F89', '#AA644C',
      '#B9C7CA', '#83303E', '#646723', '#4D402E', '#D18C8A',
      '#1C5F4C', '#4A5476', '#4CCBAD', '#E47032', '#A2BC3E',
      '#BA371D', '#9F4960', '#90501A', '#278C63', '#7B8E2F',
    ],
  },
  dark: {
    data: [
      '#6991BD', '#E5B34E', '#93ABBA', '#51A4AD', '#C48973',
      '#D3DBDB', '#BF4054', '#949A28', '#7F6949', '#E0AEAB',
      '#368C73', '#626C9E', '#7DCDB9', '#F67C39', '#B5D146',
      '#EB3611', '#BF6C81', '#C36413', '#43B283', '#9BB72D',
    ],
    background: '#131D26',
  }
})
