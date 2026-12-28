#!/usr/bin/env bash
# Run in a trusted Playwright project. No report is uploaded.
set -eu
umask 077
cli="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/cli.mjs"
[[ -f "$cli" ]] || { echo "Keep this script alongside cli.mjs." >&2; exit 1; }
run=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/handover.XXXXXXXX")
trap 'rm -f -- "$run/results.json"' EXIT

tests=0
PLAYWRIGHT_JSON_OUTPUT_FILE="$run/results.json" PLAYWRIGHT_JSON_ONLY_FAILURES=0 \
  ./node_modules/.bin/playwright test --reporter=json "$@" || tests=$?

exported=0
if [[ -s "$run/results.json" ]]; then
  node "$cli" "$run/results.json" \
    --out "$run/review.docx" || exported=$?
else
  echo 'No fresh Playwright JSON was written. No report generated.' >&2
  exported=1
fi
if (( exported == 0 )); then
  printf 'Review locally before sharing: %s/review.docx\n' "$run"
else
  echo 'Handover unavailable. Check the reporting step.' >&2
fi
if (( tests != 0 )); then exit "$tests"; fi
exit "$exported"
