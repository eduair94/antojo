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
# Only the first attempt of a run may use Gemini (taxonomy.yml): "Re-run all
# jobs" hides the artifacts of the earlier attempts, so a second one cannot
# know what the first spent. When it cannot, it counts the whole cap once.
#
# Writes known=true to the step's outputs when there is a ledger to upload;
# without it Gemini stays closed.
set -euo pipefail
trap 'echo "::warning::The spend of earlier runs could not be read: Gemini stays closed in this one."' ERR

ledger=.cache/taxonomy/ai-spend.jsonl
mkdir -p .cache/taxonomy

pages=''
for name in ai-spend ai-spend-reserved; do
  pages+=$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/artifacts?name=$name&per_page=100")
done
# Only this repository's main counts: a fork's run can upload an artifact with these names too.
ours=$(jq -cs '[.[].artifacts[] | select((.expired | not) and .workflow_run.head_branch == "main" and .workflow_run.head_repository_id == .workflow_run.repository_id)]' <<< "$pages")
id=$(jq -r 'max_by([.created_at, .id]) | .id // empty' <<< "$ours")
if [ -n "$id" ]; then
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$RUNNER_TEMP/ai-spend.zip"
  unzip -o "$RUNNER_TEMP/ai-spend.zip" -d .cache/taxonomy
fi
echo "Spend ledger: ${id:-none yet}"
# Always a file: the real figures of a run that paid nothing also take the place of its reservation.
touch "$ledger"

whole_cap() {
  jq -nc --arg t "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" --argjson usd "$GEMINI_RUN_CAP_USD" --arg run "$GITHUB_RUN_ID" \
    '{t: $t, app: "antojo", k: "gemini", model: "reserved", usd: $usd, run: $run}'
}
if [ "$GITHUB_RUN_ATTEMPT" = 1 ]; then
  cp "$ledger" "$RUNNER_TEMP/ai-spend.jsonl"
  whole_cap >> "$RUNNER_TEMP/ai-spend.jsonl"
else
  echo "::warning::A repeated run does not use Gemini: start a new one for that."
  seen=$(jq --arg run "$GITHUB_RUN_ID" 'any(.[]; (.workflow_run.id | tostring) == $run)' <<< "$ours")
  if [ "$seen" != true ] && ! grep -q "\"run\":\"$GITHUB_RUN_ID\"" "$ledger"; then
    whole_cap >> "$ledger"
  fi
  cp "$ledger" "$RUNNER_TEMP/ai-spend.jsonl"
fi
echo "known=true" >> "$GITHUB_OUTPUT"
