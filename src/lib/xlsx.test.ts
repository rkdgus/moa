import { strFromU8, unzipSync } from 'fflate'
import { colName, rangeFormula, safeSheetName, writeXlsx, type Sheet } from './xlsx'

const read = (zip: Record<string, Uint8Array>, path: string) => strFromU8(zip[path])

const sheet: Sheet = {
  name: '요약',
  rows: [
    [{ v: '월', s: 'header' }, { v: '지출', s: 'header' }],
    ['11월', 1000],
    ['12월 <특가> & "할인"', 2500],
  ],
  colWidths: [10, 14],
  freezeRows: 1,
  autoFilter: { headerRow: 0, lastRow: 2, lastCol: 1 },
  charts: [{ type: 'column', title: '월별 지출', categories: { col: 0, from: 1, to: 2 }, series: [{ name: '지출', values: { col: 1, from: 1, to: 2 } }], at: { col: 3, row: 0, cols: 6, rows: 12 } }],
}

test('colName and range formulas', () => {
  expect(colName(0)).toBe('A')
  expect(colName(25)).toBe('Z')
  expect(colName(26)).toBe('AA')
  expect(rangeFormula("엄마's", { col: 1, from: 1, to: 12 })).toBe("'엄마''s'!$B$2:$B$13")
  expect(safeSheetName('a/b:c')).toBe('a b c')
})

test('writes a workbook with sheets, styles and a chart', () => {
  const zip = unzipSync(writeXlsx([sheet, { name: '내역', rows: [['x']] }]))
  expect(Object.keys(zip).sort()).toEqual([
    '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/charts/chart1.xml',
    'xl/drawings/_rels/drawing1.xml.rels', 'xl/drawings/drawing1.xml', 'xl/styles.xml', 'xl/workbook.xml',
    'xl/worksheets/_rels/sheet1.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
  ])
  const s1 = read(zip, 'xl/worksheets/sheet1.xml')
  expect(s1).toContain('<c r="B2" s="2"><v>1000</v></c>')
  expect(s1).toContain('12월 &lt;특가&gt; &amp; &quot;할인&quot;')
  expect(s1).toContain('state="frozen"')
  expect(s1).toContain('<autoFilter ref="A1:B3"/>')
  expect(s1).toContain('<drawing r:id="rId1"/>')
  expect(s1).toContain('fitToWidth="1"')
  expect(read(zip, 'xl/workbook.xml')).toContain('_xlnm._FilterDatabase')
  const chart = read(zip, 'xl/charts/chart1.xml')
  expect(chart).toContain("<c:f>'요약'!$B$2:$B$3</c:f>")
  expect(chart).toContain('<c:pt idx="1"><c:v>2500</c:v></c:pt>')
  expect(chart).toContain('월별 지출')
  expect(read(zip, '[Content_Types].xml')).toContain('/xl/charts/chart1.xml')
})

test('pie charts color each slice and show percentages', () => {
  const zip = unzipSync(writeXlsx([{ ...sheet, charts: [{ ...sheet.charts![0], type: 'doughnut', pointColors: ['111111', '222222'] }] }]))
  const chart = read(zip, 'xl/charts/chart1.xml')
  expect(chart).toContain('<c:doughnutChart>')
  expect(chart).toContain('<a:srgbClr val="222222"/>')
  expect(chart).toContain('<c:showPercent val="1"/>')
})

test('strips control characters that break XML', () => {
  const zip = unzipSync(writeXlsx([{ name: 's', rows: [['a\u0007b']] }]))
  expect(read(zip, 'xl/worksheets/sheet1.xml')).toContain('>ab<')
})
