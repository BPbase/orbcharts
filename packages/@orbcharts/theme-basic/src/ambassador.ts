import { makePreset } from './makePreset.js'

/** Ambassador · 星際來使 */
export const ambassador = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#167C70', '#F2A16C', '#8975C7', '#65B9BD', '#C86378',
      '#79895D', '#75275C', '#463DBF', '#374833', '#B7151D',
      '#C8AED1', '#B4A920', '#15527B', '#F1560F', '#9642B7',
      '#774936', '#0ECD88', '#6A5186', '#C43694', '#0F6C34',
    ],
  },
  dark: {
    data: [
      '#38B39C', '#FFC087', '#AC95E8', '#72C1C4', '#E48B9D',
      '#A2AD7B', '#CC2B96', '#6B5CEB', '#5D774E', '#F91912',
      '#DCBEE4', '#EAEB27', '#3789B3', '#FC873B', '#C460E5',
      '#BF6A46', '#4EDA9E', '#956CBC', '#E75FB8', '#2A984E',
    ],
    background: '#122420',
  }
})
