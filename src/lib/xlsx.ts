import { strToU8, zipSync } from 'fflate'

/** 엑셀 파일을 직접 만드는 작은 작성기: 시트 + 서식 + 엑셀 기본 차트 (외부 라이브러리 없이 OOXML) */

export type CellStyle = 'text' | 'header' | 'money' | 'pct' | 'title' | 'moneyBold' | 'note' | 'bold' | 'count'
export type CellValue = string | number | null
export interface StyledCell { v: CellValue; s: CellStyle }
export type Cell = CellValue | StyledCell

/** 시트 안의 세로 범위 (0부터 세는 열·행, 끝 행 포함) */
export interface ColRange { col: number; from: number; to: number }

export interface ChartSeries { name: string; values: ColRange; color?: string }
export interface Chart {
  type: 'column' | 'stackedColumn' | 'bar' | 'pie' | 'doughnut' | 'line'
  title: string
  categories: ColRange
  series: ChartSeries[]
  /** 점마다 다른 색 (원형·도넛) */
  pointColors?: string[]
  /** 왼쪽 위 칸과 크기 (열·행 개수) */
  at: { col: number; row: number; cols: number; rows: number }
}

export interface Sheet {
  name: string
  rows: Cell[][]
  colWidths?: number[]
  /** 이 행 위를 고정 (예: 1 = 첫 행 고정) */
  freezeRows?: number
  /** 자동 필터를 걸 표: 머리글 행과 마지막 행 */
  autoFilter?: { headerRow: number; lastRow: number; lastCol: number }
  charts?: Chart[]
}

const STYLE_INDEX: Record<CellStyle, number> = { text: 0, header: 1, money: 2, pct: 3, title: 4, moneyBold: 5, note: 6, bold: 7, count: 8 }

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // XML 1.0에서 쓸 수 없는 제어 문자 제거 (알림 원문에 섞여 올 수 있음)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

/** 0 → A, 26 → AA */
export function colName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

const ref = (col: number, row: number) => `${colName(col)}${row + 1}`
const absRef = (col: number, row: number) => `$${colName(col)}$${row + 1}`
const quoteSheet = (name: string) => `'${name.replace(/'/g, "''")}'`
export const rangeFormula = (sheet: string, r: ColRange) => `${quoteSheet(sheet)}!${absRef(r.col, r.from)}:${absRef(r.col, r.to)}`

function cellOf(c: Cell): StyledCell {
  if (c !== null && typeof c === 'object') return c
  return { v: c, s: typeof c === 'number' ? 'money' : 'text' }
}

function sheetXml(sh: Sheet, index: number, hasDrawing: boolean): string {
  const rows = sh.rows
    .map((row, r) => {
      const cells = row
        .map((raw, c) => {
          const { v, s } = cellOf(raw)
          const st = STYLE_INDEX[s]
          if (v === null || v === '') return st ? `<c r="${ref(c, r)}" s="${st}"/>` : ''
          if (typeof v === 'number') return `<c r="${ref(c, r)}" s="${st}"><v>${Number.isFinite(v) ? v : 0}</v></c>`
          return `<c r="${ref(c, r)}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
        })
        .join('')
      return `<row r="${r + 1}">${cells}</row>`
    })
    .join('')
  const pane = sh.freezeRows
    ? `<pane ySplit="${sh.freezeRows}" topLeftCell="A${sh.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`
    : ''
  const cols = sh.colWidths?.length
    ? `<cols>${sh.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : ''
  const af = sh.autoFilter ? `<autoFilter ref="${ref(0, sh.autoFilter.headerRow)}:${ref(sh.autoFilter.lastCol, sh.autoFilter.lastRow)}"/>` : ''
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    // 인쇄: 가로 방향, 폭은 한 장에 맞춤
    `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView workbookViewId="0"${index === 0 ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18"/>${cols}<sheetData>${rows}</sheetData>${af}` +
    `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>` +
    (hasDrawing ? `<drawing r:id="rId1"/>` : '') +
    `</worksheet>`
  )
}

const C_NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const fill = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`
const FONT = '<a:latin typeface="맑은 고딕"/><a:ea typeface="맑은 고딕"/>'

function cellValue(sh: Sheet, col: number, row: number): CellValue {
  const raw = sh.rows[row]?.[col]
  return raw === undefined ? null : cellOf(raw).v
}

function strRef(sh: Sheet, r: ColRange): string {
  const pts: string[] = []
  for (let i = r.from; i <= r.to; i++) pts.push(`<c:pt idx="${i - r.from}"><c:v>${esc(String(cellValue(sh, r.col, i) ?? ''))}</c:v></c:pt>`)
  return `<c:strRef><c:f>${esc(rangeFormula(sh.name, r))}</c:f><c:strCache><c:ptCount val="${r.to - r.from + 1}"/>${pts.join('')}</c:strCache></c:strRef>`
}

function numRef(sh: Sheet, r: ColRange): string {
  const pts: string[] = []
  for (let i = r.from; i <= r.to; i++) {
    const v = cellValue(sh, r.col, i)
    if (typeof v === 'number') pts.push(`<c:pt idx="${i - r.from}"><c:v>${v}</c:v></c:pt>`)
  }
  return `<c:numRef><c:f>${esc(rangeFormula(sh.name, r))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${r.to - r.from + 1}"/>${pts.join('')}</c:numCache></c:numRef>`
}

const AX_CAT = 50010
const AX_VAL = 50020

function axes(horizontal: boolean): string {
  const catPos = horizontal ? 'l' : 'b'
  const valPos = horizontal ? 'b' : 'l'
  const txPr = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900">${FONT}</a:defRPr></a:pPr><a:endParaRPr lang="ko-KR"/></a:p></c:txPr>`
  return (
    `<c:catAx><c:axId val="${AX_CAT}"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${catPos}"/>` +
    `<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
    `<c:spPr><a:ln w="6350">${fill('D9CFC3')}</a:ln></c:spPr>${txPr}` +
    `<c:crossAx val="${AX_VAL}"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="${AX_VAL}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${valPos}"/>` +
    `<c:majorGridlines><c:spPr><a:ln w="6350">${fill('EFE7DB')}</a:ln></c:spPr></c:majorGridlines>` +
    `<c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
    `<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr}` +
    `<c:crossAx val="${AX_CAT}"/><c:crosses val="${horizontal ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`
  )
}

const DEFAULT_COLORS = ['F6B26B', '5B9BD5', '7CC69A', 'A792EA', 'EE8FA6', 'C9A27E', '5FB3B3', '9A8B7A']

export function chartXml(sh: Sheet, ch: Chart): string {
  const cat = `<c:cat>${strRef(sh, ch.categories)}</c:cat>`
  const isPie = ch.type === 'pie' || ch.type === 'doughnut'
  const sers = ch.series
    .map((s, i) => {
      const color = s.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]
      const head = `<c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx>`
      const val = `<c:val>${numRef(sh, s.values)}</c:val>`
      if (isPie) {
        const n = ch.categories.to - ch.categories.from + 1
        const colors = ch.pointColors ?? DEFAULT_COLORS
        const dpts = Array.from({ length: n }, (_, k) =>
          `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${fill(colors[k % colors.length])}<a:ln w="12700">${fill('FFFFFF')}</a:ln></c:spPr></c:dPt>`).join('')
        const lbls = `<c:dLbls><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>` +
          `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="1">${FONT}</a:defRPr></a:pPr><a:endParaRPr lang="ko-KR"/></a:p></c:txPr>` +
          `<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>`
        return `<c:ser>${head}${dpts}${lbls}${cat}${val}</c:ser>`
      }
      if (ch.type === 'line') {
        return `<c:ser>${head}<c:spPr><a:ln w="28575" cap="rnd">${fill(color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>${cat}${val}<c:smooth val="0"/></c:ser>`
      }
      return `<c:ser>${head}<c:spPr>${fill(color)}</c:spPr><c:invertIfNegative val="0"/>${cat}${val}</c:ser>`
    })
    .join('')

  let plot: string
  if (ch.type === 'pie') plot = `<c:pieChart><c:varyColors val="1"/>${sers}<c:firstSliceAng val="0"/></c:pieChart>`
  else if (ch.type === 'doughnut') plot = `<c:doughnutChart><c:varyColors val="1"/>${sers}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`
  else if (ch.type === 'line') plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:lineChart>` + axes(false)
  else {
    const stacked = ch.type === 'stackedColumn'
    plot = `<c:barChart><c:barDir val="${ch.type === 'bar' ? 'bar' : 'col'}"/><c:grouping val="${stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${sers}` +
      `<c:gapWidth val="${stacked ? 60 : 80}"/>${stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:barChart>` + axes(ch.type === 'bar')
  }
  const showLegend = isPie || ch.series.length > 1
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace ${C_NS}><c:roundedCorners val="0"/><c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1">${FONT}</a:defRPr></a:pPr><a:r><a:rPr lang="ko-KR" sz="1200" b="1">${FONT}</a:rPr><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
    `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea>` +
    (showLegend ? `<c:legend><c:legendPos val="${isPie ? 'r' : 'b'}"/><c:overlay val="0"/></c:legend>` : '') +
    `<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${fill('FFFFFF')}<a:ln w="9525">${fill('E5DACB')}</a:ln></c:spPr>` +
    `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900">${FONT}</a:defRPr></a:pPr><a:endParaRPr lang="ko-KR"/></a:p></c:txPr>` +
    `</c:chartSpace>`
  )
}

function drawingXml(charts: Chart[]): string {
  const anchors = charts
    .map((ch, i) =>
      `<xdr:twoCellAnchor editAs="oneCell">` +
      `<xdr:from><xdr:col>${ch.at.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
      `<xdr:to><xdr:col>${ch.at.col + ch.at.cols}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.row + ch.at.rows}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
      `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="차트 ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
      `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">` +
      `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/>` +
      `</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchors}</xdr:wsDr>`
}

const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0&quot;원&quot;;[Red]\\-#,##0&quot;원&quot;"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="#,##0&quot;건&quot;"/></numFmts>` +
  `<fonts count="4"><font><sz val="11"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font>` +
  `<font><b/><sz val="11"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font>` +
  `<font><b/><sz val="16"/><color rgb="FF2B2118"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font>` +
  `<font><sz val="10"/><color rgb="FF8A7B6A"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font></fonts>` +
  `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFF3EBDF"/><bgColor indexed="64"/></patternFill></fill></fills>` +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
  `<border><left/><right/><top/><bottom style="thin"><color rgb="FFD9CFC3"/></bottom><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="9">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>` +
  `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `</cellXfs><cellStyles count="1"><cellStyle name="표준" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = (items: Array<[string, string, string]>) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`

/** 시트 이름: 엑셀이 받지 않는 글자 제거, 31자 */
export const safeSheetName = (s: string) => s.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || '시트'

export function writeXlsx(input: Sheet[]): Uint8Array {
  const sheets = input.map((s) => ({ ...s, name: safeSheetName(s.name) }))
  const files: Record<string, Uint8Array> = {}
  const put = (path: string, xml: string) => { files[path] = strToU8(xml) }
  const overrides: string[] = [
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
  ]
  let chartNo = 0
  let drawingNo = 0
  sheets.forEach((sh, i) => {
    const n = i + 1
    const charts = sh.charts ?? []
    put(`xl/worksheets/sheet${n}.xml`, sheetXml(sh, i, charts.length > 0))
    overrides.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    if (!charts.length) return
    drawingNo++
    put(`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['rId1', `${R}/drawing`, `../drawings/drawing${drawingNo}.xml`]]))
    put(`xl/drawings/drawing${drawingNo}.xml`, drawingXml(charts))
    overrides.push(`<Override PartName="/xl/drawings/drawing${drawingNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`)
    const chartRels: Array<[string, string, string]> = []
    charts.forEach((ch, k) => {
      chartNo++
      put(`xl/charts/chart${chartNo}.xml`, chartXml(sh, ch))
      overrides.push(`<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`)
      chartRels.push([`rId${k + 1}`, `${R}/chart`, `../charts/chart${chartNo}.xml`])
    })
    put(`xl/drawings/_rels/drawing${drawingNo}.xml.rels`, rels(chartRels))
  })

  const defined = sheets
    .map((sh, i) => sh.autoFilter
      ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoteSheet(sh.name))}!${absRef(0, sh.autoFilter.headerRow)}:${absRef(sh.autoFilter.lastCol, sh.autoFilter.lastRow)}</definedName>`
      : '')
    .join('')
  put('xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}">` +
    `<bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
    (defined ? `<definedNames>${defined}</definedNames>` : '') + `</workbook>`)
  put('xl/_rels/workbook.xml.rels', rels([
    ...sheets.map((_, i): [string, string, string] => [`rId${i + 1}`, `${R}/worksheet`, `worksheets/sheet${i + 1}.xml`]),
    [`rId${sheets.length + 1}`, `${R}/styles`, 'styles.xml'],
  ]))
  put('xl/styles.xml', STYLES)
  put('_rels/.rels', rels([['rId1', `${R}/officeDocument`, 'xl/workbook.xml']]))
  put('[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    `${overrides.join('')}</Types>`)
  return zipSync(files, { level: 6 })
}
