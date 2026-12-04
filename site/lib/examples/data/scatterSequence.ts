/** 同一組區域觀測可依年份逐幀播放，也可將各區域的歷年位置連成軌跡。 */
export const regionalHistory = [
  { series: 'Coast', observations: [[41, 58, 7], [49, 62, 8], [56, 60, 8], [53, 72, 9], [65, 76, 10]] },
  { series: 'Highlands', observations: [[18, 39, 12], [24, 45, 12], [22, 52, 13], [33, 50, 14], [40, 56, 15]] },
  { series: 'Plains', observations: [[50, 24, 19], [56, 34, 20], [65, 33, 20], [61, 44, 22], [72, 47, 23]] }
].flatMap(({ series, observations }) => observations.map(([income, health, population], i) => ({
  series, year: 2019 + i, name: series + ' ' + (2019 + i), income, health, population
})))

export const regionalEncoding = {
  multivariate: ['income', 'health', 'population', 'year'].map(from => ({ from, name: from }))
}
