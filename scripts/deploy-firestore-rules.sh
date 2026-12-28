#!/usr/bin/env bash
# Publishes firestore.rules to the Firebase project through the Rules API,
# with the gcloud login of someone who owns the project (no firebase-tools needed).
# Usage: bash scripts/deploy-firestore-rules.sh
set -euo pipefail

PROJECT="${FIREBASE_PROJECT:-cambiouruguay-d69e9}"
RULES="$(dirname "$0")/../firestore.rules"
TOKEN="$(gcloud auth print-access-token)"
API="https://firebaserules.googleapis.com/v1/projects/$PROJECT"
auth=(-H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json")

# Through a pipe: as an argument, Windows writes the accents of the comments in another encoding.
body() { node -e 'const fs=require("fs");process.stdout.write(JSON.stringify({source:{files:[{name:"firestore.rules",content:fs.readFileSync(process.argv[1],"utf8")}]}}))' "$RULES"; }
ruleset="$(body | curl -sf "${auth[@]}" -X POST "$API/rulesets" --data-binary @- | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).name))')"
echo "ruleset: $ruleset"

release="projects/$PROJECT/releases/cloud.firestore"
if curl -sf "${auth[@]}" "$API/releases/cloud.firestore" >/dev/null; then
  curl -sf "${auth[@]}" -X PATCH "$API/releases/cloud.firestore" -d "{\"release\":{\"name\":\"$release\",\"rulesetName\":\"$ruleset\"}}" >/dev/null
else
  curl -sf "${auth[@]}" -X POST "$API/releases" -d "{\"name\":\"$release\",\"rulesetName\":\"$ruleset\"}" >/dev/null
fi
echo "released to $release"
