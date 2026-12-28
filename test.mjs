import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalise } from './normalise.mjs'

const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url))
const run = (...tests) => ({ suites: [{ title: 'Cart', specs: [{ title: 'Pay', tests }] }] })
const attempts = (...statuses) => statuses.map((status, retry) => ({ status, retry, duration: 20 }))

function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'spectoword-test-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  return {
    file: name => join(cwd, name),
    convert: input => spawnSync(process.execPath, [cli, input, '--out', 'report.docx'],
      { cwd, encoding: 'utf8', timeout: 15000 })
  }
}

test('retries count once per project and preserve elapsed time', () => {
  const { cases, stats } = normalise(run(
    { projectName: 'Desktop', status: 'flaky', results: attempts('failed', 'passed') },
    { projectName: 'Mobile', status: 'skipped', results: attempts('skipped') }
  ))
  assert.deepEqual(cases.map(c => [c.project, c.status, c.attempts]), [
    ['Desktop', 'flaky', 2], ['Mobile', 'skipped', 0]
  ])
  assert.equal(cases[0].duration, 40)
  assert.equal(stats.passed, 0)
})

test('expected failures and unexpected passes remain distinct from passes', () => {
  const { cases, stats } = normalise(run(
    { expectedStatus: 'failed', status: 'expected', results: attempts('failed') },
    { expectedStatus: 'failed', status: 'unexpected', results: attempts('passed') }
  ))
  assert.deepEqual(cases.map(c => c.status), ['expected', 'failed'])
  assert.equal(stats.passed, 0)
  assert.match(cases[1].title, /unexpected pass/i)
})

test('an incomplete attempt or skipped retry cannot hide an unresolved result', () => {
  const { cases, warnings } = normalise(run(
    { results: [] }, { results: attempts('failed', 'skipped') }, { results: attempts('timedOut') }
  ))
  assert.deepEqual(cases.map(c => c.status), ['interrupted', 'interrupted', 'failed'])
  assert.match(warnings.join(' '), /timed out/i)
})

test('logs, attachment contents and private-looking labels stay out of normalised data', () => {
  const marker = 'fictional-private-value'
  const raw = run({
    projectName: marker + '@example.invalid',
    results: [{
      status: 'passed', duration: 20, stdout: [{ text: marker }], errors: [{ message: marker }],
      attachments: [
        { contentType: 'image/png', path: marker + '.png' },
        { contentType: 'image/jpeg', body: marker },
        { contentType: 'text/plain', body: marker }
      ]
    }]
  })
  raw.suites[0].specs[0].title = 'token=' + marker
  raw.errors = [{ message: marker }]
  const result = normalise(raw)
  assert.equal(result.globalErrors, 1)
  assert.equal(result.cases[0].evidence, 2)
  assert.ok(!JSON.stringify(result).includes(marker))
})

test('the sample exports a Word archive even when a test failed', t => {
  const { file, convert } = workspace(t)
  const result = convert('--sample')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Wrote 6 results/)
  assert.match(result.stdout, /failed: 1/)
  const bytes = readFileSync(file('report.docx'))
  assert.equal(bytes.readUInt32LE(0), 0x04034b50)
  assert.ok(bytes.includes('word/document.xml'))
  assert.ok(bytes.includes('[Content_Types].xml'))
})

test('a valid report file produces a DOCX and warns about inconsistent counts', t => {
  const { file, convert } = workspace(t)
  const raw = run({ status: 'expected', results: attempts('passed') })
  raw.stats = { expected: 2 }
  writeFileSync(file('results.json'), JSON.stringify(raw))
  const result = convert('results.json')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /summary counts differ/i)
  assert.ok(existsSync(file('report.docx')))
})

test('malformed JSON and missing result data fail without creating output', t => {
  const { file, convert } = workspace(t)
  for (const data of ['{', '{}', '{"suites":[]}']) {
    writeFileSync(file('input.json'), data)
    const result = convert('input.json')
    assert.equal(result.status, 1)
    assert.match(result.stderr, /JSON|No tests found/)
    assert.ok(!existsSync(file('report.docx')))
  }
})

test('an existing destination is never overwritten', t => {
  const { file, convert } = workspace(t)
  writeFileSync(file('report.docx'), 'existing report')
  const result = convert('--sample')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /already exists/i)
  assert.equal(readFileSync(file('report.docx'), 'utf8'), 'existing report')
})

test('the published quick start is a versioned npx command with a new output path', () => {
  const file = name => readFileSync(new URL(name, import.meta.url), 'utf8')
  const { version } = JSON.parse(file('./package.json'))
  const readme = file('./README.md')
  assert.ok(readme.includes('npx --yes spectoword@' + version + ' --sample --out example.docx'))
  assert.doesNotMatch(readme, /npm ci\b/)
  const help = spawnSync(process.execPath, [cli, '--help'], {encoding:'utf8'})
  assert.equal(help.status, 0)
  assert.match(help.stdout, /--sample --out example.docx/)
  assert.ok(help.stdout.includes(comparison('cli_help')))
})

test('automation has no promotional output or network requirement', t => {
  const { convert } = workspace(t)
  const result = convert('--sample')
  assert.equal(result.status, 0)
  assert.doesNotMatch(result.stdout + result.stderr, /https:|agency/i)
})

import { reviewTip, comparison } from './review-tip.mjs'

function terminal(t) {
  const {file}=workspace(t)
  const messages=[]
  const session={
    env:{XDG_STATE_HOME:file('state')}, platform:'linux',
    stdin:{isTTY:true},stdout:{isTTY:true},
    stderr:{isTTY:true,write:s=>messages.push(s)}
  }
  return {session, messages, file, marker:file('state/spectoword/review-tip-seen')}
}

test('simultaneous interactive conversions and later runs produce just one tip',async t=>{
  const {session,messages,marker}=terminal(t)
  await Promise.all([reviewTip({},session),reviewTip({},session)])
  await reviewTip({},session)
  assert.equal(messages.length,1)
  assert.ok(messages[0].includes(comparison('cli_export')))
  assert.equal(readFileSync(marker).length,0)
})
test('pack, noninteractive, redirected, CI and opted-out use leave no tip or file',async t=>{
  const {session,messages,marker}=terminal(t)
  for(const key of ['stdin','stdout','stderr']) await reviewTip({},{...session,[key]:{isTTY:false}})
  for(const env of [{CI:'1'},{TERM:'dumb'},{SPECTOWORD_NO_TIPS:'1'},{TF_BUILD:'True'},{JENKINS_URL:'url'}])
    await reviewTip({},{...session,env:{...session.env,...env}})
  await reviewTip({pack:'any-pack.json'},session)
  assert.equal(messages.length,0)
  assert.equal(existsSync(marker),false)
})
test('explicit sample uses a distinct link without using up the first export',async t=>{
  const {session,messages,marker}=terminal(t)
  await reviewTip({sample:true},session)
  assert.equal(existsSync(marker),false)
  assert.ok(messages[0].includes('utm_source=cli_sample#agency'))
  await reviewTip({},session)
  assert.equal(messages.length,2)
})
test('an unsuitable state location does not break the export or show repeat prompts',async t=>{
  const {session,messages,file}=terminal(t)
  writeFileSync(file('state'),'existing file')
  await reviewTip({},session)
  assert.equal(readFileSync(file('state'),'utf8'),'existing file')
  assert.equal(messages.length,0)
})
test('help provides an attributed comparison, with no report data in its URL',()=>{
  const result=spawnSync(process.execPath,[cli,'--help'],{encoding:'utf8'})
  assert.equal(result.status,0)
  assert.ok(result.stdout.includes('https://spectoword.gambit8875.chatgpt.site/?utm_source=cli_help#agency'))
})

test('interactive sample prints only the sample link and obeys opt-out and CI', t=>{
  const {file}=workspace(t)
  for(const [name,env,expected] of [
    ['normal',{},['cli_sample']],
    ['disabled',{SPECTOWORD_NO_TIPS:'1'},[]],
    ['actions',{GITHUB_ACTIONS:'1'},[]],
    ['continuous',{CI:'true'},[]]
  ]){
    const tty = "for(const s of [process.stdin,process.stdout,process.stderr]) Object.defineProperty(s,'isTTY',{value:true});"
    const result = spawnSync(process.execPath,['--input-type=module','-e',
      tty+"process.argv.splice(1,0,'spectoword');await import('./cli.mjs')",
      '--','--sample','--out',file(name+'.docx')],
      {cwd:fileURLToPath(new URL('.',import.meta.url)),env:{PATH:process.env.PATH,...env},encoding:'utf8',timeout:15000})
    assert.equal(result.status,0,result.stderr)
    const all=result.stdout+result.stderr
    assert.deepEqual([...all.matchAll(/utm_source=([a-z_]+)/g)].map(m=>m[1]),expected)
    assert.doesNotMatch(result.stdout,/utm_source|US\$29|Agency/)
    if(!expected.length) assert.doesNotMatch(all,/utm_source|US\$29|Agency/)
  }
})
