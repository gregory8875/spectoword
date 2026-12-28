# SpecToWord · Playwright JSON to Word

Turn a Playwright Test JSON file into an editable Word report. Reviewers can see failures, retries and skipped tests without a CI login. Conversion runs locally.

[Open the sample Word report](https://spectoword.gambit8875.chatgpt.site/Example.docx) · [Try the browser converter](https://spectoword.gambit8875.chatgpt.site/?utm_source=readme&utm_medium=github&utm_campaign=playwright_handover#work) · [View on npm](https://www.npmjs.com/package/spectoword)

## What can a client sign off?

A customer selects collection and a R280 basket jumps to R320. The team fixes the fee, but nobody retests card payment on the new build. Can checkout go live?

Use the [free QA sign-off template and completed example](https://spectoword.gambit8875.chatgpt.site/qa-sign-off-template/) to record what passed, what remains untested and who will make the decision. Both documents use fictional data and work without installing the CLI.

## Try it in an empty folder

With Node.js 20+ and npm, run this in an empty folder. No project setup, lockfile or Playwright installation is needed for the sample.

```sh
npx --yes spectoword@1.0.3 --sample --out example.docx
```

Open **example.docx**. The checkout test for collecting an order without a delivery fee failed. The voucher test passed on retry. The report shows three passes, one failure, one flaky test and one skipped test. Use the final table to record an issue, a decision and the reviewer’s name and date.

> **Example client decision** · The R280 basket went up to R320 when the customer chose collection. The reviewer held the release pending a fee correction and a payment retest. [See the fields for exclusions and conditions](https://spectoword.gambit8875.chatgpt.site/?utm_source=readme&utm_medium=github&utm_campaign=playwright_handover#agency). Reviewers fill them in themselves.

The first run downloads the package and its dependencies from npm. The converter runs locally without sending your results anywhere. Use a new output filename each time, as SpecToWord won’t overwrite a file.

## Convert a Playwright report

If you already have a complete Playwright Test JSON report, run this from the folder containing it. Replace `results.json` with your filename.

```sh
npx --yes spectoword@1.0.3 results.json --out review.docx --build "RC 7" --environment Staging
```

The build and environment labels are optional. A successful export confirms that the document was created. Check the test results before making a release decision.

### Generate the JSON if you need it

In a trusted project with Playwright Test installed, choose a new JSON filename. These commands **run the tests** and select the [JSON reporter](https://playwright.dev/docs/test-reporters#json-reporter) for this invocation.

**Bash**

```bash
PLAYWRIGHT_JSON_OUTPUT_FILE=results.json npx playwright test --reporter=json
```

**PowerShell**

```powershell
$env:PLAYWRIGHT_JSON_OUTPUT_FILE = "results.json"
npx playwright test --reporter=json
```

## Choose a report for your review

**Use the free report** for a test summary and an editable decision table. For example, record the unexpected delivery charge as an issue, write “Hold release” and add the reviewer and date.

**Use Agency** if your team keeps rebuilding the same client review forms in Word. The optional [SpecToWord Agency pack](https://devilliers8.gumroad.com/l/gsxvrs?utm_source=github&utm_medium=readme&utm_campaign=playwright_handover) adds three reusable layouts and a setup guide for **US$29 once**. One individual or agency can create unlimited reports. The layouts keep the same test outcomes. Reviewers fill in the decisions.

| Review | What the layout helps you record |
| --- | --- |
| Client acceptance | Which journeys were tested, exceptions and conditions for sign-off |
| Regression review | Baseline, changes in scope, blockers and owners |
| Defect retest | Original incident, fix and closure decision |

Conversion, local profiles and the browser’s manual screenshot tools are free. Keep the purchased JSON and client profiles outside your repository. Supply `--pack /path/to/SpecToWord-Agency.json --layout 1` to use the first layout. Add `--profile /path/to/profile.json` to reuse a profile saved in the browser edition. Reviewers complete the decisions themselves.

## Preserve test failures in CI

[Follow a worked Playwright CI example](https://spectoword.gambit8875.chatgpt.site/playwright-json-to-word/).

For a private Linux runner, install the package locally in a trusted project that already has Playwright Test.

```bash
npm install --save-dev --save-exact spectoword@1.0.3
bash node_modules/spectoword/handover.sh
```

The script selects the JSON reporter and attempts the Word export even if tests fail. If you pass test filters, leave the reporter and output settings unchanged.

| Test run | Export | Script exit |
| --- | --- | --- |
| Passed | Succeeded | 0 |
| Failed | Either | Original test exit code |
| Passed | Failed or missing JSON | Non-zero |

The script removes its temporary JSON and prints the report path on success. Copy the document to private storage before an ephemeral runner shuts down if you want to keep it. Playwright can produce its own traces, logs and other artefacts.

## Run the source tests

In a clean checkout with Node.js 20 or newer, install the locked dependencies and run the CLI tests.

```sh
npm clean-install --ignore-scripts
npm test
```

The [included JSON fixture](example.json) contains six fictional results. Keep real client reports, profiles and purchased layouts outside this repository.

## Limits and privacy

After the first successful interactive conversion of your own report without a pack, the CLI shows a review tip. To remember this locally it creates an empty `spectoword/review-tip-seen` file in the user state directory (`XDG_STATE_HOME` on Unix or `LOCALAPPDATA` on Windows, falling back to `~/.local/state`). Set `SPECTOWORD_NO_TIPS=1` to skip this file and both sample and export tips. No tracking requests are sent by the CLI. If you follow a comparison link, it carries only a fixed label for where the link appeared.

- Use one complete JSON report up to 20 MB and 2,500 test/project combinations.
- The CLI reports image references without opening attachment paths or embedding screenshots. Add reviewed screenshots in the browser tool or in Word.
- Raw logs, traces and error text stay out of the report. Check titles, project names, metadata and notes for sensitive content before sharing.
- Keep the original results. Review skipped, flaky and interrupted tests individually.

SpecToWord is an independent MIT-licensed CLI built with the docx package. It is unaffiliated with Microsoft or Playwright.
