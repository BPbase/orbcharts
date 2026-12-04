/** 兩群二維量測值；使用固定序列，讓卡片與遊樂場每次顯示相同的樣本。 */
function densitySamples () {
  let seed = 97
  function uniform () {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return (seed + 1) / 4294967297
  }
  return Array.from({ length: 480 }, (_, i) => {
    const first = i < 320
    const r = Math.sqrt(-2 * Math.log(uniform()))
    const theta = uniform() * 2 * Math.PI
    const dx = r * Math.cos(theta)
    const dy = r * Math.sin(theta)
    return {
      name: String(i + 1), series: first ? 'A' : 'B',
      x: Math.round((first ? 35 : 68) + dx * 9),
      y: Math.round((first ? 38 : 61) + dx * 4 + dy * 7)
    }
  })
}

export const densityData = densitySamples()
