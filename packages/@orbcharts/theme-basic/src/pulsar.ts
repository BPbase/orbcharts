import { makePreset } from './makePreset.js'

/** Pulsar · 脈衝星 */
export const pulsar = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#5145EB', '#FF8742', '#11BED4', '#DB4E9B', '#F0C542',
      '#6386CF', '#803F27', '#197D53', '#7B1483', '#DCA3CC',
      '#D21521', '#AC7F27', '#195482', '#18CD84', '#B141F8',
      '#81A407', '#BD6264', '#5720B3', '#900E4A', '#88AEF7',
    ],
  },
  dark: {
    data: [
      '#8674FF', '#FF912E', '#00DCFB', '#F451AC', '#FFCE47',
      '#678ADE', '#AA4828', '#15AC6E', '#B803C7', '#E8A7D7',
      '#FB1224', '#AA8C26', '#1368AE', '#09F297', '#D37EFD',
      '#A7D203', '#D36A6D', '#8534F1', '#CD0364', '#A5BEFE',
    ],
    background: '#100E27',
  }
})
