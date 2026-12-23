declare module 'exceljs/dist/exceljs.min.js' {
  const ExcelJS: Pick<typeof import('exceljs'), 'Workbook'>
  export default ExcelJS
}
