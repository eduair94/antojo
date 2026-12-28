#!/usr/bin/env bash
# Takes a top somebody shared off the site, or puts it back, with the gcloud
# login of someone who owns the Firebase project. Its page is gone within a
# minute (five at worst) and its picture within ten; the author cannot publish
# it again there. The document may hold another top by now: then it stops.
# Usage: bash scripts/hide-shared-top.sh https://antojate.uy/tops/compartido/<address>
#        bash scripts/hide-shared-top.sh <the same link> --show
# An account that keeps at it: Firebase console > Authentication > disable it.
set -euo pipefail

PROJECT="${FIREBASE_PROJECT:-cambiouruguay-d69e9}"
address="${1:-}"
address="${address%%[?#]*}"
address="${address##*/}"
if ! [[ "$address" =~ ^([0-9a-f]{20})-([a-z0-9]{10})$ ]]; then
  echo "Not the link of a shared top. Usage: bash scripts/hide-shared-top.sh <link> [--show]" >&2
  exit 1
fi
document="${BASH_REMATCH[1]}"
key="${BASH_REMATCH[2]}"
hidden=true
[ "${2:-}" = "--show" ] && hidden=false

# FIRESTORE_API and ACCESS_TOKEN: for its test (tests/hide-shared-top.test.ts).
TOKEN="${ACCESS_TOKEN:-$(gcloud auth print-access-token)}"
URL="${FIRESTORE_API:-https://firestore.googleapis.com}/v1/projects/$PROJECT/databases/(default)/documents/antojo_shared_tops/$document"
headers=(-H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json")

there="$(curl -sf "${headers[@]}" "$URL?mask.fieldPaths=key" | tr -d ' \r\n')" || { echo "Firestore refused, or nothing is shared there any more." >&2; exit 1; }
if [[ "$there" != *"\"key\":{\"stringValue\":\"$key\"}"* ]]; then
  echo "That link is of a top no longer shared: its place holds another one now. Nothing changed." >&2
  exit 1
fi
[[ "$there" =~ \"updateTime\":\"([0-9TZ:.-]+)\" ]] || { echo "Firestore's answer has no date. Nothing changed." >&2; exit 1; }

# updateTime: refused if its author changed the document since it was read.
curl -sf -o /dev/null -X PATCH "${headers[@]}" "$URL?updateMask.fieldPaths=hidden&currentDocument.updateTime=${BASH_REMATCH[1]}" \
  -d "{\"fields\":{\"hidden\":{\"booleanValue\":$hidden}}}" || { echo "Firestore refused: it may have just changed. Try again." >&2; exit 1; }
echo "$address: hidden=$hidden"
