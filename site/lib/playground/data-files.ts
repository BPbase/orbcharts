import type { ExampleDatum } from '@/lib/examples/types'
import type { CellValue } from 'exceljs'
import { csvFormatRows, csvParseRows } from 'd3-dsv'

export type FileFormat = 'xlsx' | 'csv' | 'json'
type Value = ExampleDatum[string]

// 遊樂場只讀寫記憶體中的活頁簿。指定瀏覽器入口，避免 SSR 打包 Node 串流與 S3 相依套件。
async function createWorkbook() {
  const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js')
  return new ExcelJS.Workbook()
}

function excelValue(cell: CellValue): Value {
  if (cell == null || typeof cell === 'number' || typeof cell === 'string') return cell ?? null
  if (cell instanceof Date) return cell.toISOString()
  if (typeof cell === 'boolean') return String(cell)
  if ('richText' in cell) return cell.richText.map(run => run.text).join('')
  if ('hyperlink' in cell) return cell.text
  if ('result' in cell && cell.result !== undefined) return excelValue(cell.result)
  throw new Error('Unsupported cell')
}

export async function readRows(file: File, existingRows: ExampleDatum[]): Promise<ExampleDatum[]> {
  let grid: Value[][]
  const isCsv = /\.csv$/i.test(file.name)
  if (isCsv) {
    grid = csvParseRows((await file.text()).replace(/^\uFEFF/, ''))
  } else {
    if (!/\.xlsx$/i.test(file.name)) throw new Error('Unsupported file')
    const workbook = await createWorkbook()
    await workbook.xlsx.load(await file.arrayBuffer())
    const sheet = workbook.worksheets[0]
    if (!sheet) throw new Error('Missing sheet')
    grid = []
    sheet.eachRow(row => {
      const values: Value[] = []
      row.eachCell({ includeEmpty: true }, (cell, index) => { values[index - 1] = excelValue(cell.value) })
      grid.push(values)
    })
  }
  const header = grid.shift()?.map(value => String(value ?? '').trim())
  if (!header?.length || header.some(key => !key) || new Set(header).size !== header.length) throw new Error('Invalid header')
  const stringColumns = new Set(existingRows.flatMap(row => Object.keys(row).filter(key => typeof row[key] === 'string')))
  return grid.filter(row => row.some(v => v != null && v !== '')).map(row => {
    if (row.length > header.length) throw new Error('Extra column')
    return Object.fromEntries(header.map((key, i) => {
      const value = row[i] ?? null
      if (!isCsv || typeof value !== 'string') return [key, value]
      if (value === '') return [key, null]
      const numeric = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)
      return [key, numeric && !stringColumns.has(key) && Number.isFinite(Number(value)) ? Number(value) : value]
    }))
  })
}

function csvCell(value: Value): string {
  if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(value)) return "'" + value
  return String(value ?? '')
}

export async function downloadRows(rows: ExampleDatum[], format: FileFormat, filename: string) {
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]
  const values = rows.map(row => columns.map(key => row[key] ?? null))
  let blob: Blob
  if (format === 'xlsx') {
    const workbook = await createWorkbook()
    workbook.addWorksheet('Data').addRows([columns, ...values])
    blob = new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  } else if (format === 'csv') {
    blob = new Blob(['\uFEFF', csvFormatRows([columns.map(csvCell), ...values.map(row => row.map(csvCell))])], { type: 'text/csv;charset=utf-8' })
  } else {
    blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' })
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename + '.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
