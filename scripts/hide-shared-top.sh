#!/usr/bin/env bash
# Takes a top somebody shared off the site, or puts it back, with the gcloud
# login of someone who owns the Firebase project. Its page is gone within a
# minute and its picture within ten; the author cannot publish it again there.
# Usage: bash scripts/hide-shared-top.sh https://antojate.uy/tops/compartido/<address>
#        bash scripts/hide-shared-top.sh <the same link> --show
# An account that keeps at it: Firebase console > Authentication > disable it.
set -euo pipefail

PROJECT="${FIREBASE_PROJECT:-cambiouruguay-d69e9}"
address="${1:-}"
address="${address%%[?#]*}"
address="${address##*/}"
if ! [[ "$address" =~ ^([0-9a-f]{20})-[a-z0-9]{10}$ ]]; then
  echo "Not the link of a shared top. Usage: bash scripts/hide-shared-top.sh <link> [--show]" >&2
  exit 1
fi
document="${BASH_REMATCH[1]}"
hidden=true
[ "${2:-}" = "--show" ] && hidden=false

TOKEN="$(gcloud auth print-access-token)"
# currentDocument.exists: a mistyped address must fail, not create a document.
curl -sf -o /dev/null -X PATCH \
  -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json" \
  "https://firestore.googleapis.com/v1/projects/$PROJECT/databases/(default)/documents/antojo_shared_tops/$document?updateMask.fieldPaths=hidden&currentDocument.exists=true" \
  -d "{\"fields\":{\"hidden\":{\"booleanValue\":$hidden}}}" || { echo "Firestore refused, or there is no such top." >&2; exit 1; }
echo "$address: hidden=$hidden"
