#!/usr/bin/env node
import fs from 'node:fs/promises'
import {normalise} from './normalise.mjs'
import {makeDoc} from './word.mjs'
import {readPack,profile} from './config.mjs'
import {comparison,reviewTip} from './review-tip.mjs'
import {example} from './example.mjs'
async function read(filename,limit=20000000) {
  const info=await fs.stat(filename)
  if(!info.isFile()||info.size>limit)throw Error('Choose a regular file within the size limit.')
  try{return JSON.parse((await fs.readFile(filename,'utf8')).replace(/^\uFEFF/,''))}catch{throw Error('Cannot read JSON. Check your input file.')}
}
async function main(args){
  if(!args.length||args.includes('--help')){
    console.log('spectoword <results.json|--sample> --out review.docx\n[--pack layouts.json --layout 1] [--profile my-profile.json]\n[--title text] [--build id] [--environment name] [--reference text] [--date yyyy-mm-dd]\n[--client name] [--company name] [--reviewer name] [--notes text]\nTry a six-test report: spectoword --sample --out example.docx\nProcesses your report locally. Use the browser edition for screenshots. No existing output file is replaced.\nCompare the free report and three optional Agency layouts (US$29 once):\n' + comparison('cli_help') + '\nSet SPECTOWORD_NO_TIPS=1 to disable review tips and the local marker.')
    return
  }
  const input=args.shift(),opts={},keys=['title','build','environment','client','company','reviewer','notes','reference','date']
  while(args.length){
    const flag=args.shift(),key=flag.slice(2)
    if(!flag.startsWith('--')||![...keys,'out','pack','layout','profile'].includes(key)||!args.length||args[0].startsWith('--')||Object.hasOwn(opts,key))throw Error('Check arguments with --help.')
    opts[key]=args.shift()
  }
  if(!opts.out||!opts.out.toLowerCase().endsWith('.docx'))throw Error('Supply --out followed by a new .docx filename.')
  const sample=input==='--sample'
  const report=normalise(sample?example:await read(input))
  const packs=opts.pack?readPack(await read(opts.pack,200000)):[{}]
  const selected=Number(opts.layout??1)-1
  if(!Number.isInteger(selected)||!packs[selected]||(opts.layout&&!opts.pack))throw Error('Select a layout from the supplied --pack, starting at 1.')
  const meta=opts.profile?profile(await read(opts.profile,20000)):{}
  for(const key of keys)if(opts[key]!==undefined){
    if(opts[key].length>(key==='notes'?900:100))throw Error('Shorten --'+key+'.')
    meta[key]=opts[key]
  }
  if(sample)meta.notes='Fictional sample results. '+(meta.notes||'')
  const data=await makeDoc(report,meta,{...packs[selected],...(meta.color?{accent:meta.color.slice(1)}:{})})
  await fs.writeFile(opts.out,data,{flag:'wx',mode:0o600})
  console.log('Wrote '+report.cases.length+' results.',report.stats,'Run errors:',report.globalErrors)
  if (sample && !opts.pack && process.stdout.isTTY && !process.env.CI) {
    console.log('Open the Word file to review the failed delivery fee check and the voucher retry.')
  }
  report.warnings.forEach(w=>console.warn(w))
  console.log('This command checks conversion only. Keep the original Playwright exit code.')
  await reviewTip({sample,pack:opts.pack})
}
main(process.argv.slice(2)).catch(e=>{console.error(e.code==='EEXIST'?'Output already exists. Supply another filename.':e.message);process.exitCode=1})
