import * as W from 'docx'

// Layouts are data, never a template language. Inputs stay in memory.
const FONT = 'Times New Roman'
const WIDTH = 9360 // Letter at 1" margins, in twips.
const INK = '183043', MUTED = '445B6C', RED = '9B2F23'
const outcomes = {
  passed:['Passed','126049'], failed:['Failed',RED], flaky:['Flaky','815011'],
  skipped:['Skipped','495C6D'], expected:['Expected failure','584287'], interrupted:['Interrupted',RED]
}
const columns = {
  title:['Test',0], project:['Project',1510], status:['Result',1510],
  attempts:['Tries',780], duration:['Time',1120], evidence:['Images',940]
}
const freeSections = [{
  heading:'Open issues and decision',
  prompt:'Record the outstanding work and the reviewer’s decision after checking the results.',
  fields:['Issue or follow-up','Decision and rationale','Reviewer and date']
}]

// XML 1.0 excludes certain controls and unpaired UTF-16 surrogates.
function clean(value) {
  return typeof value==='string' || typeof value==='number'
    ? String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uD800-\uDFFF\uFFFE\uFFFF]/gu,'').trim() : ''
}
function oneLine(value) { return clean(value).replace(/\s+/g,' ') }
function colour(value) {
  const rgb = oneLine(value).replace(/^#/,'')
  if (!/^[0-9A-F]{6}$/i.test(rgb)) return '194660'
  const components = rgb.match(/../g).map(n=>parseInt(n,16))
  // Preserve the user's hue but darken pale colours for white table text.
  const luminance = a => a.reduce((s,b,i)=>s+[.2126,.7152,.0722][i]*(b<=10?b/3294.6:((b/255+.055)/1.055)**2.4),0)
  while (luminance(components)>.178) components.forEach((b,i)=>components[i]=Math.floor(b*.92))
  return components.map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()
}
const dxa = size => ({size,type:W.WidthType.DXA})
const text = (value,style={}) => new W.TextRun({text:oneLine(value),...style})
function paragraph(content, options={}) {
  const children=Array.isArray(content)?content:clean(content).split(/\r?\n/).map((line,i)=>text(line,i?{break:1}:{}))
  return new W.Paragraph({children,...options})
}
const heading = value => paragraph(value,{heading:W.HeadingLevel.HEADING_1})
const border = {style:W.BorderStyle.SINGLE,size:4,color:'D7E0E5'}
function table(widths,rows) {
  return new W.Table({
    width:dxa(WIDTH), columnWidths:widths, layout:W.TableLayoutType.FIXED,
    margins:{top:86,bottom:86,left:90,right:90},
    borders:{top:border,bottom:border,left:border,right:border,insideHorizontal:border,insideVertical:border},
    rows:rows.map((row,i)=>new W.TableRow({
      tableHeader:i===0,
      cantSplit:!row.some(cell=>cell.long),
      children:row.map((cell,j)=>new W.TableCell({
        width:dxa(widths[j]),shading:{fill:cell.fill || (i%2?'FFFFFF':'F3F7F9')},
        verticalAlign:W.VerticalAlign.CENTER,
        children:[paragraph(Array.isArray(cell.content)?cell.content:[text(cell.content)],{
          alignment:cell.numeric?W.AlignmentType.RIGHT:W.AlignmentType.LEFT,
          keepNext:i===0, spacing:{line:254,after:0,before:0}
        })]
      }))
    }))
  })
}
function head(label,accent,numeric=false) {
  return {content:[text(label,{bold:true,size:21,color:'FFFFFF'})],fill:accent,numeric}
}
function reviewTable(labels,accent) {
  return table([3100,WIDTH-3100],[
    [head('Review point',accent),head('Notes',accent)],
    ...labels.map(label=>[{content:[text(label,{bold:true,size:22})],long:label.length>230},{content:''}])
  ])
}
function time(ms) {
  if (!Number.isFinite(ms) || ms<0) return '—'
  if (ms<1000) return Math.round(ms)+' ms'
  if (ms<60000) return (ms/1000).toFixed(1)+' s'
  const sec=Math.round(ms/1000)
  return Math.floor(sec/60)+'m '+sec%60+'s'
}
function testTable(cases,keys,accent,attached) {
  const widths=keys.map(key=>columns[key][1])
  const remainder=WIDTH-widths.reduce((a,b)=>a+b,0)
  const extra=Math.max(0,remainder-3750)
  widths[keys.indexOf('project')]+=Math.floor(extra*.28)
  widths[keys.indexOf('status')]+=Math.floor(extra*.13)
  widths[keys.indexOf('title')]=WIDTH-widths.reduce((a,b)=>a+b,0)
  const numeric=k=>['duration','attempts','evidence'].includes(k)
  const rows=[keys.map(k=>head(columns[k][0],accent,numeric(k)))]
  for (const [i,test] of cases.entries()) {
    rows.push(keys.map(k=>{
      const [label,tone]=outcomes[test.status]
      const value=k==='duration'?time(test.duration):k==='evidence'?(attached.get(i)||0):
        k==='status'?label:k==='title'?(oneLine(test.title)||'Untitled test'):(oneLine(test[k])||'—')
      const runs=k==='title'?[text('#'+(i+1),{size:19,color:MUTED,bold:true}),new W.TextRun({text:'\u00a0'})]:[]
      runs.push(text(value,{size:21,bold:k==='status',color:k==='status'?tone:INK}))
      return {content:runs,numeric:numeric(k),long:oneLine(value).length>(k==='project'?230:460)}
    }))
  }
  return table(widths,rows)
}
function appendEvidence(doc,images,cases) {
  if(!images.length) return
  doc.push(heading('Selected screenshots'))
  for (const [i,img] of images.entries()) {
    const {index,width,height,data,type}=img
    if(!['jpg','png'].includes(type)||!(data instanceof Uint8Array)||!data.byteLength||
       !Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
       width>50000||height>50000) throw Error('Check the selected screenshot format and dimensions.')
    const scale=Math.min(1,612/width,400/height)
    const test=cases[index]
    const label='Test #'+(index+1)+'   '+(oneLine(test.title)||'Untitled test')
    const caption=oneLine(img.caption)
    const picture=new W.ImageRun({type,data,
      transformation:{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))},
      altText:{name:'Screenshot '+(i+1),title:label,description:caption||label}})
    doc.push(paragraph([picture],{keepNext:true,alignment:W.AlignmentType.CENTER,spacing:{before:100,after:70}}))
    doc.push(paragraph([text(label,{size:21,bold:true}),...(caption?[new W.TextRun({text:'   '+caption,size:21,color:MUTED})]:[])],
      {spacing:{after:180}}))
  }
}
function summary(stats,count) {
  const breakdown=Object.keys(outcomes).filter(k=>stats[k]).map(k=>stats[k]+' '+(k==='expected'?'expected failure'+(stats[k]===1?'':'s'):k))
  return count+' test'+(count===1?'':'s')+' in this run. '+breakdown.join(', ')+'.'
}

/**
 * Create editable Word bytes from an already normalised run. Images reference
 * zero-based case indexes. No input filename, URL, stack trace or log is read.
 */
export async function makeDoc(report,meta={},layout={},images=[]) {
  layout=layout||{}
  const {cases,warnings=[],globalErrors=0}=report
  if (!Array.isArray(cases)||!Array.isArray(warnings)||!Number.isSafeInteger(globalErrors)||globalErrors<0)
    throw Error('Invalid test report.')
  const stats=Object.fromEntries(Object.keys(outcomes).map(k=>[k,0]))
  for(const c of cases){
    if(!Object.hasOwn(outcomes,c.status))throw Error('A test result is missing or unsupported.')
    stats[c.status]++
  }
  const tallyMismatch=report.stats&&Object.keys(stats).some(k=>(report.stats[k]??0)!==stats[k])
  const attached=new Map()
  for(const img of images) {
    if(!Number.isInteger(img.index)||img.index<0||img.index>=cases.length)
      throw Error('Assign each screenshot to a test.')
    attached.set(img.index,(attached.get(img.index)||0)+1)
  }
  const accent=colour(layout.accent)
  const keys=[...new Set([...(Array.isArray(layout.columns)?layout.columns:['title','project','status','attempts','duration']),
    'title','project','status'].filter(k=>typeof k==='string'&&Object.hasOwn(columns,k)))]
  const title=oneLine(meta.title)||oneLine(layout.title)||'Playwright test report'
  const kicker=oneLine(layout.kicker)||oneLine(layout.name)||'Test handover'
  const company=oneLine(meta.company)
  const doc=[paragraph([text(kicker.toUpperCase(),{bold:true,size:20,color:accent,characterSpacing:22})],
    {keepNext:true,spacing:{after:100}}),paragraph(title,{heading:W.HeadingLevel.TITLE})]
  const info=[['Client',meta.client],['Build',meta.build],['Environment',meta.environment],
    ['Date',meta.date],['Reference',meta.reference],['Reviewer',meta.reviewer]].filter(([,v])=>oneLine(v))
  if (info.length) {
    const runs=[]
    for (const [label,value] of info) {
      if (runs.length) runs.push(new W.TextRun({text:'     '}))
      runs.push(text(label,{size:21,bold:true,color:accent}),new W.TextRun({text:'\u00a0\u00a0'+oneLine(value),size:21}))
    }
    doc.push(paragraph(runs,{spacing:{after:140}}))
  }
  if(clean(layout.intro))doc.push(paragraph(layout.intro))
  doc.push(heading('Run summary'))
  if(cases.length)doc.push(paragraph([text(summary(stats,cases.length),{bold:true})]))
  else doc.push(paragraph([text('No test results were recorded.',{bold:true,color:RED})]))
  if(globalErrors){
    const words=globalErrors===1?'global error was':'global errors were'
    doc.push(paragraph([text(globalErrors+' '+words+' recorded. Review the original run before deciding.',{bold:true,color:RED})]))
  }
  if(tallyMismatch)doc.push(paragraph([text('The supplied totals differ from the test list. Counts here come from the individual results.',{color:RED,bold:true})]))
  for(const warning of warnings)if(clean(warning)&&!(globalErrors&&/^Run-level errors were reported\./.test(warning)))
    doc.push(paragraph([text(warning,{color:RED,bold:true})]))
  const caveats=[]
  if(stats.flaky)caveats.push('Flaky tests reached the expected outcome only after a retry.')
  if(stats.expected)caveats.push('Expected failures are shown separately from passes.')
  if(stats.interrupted)caveats.push('Interrupted tests did not finish.')
  if(caveats.length)doc.push(paragraph(caveats.join(' ')))
  if(clean(meta.notes))doc.push(heading('Review notes'),paragraph(meta.notes))
  if(cases.length){
    doc.push(heading('Test results'))
    const refs=cases.reduce((total,c)=>total+(Number.isSafeInteger(c.evidence)?c.evidence:0),0)
    if(refs||images.length||keys.includes('evidence')){
      const a=refs+' image reference'+(refs===1?'':'s')+' in the source report. '
      const b=images.length?(images.length+' screenshot'+(images.length===1?'':'s')+' included with this report.'):'No screenshots attached.'
      doc.push(paragraph([text(a+b,{size:21,color:MUTED})],{keepNext:true}))
    }
    doc.push(testTable(cases,keys,accent,attached))
  }
  appendEvidence(doc,images,cases)
  const sections=Array.isArray(layout.sections)&&layout.sections.length?layout.sections:freeSections
  for(const section of sections){
    const fields=Array.isArray(section?.fields)?section.fields.map(oneLine).filter(Boolean):[]
    const prompt=clean(section?.prompt)
    if(!prompt&&!fields.length) continue
    doc.push(paragraph(oneLine(section?.heading)||'Review',{heading:W.HeadingLevel.HEADING_1,pageBreakBefore:sections.length>1&&section===sections[0]}))
    if(prompt)doc.push(paragraph(prompt,{keepNext:!!fields.length}))
    if(fields.length)doc.push(reviewTable(fields,accent))
  }
  const font={font:FONT,size:24,color:INK}
  const headingStyle=(size,before)=>({
    run:{...font,size,bold:true,color:'000000'},
    paragraph:{keepNext:true,keepLines:true,spacing:{before,after:115,line:260}}
  })
  const header=new W.Header({children:[paragraph([text(company||'Software quality review',{color:accent,size:20,bold:true})])]})
  const footer=new W.Footer({children:[paragraph([
    new W.TextRun({children:['Page ',W.PageNumber.CURRENT,' of ',W.PageNumber.TOTAL_PAGES],size:20,color:MUTED})
  ],{alignment:W.AlignmentType.CENTER,spacing:{before:0,after:0}})]})
  const file=new W.Document({
    title,creator:'Report exporter',lastModifiedBy:'Report exporter',
    styles:{default:{document:{run:font,paragraph:{spacing:{after:110,line:264}}},
      title:headingStyle(38,0),heading1:headingStyle(30,210)}},
    sections:[{
      properties:{page:{size:{width:12240,height:15840},margin:{top:1440,bottom:1440,left:1440,right:1440,header:720,footer:720}}},
      headers:{default:header},footers:{default:footer},children:doc
    }]
  })
  return new Uint8Array(await W.Packer.toArrayBuffer(file))
}
