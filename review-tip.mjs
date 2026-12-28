import {mkdir, writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {isAbsolute, join} from 'node:path'

const site = 'https://spectoword.gambit8875.chatgpt.site/'
export const comparison = source => site + '?utm_source=' + source + '#agency'

// One empty, local preference file. Never store report information, IDs or dates.
async function firstTip(env, platform) {
  const root = platform === 'win32' ? env.LOCALAPPDATA : env.XDG_STATE_HOME
  const base = root || join(homedir(), '.local', 'state')
  if (!isAbsolute(base)) return false
  const folder = join(base, 'spectoword')
  await mkdir(folder, {recursive:true, mode:0o700})
  await writeFile(join(folder, 'review-tip-seen'), '', {flag:'wx', mode:0o600})
  return true
}

export async function reviewTip({sample, pack}, runtime=process) {
  const {env, platform, stdin, stdout, stderr} = runtime
  if (pack || env.SPECTOWORD_NO_TIPS || !stdin.isTTY || !stdout.isTTY || !stderr.isTTY ||
      env.TERM === 'dumb' || env.CI || env.CONTINUOUS_INTEGRATION || env.GITHUB_ACTIONS ||
      env.BUILD_BUILDID || env.JENKINS_URL || env.TF_BUILD || env.TEAMCITY_VERSION) return
  try {
    if (sample) {
      stderr.write('Preview the failed checkout in a client sign-off form · Agency, US$29 once\n' +
        comparison('cli_sample') + '\n')
    } else if (await firstTip(env, platform)) {
      stderr.write('Client handover? Preview sign-off, regression and retest forms · US$29 once\n' +
        comparison('cli_export') + '\n')
    }
  } catch {
    // An existing preference, unwritable home or diagnostic must never fail an export.
  }
}
