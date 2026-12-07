import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { TooltipTooltipParams, TooltipPluginParams } from './types'
import type { EventData, ModelDatumMultivariate, ModelDatumSeries } from '@orbcharts/core'

export const DEFAULT_TOOLTIP_PLUGIN_PARAMS: TooltipPluginParams = {
  styles: {
    padding: {
      top: 60,
      right: 60,
      bottom: 60,
      left: 60
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleFilter: (datum: ModelDatumSeries) => true,
  sort: null,
  datasetIndex: 0
}
DEFAULT_TOOLTIP_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_TOOLTIP_TOOLTIP_PARAMS: TooltipTooltipParams = {
  backgroundColorType: 'background',
  strokeColorType: 'primary',
  backgroundOpacity: 0.8,
  textColorType: 'primary',
  offset: [20, 5],
  padding: 10,
  renderFn: (eventData, { styles, utils, categoryData }) => {
    // 類別名稱（類別為時間時依語系顯示日期）
    const categoryText = utils.formatCategory(eventData.target).trim()
    function renderSeriesData () {
      const hasSeriesLabel = Boolean(eventData.target.series.trim()) && !eventData.target.series.startsWith('series_')
      const hasDatumLabel = Boolean(eventData.target.name.trim()) && !eventData.target.name.startsWith('series_')
      const valueText = utils.formatNumber(eventData.target.value)
      const bulletWidth = styles.textSizePx * 0.7
      const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
      const seriesSvg = hasSeriesLabel
        ? `<rect width="${bulletWidth}" height="${bulletWidth}" x="${offset}" y="${offset - 1}" rx="${bulletWidth / 2}" fill="${eventData.target.color}"></rect>
  <text x="${styles.textSizePx * 1.5}" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
    <tspan>${eventData.target.series}</tspan>
  </text>`
        : ''
      const datumLabelSvg = hasDatumLabel
        ? `<tspan>${eventData.target.name}</tspan>  `
        : ''
      const seriesLabelTextWidth = hasSeriesLabel
        ? utils.measureTextWidth(`${eventData.target.series}${valueText}`, styles.textSizePx) + styles.textSizePx * 1.5
        : 0
      const datumLabelTextWidth = hasDatumLabel
        ? utils.measureTextWidth(`${eventData.target.name}${valueText}`, styles.textSizePx)
        : 0
      const maxTextWidth = Math.max(seriesLabelTextWidth, datumLabelTextWidth)
      const lineEndX = hasDatumLabel
        ? maxTextWidth + styles.textSizePx * 1.5
        : 0
      const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
      const datumSvg = `<text font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  ${datumLabelSvg}<tspan font-weight="bold" text-anchor="${valueTextAnchor}" x="${lineEndX}">${valueText}</tspan>
</text>`

      return `${seriesSvg}
<g ${hasSeriesLabel ? `transform="translate(0, ${styles.textSizePx * 2})"` : ''}>
  ${datumSvg}
</g>`
    }
    function renderGridData () {
      const bulletWidth = styles.textSizePx * 0.7
      const offset = (styles.textSizePx / 2) - (bulletWidth / 2)

      const titleSvg = categoryText ? `<g><text dominant-baseline="hanging" font-size="${styles.textSizePx}" fill="${styles.textColor}">${categoryText}</text></g>` : ''
      const categoryLabelTextWidth = utils.measureTextWidth(categoryText, styles.textSizePx)
      const rows = categoryData.length || categoryText ? categoryData : [eventData.target]
      const listTextWidth = rows.reduce((acc, category) => {
        const text = `${category.series}${utils.formatNumber(category.value)}`
        const _maxTextWidth = utils.measureTextWidth(text, styles.textSizePx)
        return _maxTextWidth > acc ? _maxTextWidth : acc
      }, 0)
      const maxTextWidth = Math.max(categoryLabelTextWidth, listTextWidth)
      const lineEndX = maxTextWidth + styles.textSizePx * 3
      const contentSvg = rows
        .map((category, i) => {
          const y = i * styles.textSizePx * 1.5
          const isHighlight = category.id === (eventData.target && eventData.target.id)
          return `<g transform="translate(0, ${categoryText ? styles.textSizePx * 2 : 0})">
  <rect width="${bulletWidth}" height="${bulletWidth}" x="${offset}" y="${y + offset}" rx="${bulletWidth / 2}" fill="${category.color}"></rect>
  <text x="${styles.textSizePx * 1.5}" y="${y}" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
    <tspan font-weight="${isHighlight ? 'bold' : ''}">${category.series}</tspan>
    <tspan font-weight="bold" text-anchor="end" x="${lineEndX}">${utils.formatNumber(category.value)}</tspan>
  </text>
</g>`
        })
        .join('')
      return `${titleSvg}
${contentSvg}`
    }
    function renderMultivariateData () {
      const hasCategoryLabel = categoryText === '' ? false : true
      const hasDatumLabel = Boolean(eventData.target.name.trim()) && !eventData.target.name.startsWith('multiValue_')
      const bulletWidth = styles.textSizePx * 0.7
      const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
      const categorySvg = hasCategoryLabel
        ? `<rect width="${bulletWidth}" height="${bulletWidth}" x="${offset}" y="${offset - 1}" rx="${bulletWidth / 2}" fill="${eventData.target.color}"></rect>
<text x="${styles.textSizePx * 1.5}" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  <tspan>${categoryText}</tspan>
</text>`
        : ''

      const datumLabelSvg = hasDatumLabel
        ? `<text font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  <tspan>${eventData.target.name}</tspan>
</text>`
        : ''

      const maxTextWidth = (() => {
        const categoryLabelTextWidth = utils.measureTextWidth(categoryText, styles.textSizePx)
        const datumLabelTextWidth = hasDatumLabel ? utils.measureTextWidth(eventData.target.name, styles.textSizePx) : 0
        const valueDetailTextWidth = (eventData.target as ModelDatumMultivariate).multivariate.reduce((acc, detail) => {
          const text = `${detail.name}${utils.formatNumber(detail.value)}`
          const _maxTextWidth = utils.measureTextWidth(text, styles.textSizePx)
          return _maxTextWidth > acc ? _maxTextWidth : acc
        }, 0)
        return Math.max(categoryLabelTextWidth, datumLabelTextWidth, valueDetailTextWidth)
      })()

      const valueDetailSvg = (eventData.target as ModelDatumMultivariate).multivariate.map((detail, i) => {
        const y = (i * styles.textSizePx * 1.5) + (datumLabelSvg ? styles.textSizePx * 2 : 0)
        const lineEndX = maxTextWidth + styles.textSizePx * 3
        return `<text x="0" y="${y}" font-weight="bold" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  <tspan>${detail.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</tspan>
  <tspan text-anchor="end" x="${lineEndX}">${utils.formatNumber(detail.value)}</tspan>
</text>`
      }).join('')

      const datumDetailSvg = datumLabelSvg || valueDetailSvg
        ? `<g ${hasCategoryLabel ? `transform="translate(0, ${styles.textSizePx * 2})"` : ''}>
  ${datumLabelSvg}
  ${valueDetailSvg}
</g>`
        : ''

      return `${categorySvg}
${datumDetailSvg}`
    }
    function renderGraphData () {
      const hasCategoryLabel = categoryText ? true : false
      const hasDatumLabel = eventData.target.name ? true : false
      const valueText = utils.formatNumber(eventData.target.value)
      const bulletWidth = styles.textSizePx * 0.7
      const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
      const categorySvg = hasCategoryLabel
        ? `<rect width="${bulletWidth}" height="${bulletWidth}" x="${offset}" y="${offset - 1}" rx="${bulletWidth / 2}" fill="${eventData.target.color}"></rect>
<text x="${styles.textSizePx * 1.5}" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  <tspan>${categoryText}</tspan>
</text>`
        : ''
      const datumLabelSvg = hasDatumLabel
        ? `<tspan>${eventData.target.name}</tspan>  `
        : ''
      const categoryLabelTextWidth = hasCategoryLabel
        ? utils.measureTextWidth(`${categoryText}${valueText}`, styles.textSizePx) + styles.textSizePx * 1.5
        : 0
      const datumLabelTextWidth = hasDatumLabel
        ? utils.measureTextWidth(`${eventData.target.name}${valueText}`, styles.textSizePx)
        : 0
      const maxTextWidth = Math.max(categoryLabelTextWidth, datumLabelTextWidth)
      const lineEndX = hasDatumLabel
        ? maxTextWidth + styles.textSizePx * 0.5
        : 0
      const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
      const datumSvg = `<text font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  ${datumLabelSvg}<tspan font-weight="bold" text-anchor="${valueTextAnchor}" x="${lineEndX}">${valueText}</tspan>
</text>`

      return `${categorySvg}
<g ${hasCategoryLabel ? `transform="translate(0, ${styles.textSizePx * 2})"` : ''}>
  ${datumSvg}
</g>`
    }
    function renderTreeData () {
      const hasCategoryLabel = categoryText ? true : false
      const hasDatumLabel = eventData.target.name ? true : false
      const valueText = utils.formatNumber(eventData.target.value)
      const bulletWidth = styles.textSizePx * 0.7
      const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
      const categorySvg = hasCategoryLabel
        ? `<rect width="${bulletWidth}" height="${bulletWidth}" x="${offset}" y="${offset - 1}" rx="${bulletWidth / 2}" fill="${eventData.target.color}"></rect>
<text x="${styles.textSizePx * 1.5}" font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  <tspan>${categoryText}</tspan>
</text>`
        : ''
      const datumLabelSvg = hasDatumLabel
        ? `<tspan>${eventData.target.name}</tspan>  `
        : ''
      const categoryLabelTextWidth = hasCategoryLabel
        ? utils.measureTextWidth(`${categoryText}${valueText}`, styles.textSizePx) + styles.textSizePx * 1.5
        : 0
      const datumLabelTextWidth = hasDatumLabel
        ? utils.measureTextWidth(`${eventData.target.name}${valueText}`, styles.textSizePx)
        : 0
      const maxTextWidth = Math.max(categoryLabelTextWidth, datumLabelTextWidth)
      const lineEndX = hasDatumLabel
        ? maxTextWidth + styles.textSizePx * 0.5
        : 0
      const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
      const datumSvg = `<text font-size="${styles.textSizePx}" dominant-baseline="hanging" fill="${styles.textColor}">
  ${datumLabelSvg}<tspan font-weight="bold" text-anchor="${valueTextAnchor}" x="${lineEndX}">${valueText}</tspan>
</text>`

      return `${categorySvg}
<g ${hasCategoryLabel ? `transform="translate(0, ${styles.textSizePx * 2})"` : ''}>
  ${datumSvg}
</g>`
    }
    if (eventData.target.modelType === 'series') {
      return renderSeriesData()
    } else if (eventData.target.modelType === 'grid') {
      return renderGridData()
    } else if (eventData.target.modelType === 'multivariate') {
      return renderMultivariateData()
    } else if (eventData.target.modelType === 'graph') {
      return renderGraphData()
    } else if (eventData.target.modelType === 'tree') {
      return renderTreeData()
    }
    return ''
  }
}
DEFAULT_TOOLTIP_TOOLTIP_PARAMS.renderFn.toString = () => `(eventData, { styles, utils, categoryData }) => {
  // 類別名稱（類別為時間時依語系顯示日期）
  const categoryText = utils.formatCategory(eventData.target).trim()
  function renderSeriesData () {
    const hasSeriesLabel = Boolean(eventData.target.series.trim()) && !eventData.target.series.startsWith('series_')
    const hasDatumLabel = Boolean(eventData.target.name.trim()) && !eventData.target.name.startsWith('series_')
    const valueText = utils.formatNumber(eventData.target.value)
    const bulletWidth = styles.textSizePx * 0.7
    const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
    const seriesSvg = hasSeriesLabel
      ? \`<rect width="\${bulletWidth}" height="\${bulletWidth}" x="\${offset}" y="\${offset - 1}" rx="\${bulletWidth / 2}" fill="\${eventData.target.color}"></rect>
<text x="\${styles.textSizePx * 1.5}" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
  <tspan>\${eventData.target.series}</tspan>
</text>\`
      : ''
    const datumLabelSvg = hasDatumLabel
      ? \`<tspan>\${eventData.target.name}</tspan>  \`
      : ''
    const seriesLabelTextWidth = hasSeriesLabel
      ? utils.measureTextWidth(\`\${eventData.target.series}\${valueText}\`, styles.textSizePx) + styles.textSizePx * 1.5
      : 0
    const datumLabelTextWidth = hasDatumLabel
      ? utils.measureTextWidth(\`\${eventData.target.name}\${valueText}\`, styles.textSizePx)
      : 0
    const maxTextWidth = Math.max(seriesLabelTextWidth, datumLabelTextWidth)
    const lineEndX = hasDatumLabel
      ? maxTextWidth + styles.textSizePx * 1.5
      : 0
    const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
    const datumSvg = \`<text font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
\${datumLabelSvg}<tspan font-weight="bold" text-anchor="\${valueTextAnchor}" x="\${lineEndX}">\${valueText}</tspan>
</text>\`

    return \`\${seriesSvg}
<g \${hasSeriesLabel ? \`transform="translate(0, \${styles.textSizePx * 2})"\` : ''}>
\${datumSvg}
</g>\`
  }
  function renderGridData () {
    const bulletWidth = styles.textSizePx * 0.7
    const offset = (styles.textSizePx / 2) - (bulletWidth / 2)

    const titleSvg = categoryText ? \`<g><text dominant-baseline="hanging" font-size="\${styles.textSizePx}" fill="\${styles.textColor}">\${categoryText}</text></g>\` : ''
    const categoryLabelTextWidth = utils.measureTextWidth(categoryText, styles.textSizePx)
    const rows = categoryData.length || categoryText ? categoryData : [eventData.target]
    const listTextWidth = rows.reduce((acc, category) => {
      const text = \`\${category.series}\${utils.formatNumber(category.value)}\`
      const _maxTextWidth = utils.measureTextWidth(text, styles.textSizePx)
      return _maxTextWidth > acc ? _maxTextWidth : acc
    }, 0)
    const maxTextWidth = Math.max(categoryLabelTextWidth, listTextWidth)
    const lineEndX = maxTextWidth + styles.textSizePx * 3
    const contentSvg = rows
      .map((category, i) => {
        const y = i * styles.textSizePx * 1.5
        const isHighlight = category.id === (eventData.target && eventData.target.id)
        return \`<g transform="translate(0, \${categoryText ? styles.textSizePx * 2 : 0})">
<rect width="\${bulletWidth}" height="\${bulletWidth}" x="\${offset}" y="\${y + offset}" rx="\${bulletWidth / 2}" fill="\${category.color}"></rect>
<text x="\${styles.textSizePx * 1.5}" y="\${y}" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
  <tspan font-weight="\${isHighlight ? 'bold' : ''}">\${category.series}</tspan>
  <tspan font-weight="bold" text-anchor="end" x="\${lineEndX}">\${utils.formatNumber(category.value)}</tspan>
</text>
</g>\`
      })
      .join('')
    return \`\${titleSvg}
\${contentSvg}\`
  }
  function renderMultivariateData () {
    const hasCategoryLabel = categoryText === '' ? false : true
    const hasDatumLabel = Boolean(eventData.target.name.trim()) && !eventData.target.name.startsWith('multiValue_')
    const bulletWidth = styles.textSizePx * 0.7
    const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
    const categorySvg = hasCategoryLabel
      ? \`<rect width="\${bulletWidth}" height="\${bulletWidth}" x="\${offset}" y="\${offset - 1}" rx="\${bulletWidth / 2}" fill="\${eventData.target.color}"></rect>
<text x="\${styles.textSizePx * 1.5}" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
<tspan>\${categoryText}</tspan>
</text>\`
      : ''

    const datumLabelSvg = hasDatumLabel
      ? \`<text font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
<tspan>\${eventData.target.name}</tspan>
</text>\`
      : ''

    const maxTextWidth = (() => {
      const categoryLabelTextWidth = utils.measureTextWidth(categoryText, styles.textSizePx)
      const datumLabelTextWidth = hasDatumLabel ? utils.measureTextWidth(eventData.target.name, styles.textSizePx) : 0
      const valueDetailTextWidth = eventData.target.multivariate.reduce((acc, detail) => {
        const text = \`\${detail.name}\${utils.formatNumber(detail.value)}\`
        const _maxTextWidth = utils.measureTextWidth(text, styles.textSizePx)
        return _maxTextWidth > acc ? _maxTextWidth : acc
      }, 0)
      return Math.max(categoryLabelTextWidth, datumLabelTextWidth, valueDetailTextWidth)
    })()

    const valueDetailSvg = eventData.target.multivariate.map((detail, i) => {
      const y = (i * styles.textSizePx * 1.5) + (datumLabelSvg ? styles.textSizePx * 2 : 0)
      const lineEndX = maxTextWidth + styles.textSizePx * 3
      return \`<text x="0" y="\${y}" font-weight="bold" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
<tspan>\${detail.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</tspan>
<tspan text-anchor="end" x="\${lineEndX}">\${utils.formatNumber(detail.value)}</tspan>
</text>\`
    }).join('')

    const datumDetailSvg = datumLabelSvg || valueDetailSvg
      ? \`<g \${hasCategoryLabel ? \`transform="translate(0, \${styles.textSizePx * 2})"\` : ''}>
\${datumLabelSvg}
\${valueDetailSvg}
</g>\`
      : ''

    return \`\${categorySvg}
\${datumDetailSvg}\`
  }
  function renderGraphData () {
    const hasCategoryLabel = categoryText ? true : false
    const hasDatumLabel = eventData.target.name ? true : false
    const valueText = utils.formatNumber(eventData.target.value)
    const bulletWidth = styles.textSizePx * 0.7
    const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
    const categorySvg = hasCategoryLabel
      ? \`<rect width="\${bulletWidth}" height="\${bulletWidth}" x="\${offset}" y="\${offset - 1}" rx="\${bulletWidth / 2}" fill="\${eventData.target.color}"></rect>
<text x="\${styles.textSizePx * 1.5}" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
<tspan>\${categoryText}</tspan>
</text>\`
      : ''
    const datumLabelSvg = hasDatumLabel
      ? \`<tspan>\${eventData.target.name}</tspan>  \`
      : ''
    const categoryLabelTextWidth = hasCategoryLabel
      ? utils.measureTextWidth(\`\${categoryText}\${valueText}\`, styles.textSizePx) + styles.textSizePx * 1.5
      : 0
    const datumLabelTextWidth = hasDatumLabel
      ? utils.measureTextWidth(\`\${eventData.target.name}\${valueText}\`, styles.textSizePx)
      : 0
    const maxTextWidth = Math.max(categoryLabelTextWidth, datumLabelTextWidth)
    const lineEndX = hasDatumLabel
      ? maxTextWidth + styles.textSizePx * 0.5
      : 0
    const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
    const datumSvg = \`<text font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
\${datumLabelSvg}<tspan font-weight="bold" text-anchor="\${valueTextAnchor}" x="\${lineEndX}">\${valueText}</tspan>
</text>\`

    return \`\${categorySvg}
<g \${hasCategoryLabel ? \`transform="translate(0, \${styles.textSizePx * 2})"\` : ''}>
\${datumSvg}
</g>\`
  }
  function renderTreeData () {
    const hasCategoryLabel = categoryText ? true : false
    const hasDatumLabel = eventData.target.name ? true : false
    const valueText = utils.formatNumber(eventData.target.value)
    const bulletWidth = styles.textSizePx * 0.7
    const offset = (styles.textSizePx / 2) - (bulletWidth / 2)
    const categorySvg = hasCategoryLabel
      ? \`<rect width="\${bulletWidth}" height="\${bulletWidth}" x="\${offset}" y="\${offset - 1}" rx="\${bulletWidth / 2}" fill="\${eventData.target.color}"></rect>
<text x="\${styles.textSizePx * 1.5}" font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
<tspan>\${categoryText}</tspan>
</text>\`
      : ''
    const datumLabelSvg = hasDatumLabel
      ? \`<tspan>\${eventData.target.name}</tspan>  \`
      : ''
    const categoryLabelTextWidth = hasCategoryLabel
      ? utils.measureTextWidth(\`\${categoryText}\${valueText}\`, styles.textSizePx) + styles.textSizePx * 1.5
      : 0
    const datumLabelTextWidth = hasDatumLabel
      ? utils.measureTextWidth(\`\${eventData.target.name}\${valueText}\`, styles.textSizePx)
      : 0
    const maxTextWidth = Math.max(categoryLabelTextWidth, datumLabelTextWidth)
    const lineEndX = hasDatumLabel
      ? maxTextWidth + styles.textSizePx * 0.5
      : 0
    const valueTextAnchor = hasDatumLabel ? 'end' : 'start'
    const datumSvg = \`<text font-size="\${styles.textSizePx}" dominant-baseline="hanging" fill="\${styles.textColor}">
\${datumLabelSvg}<tspan font-weight="bold" text-anchor="\${valueTextAnchor}" x="\${lineEndX}">\${valueText}</tspan>
</text>\`

    return \`\${categorySvg}
<g \${hasCategoryLabel ? \`transform="translate(0, \${styles.textSizePx * 2})"\` : ''}>
\${datumSvg}
</g>\`
  }
  if (eventData.target.modelType === 'series') {
    return renderSeriesData()
  } else if (eventData.target.modelType === 'grid') {
    return renderGridData()
  } else if (eventData.target.modelType === 'multivariate') {
    return renderMultivariateData()
  } else if (eventData.target.modelType === 'graph') {
    return renderGraphData()
  } else if (eventData.target.modelType === 'tree') {
    return renderTreeData()
  }
  return ''
}`
