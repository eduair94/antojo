#!/usr/bin/env bash
# Brings the spend ledger (spend.ts) of the last run of main and prepares this
# run's reservation (used by the "Taxonomy refresh" workflow).
#
# The ledger travels as an artifact. If only the real figures were uploaded, at
# the end, a lost machine or a failed upload would leave the next run without
# them, free to spend the month again. So before anything is spent the workflow
# uploads `ai-spend-reserved`: the same ledger plus one row that counts the
# whole cap of this run. `ai-spend`, with the real figures, is uploaded at the
# end and is newer; when it never arrives, the reservation is what the next run
# reads. Two names, because replacing an artifact deletes the old one first.
#
# Writes reserve=true to the step's outputs when there is a reservation to
# upload; without it Gemini stays closed (taxonomy.yml).
set -euo pipefail
trap 'echo "::warning::The spend of earlier runs could not be read: Gemini stays closed in this one."' ERR

ledger=.cache/taxonomy/ai-spend.jsonl
mkdir -p .cache/taxonomy

pages=''
for name in ai-spend ai-spend-reserved; do
  pages+=$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/artifacts?name=$name&per_page=100")
done
# Only this repository's main counts: a fork's run can upload an artifact with these names too.
id=$(jq -rs '
  [.[].artifacts[] | select((.expired | not) and .workflow_run.head_branch == "main" and .workflow_run.head_repository_id == .workflow_run.repository_id)]
  | max_by([.created_at, .id]) | .id // empty' <<< "$pages")
if [ -n "$id" ]; then
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$RUNNER_TEMP/ai-spend.zip"
  unzip -o "$RUNNER_TEMP/ai-spend.zip" -d .cache/taxonomy
fi
echo "Spend ledger: ${id:-none yet}"
# Always a file: the real figures of a run that paid nothing also take the place of its reservation.
touch "$ledger"

if grep -q "\"model\":\"reserved\".*\"run\":\"$GITHUB_RUN_ID\"" "$ledger"; then
  echo "::warning::An earlier attempt of this run did not leave its figures: its whole cap counts as spent, and Gemini stays closed."
  exit 0
fi
cp "$ledger" "$RUNNER_TEMP/ai-spend.jsonl"
jq -nc --arg t "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" --argjson usd "$GEMINI_RUN_CAP_USD" --arg run "$GITHUB_RUN_ID" \
  '{t: $t, app: "antojo", k: "gemini", model: "reserved", usd: $usd, run: $run}' >> "$RUNNER_TEMP/ai-spend.jsonl"
echo "reserve=true" >> "$GITHUB_OUTPUT"
