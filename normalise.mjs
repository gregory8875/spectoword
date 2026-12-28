// Only allow-listed display fields leave this adapter. Never open attachment paths.
export function normalise(report) {
  const cases = [], warnings = new Set()
  const stats = {passed:0, failed:0, flaky:0, skipped:0, expected:0, interrupted:0}
  const recorded = {expected:0, unexpected:0, skipped:0, flaky:0}
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
  const warn = text => warnings.add(text)
  const invalid = () => { throw Error('Invalid Playwright JSON. Use an intact file from the JSON reporter.') }
  const list = x => Array.isArray(x) ? x : x === undefined ? [] : invalid()
  if (!object(report) || !Array.isArray(report.suites)) invalid()
  const globalErrors = list(report.errors).length
  if (globalErrors) warn('Run-level errors were reported. Review the original run before sharing.')
  if (report.config?.shard?.total > 1) warn('This file describes only one shard. Check the merged run for complete coverage.')

  function label(value, fallback, max) {
    if (value == null || value === '') return fallback
    if (typeof value !== 'string') invalid()
    // Exclude path-like titles, URLs, email addresses and common inline secret assignments.
    let text = value.replace(/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069\ufffe\uffff]/gu,' ').replace(/\s+/g,' ').trim()
    if (/(?:\S[\\/]\S|(?:^|\s)[\\/]\S|\S+@\S+\.\S+|\b(?:password|token|secret|api[_-]?key|authorization)\s*[=:]|\bbearer\s+\S+)/i.test(text)) {
      warn('Some labels were hidden because they may contain private values.')
      return fallback
    }
    if (text.length > max) {
      text = text.slice(0,max-1).replace(/[\ud800-\udbff]$/,'') + '…'
      warn('Long labels were shortened. All test rows are included.')
    }
    return text || fallback
  }

  function add(t, title) {
    if (cases.length >= 2500) throw Error('This run exceeds 2,500 test results. Export a smaller project or suite.')
    if (!object(t)) invalid()
    const results = list(t.results)
    if (Object.hasOwn(recorded, t.status) && typeof t.status === 'string') recorded[t.status]++
    else if (t.status !== undefined) invalid()
    const expected = t.expectedStatus ?? 'passed'
    const validStatuses = ['passed','failed','timedOut','skipped','interrupted']
    if (!validStatuses.includes(expected)) invalid()
    let duration = 0, attempts = 0, evidence = 0
    for (const r of results) {
      if (!object(r)) invalid()
      if (r.status !== 'skipped') attempts++
      if (Number.isFinite(r.duration) && r.duration >= 0 && r.duration < Number.MAX_SAFE_INTEGER - duration) duration += r.duration
      else warn('Missing or invalid attempt durations were excluded from elapsed times.')
      for (const item of list(r.attachments)) {
        if (typeof item?.contentType === 'string' && /^image\/[a-z0-9.+-]+/i.test(item.contentType)) {
          if (item.path || item.body) evidence++
          else warn('An image attachment without a path or body was ignored.')
        }
      }
    }
    const final = results.at(-1)?.status
    const unknown = results.some(r=>!validStatuses.includes(r.status))
    const timedOut = results.some(r=>r.status==='timedOut')
    if (timedOut) warn('At least one attempt timed out. Check the original run for details.')
    const unexpectedPass = final==='passed' && expected!=='passed'
    if (unexpectedPass) warn('An unexpected pass is counted as a failure because the expected result differed.')
    let status
    if (final==='interrupted' || unknown || !results.length && t.status!=='skipped') {
      status = 'interrupted'
      warn('Cancelled or incomplete results need review.')
    } else if (t.status==='unexpected' || unexpectedPass) status = 'failed'
    else if (!results.length || (final==='skipped' && !attempts)) status = 'skipped'
    else if (final==='skipped') {
      status = 'interrupted'
      warn('A skipped retry left an earlier attempt unresolved.')
    } else if (final!==expected) status = 'failed'
    else if (t.status==='flaky' || results.some(r=>r.status!=='skipped' && r.status!==expected)) status = 'flaky'
    else status = expected==='passed' ? 'passed' : 'expected'

    // Never turn an unexplained conflict between reporter and attempts into an ordinary pass.
    const bucket = {passed:'expected',expected:'expected',failed:'unexpected',flaky:'flaky',skipped:'skipped'}[status]
    if (bucket && t.status && t.status!==bucket) {
      warn('Reporter outcomes disagree with individual attempts. Review the source JSON.')
      if (status!=='failed') status='interrupted'
    }
    if (timedOut && final==='timedOut') title += ' (timeout)'
    if (unexpectedPass) title += ' (unexpected pass)'
    const project = label(t.projectName ?? t.projectId, 'Default', 75)
    cases.push({title, project, status, attempts, duration:Math.round(duration), evidence})
    stats[status]++
  }

  function visit(suite, parents, depth) {
    if (depth > 50) throw Error('This run exceeds 50 nested suites. Export a smaller suite.')
    if (!object(suite)) invalid()
    const name = suite.title
    const file = typeof suite.file==='string' ? suite.file : ''
    const fileTitle = typeof name==='string' && (name===file || file.endsWith('/'+name) ||
      file.endsWith('\\'+name) || /\.(?:spec|test)\.[cm]?[jt]sx?$/i.test(name))
    const heading = fileTitle ? '' : label(name,'',100)
    const groups = heading ? [...parents,heading] : parents
    for (const spec of list(suite.specs)) {
      if (!object(spec) || !Array.isArray(spec.tests) || !spec.tests.length) invalid()
      let context = groups.join(' › ')
      if (context.length > 135) {
        context = '…' + context.slice(-134).replace(/^[\udc00-\udfff]/,'')
        warn('Long labels were shortened. All test rows are included.')
      }
      const title = label(spec.title,'Test '+(cases.length+1),160)
      for (const test of spec.tests) add(test, context ? context+' › '+title : title)
    }
    for (const child of list(suite.suites)) visit(child,groups,depth+1)
  }
  for (const suite of report.suites) visit(suite,[],1)
  if (!cases.length && !globalErrors) throw Error('No tests found. Select a Playwright JSON report containing test results.')
  if (!cases.length) warn('No test cases were recorded. The run failed before tests could be reported.')
  if (report.stats !== undefined && !object(report.stats)) invalid()
  if (Object.keys(recorded).some(k => report.stats?.[k] !== undefined && report.stats[k] !== recorded[k])) {
    warn('The summary counts differ from the reported tests. This file may be incomplete.')
  }
  const seen = new Map()
  for (const row of cases) {
    const key = JSON.stringify([row.project,row.title])
    const n = (seen.get(key) || 0) + 1
    seen.set(key,n)
    if (n > 1) {
      row.title += ' (#'+n+')'
      warn('Repeated test names in the same project are numbered in report order.')
    }
  }
  return {cases,warnings:[...warnings],stats,globalErrors}
}
