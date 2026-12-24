#!/usr/bin/env bash
# Tests the deploy for real (systemd, nginx, the installed gate) with a stand-in site: visitors keep coming
# while releases change, and none may see an error. Needs root and writes to /opt, /etc and systemd, so it
# only runs on a disposable machine: .github/workflows/deploy-test.yml.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] && [ "$(id -u)" = 0 ] || { echo "only on a disposable CI machine, as root" >&2; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
box=$(dirname "$here")
origin=/srv/antojo-origin
unset XDG_CONFIG_HOME
export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.com GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.com

step() { echo; echo "== $*"; }
fail() {
  echo "FAILED: $*" >&2
  journalctl -u antojo-front -u 'antojo@*' -n 60 --no-pager >&2 || true
  exit 1
}
same() { [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"; }
get() { curl -fsS --max-time 20 "http://127.0.0.1:3424$1"; }
slot() { sed 's/[^0-9]*127.0.0.1:\([0-9]*\);/\1/' /etc/antojo/upstream.conf; }
live() { get /api/health | sed 's/.*"commit":"\([0-9a-f]*\)".*/\1/'; }

# A commit on main whose version is $1.
release() {
  printf '%s\n' "$1" >"$origin/version.txt"
  git -C "$origin" add -A
  git -C "$origin" commit --quiet -m "$1"
  git -C "$origin" rev-parse HEAD
}
# Runs the installed gate as the deploy key would; $1 is the exit code it must give, $4 the catalog key.
gate() {
  local code=0
  printf 'CATALOG_API_KEY=%s\n' "${4:-one}" | SSH_ORIGINAL_COMMAND="$2${3:+ $3}" /usr/local/sbin/antojo-deploy-gate || code=$?
  same "exit code of $2" "$1" "$code"
}
visitors() { node "$here/traffic.mjs" >"$1" 2>&1 & visitors=$!; sleep 14; }
visitors_leave() { local code=0; kill "$visitors"; wait "$visitors" || code=$?; cat "$1"; return "$code"; }

step "set up"
mkdir -p "$origin/deploy/box13" "$origin/public" /root/.ssh
cp "$here/app.mjs" "$origin/"
touch "$origin/public/.keep"
echo 'NODE_ENV=production' >"$origin/deploy/box13/production.env"
echo '{"name":"stand-in","version":"1.0.0","private":true,"scripts":{"build":"node app.mjs build"}}' >"$origin/package.json"
(cd "$origin" && npm install --package-lock-only --ignore-scripts --silent)
git -C "$origin" init --quiet --initial-branch=main
a=$(release a)
git config --system --add safe.directory '*'
useradd --system --home-dir /var/lib/antojo --create-home --shell /usr/sbin/nologin antojo
install -d -o antojo -g antojo /opt/antojo
runuser -u antojo -- git clone --quiet --no-checkout "$origin" /opt/antojo/repo
bash "$box/bootstrap.sh" 'ssh-ed25519 AAAAtest test'

step "first release"
gate 0 deploy "$a"
same "live" "$a" "$(live)"
same "what the site receives" 'antojate.uy /host?q=a%2Fb//c' "$(curl -fsS -H 'Host: antojate.uy' 'http://127.0.0.1:3424/host?q=a%2Fb//c')"
# Again, now with a site running, as after a change of the gate or the units.
bash "$box/bootstrap.sh" 'ssh-ed25519 AAAAtest test'

step "the move from the single unit of before: its release goes on, untouched"
systemctl disable --now --quiet antojo-front antojo@3422
rm /etc/antojo/upstream.conf
systemd-run --quiet --unit antojo-old --uid antojo --working-directory /opt/antojo/current \
  --setenv PORT=3420 --setenv HOSTNAME=127.0.0.1 /usr/local/bin/node server.js
touch "/opt/antojo/releases/$a/not-built-again"
gate 0 deploy "$a"
[ -f "/opt/antojo/releases/$a/not-built-again" ] || fail "the release in use was built over"
same "live" "$a" "$(live)"
curl -fsS http://127.0.0.1:3420/ >/dev/null || fail "the single unit stopped answering"
systemctl stop antojo-old || true

step "visitors arrive and stay through the next steps"
log=$(mktemp)
visitors "$log"

step "second release"
b=$(release b)
gate 0 deploy "$b"
same "live" "$b" "$(live)"
same "a script of the release before" '// a' "$(get /_next/static/a.js)"
same "a script of the live release" '// b' "$(get /_next/static/b.js)"
same "a script nobody has" 404 "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3424/_next/static/x.js)"
same "slots running" 1 "$(systemctl list-units --no-legend --state=active 'antojo@*' | wc -l)"

step "a release whose pages fail, and one that does not build"
gate 1 deploy "$(release broken)"
same "live after the broken release" "$b" "$(live)"
gate 1 deploy "$(release no-build)"
same "live after the failed build" "$b" "$(live)"

step "a new value of a secret"
gate 0 deploy "$b" two
same "the setting" two "$(get /setting)"
same "live" "$b" "$(live)"

step "a new secret with a release that fails: the live one keeps its own, and a retry applies it"
gate 1 deploy "$(release broken-again)" three
grep -qx 'CATALOG_API_KEY=two' "/etc/antojo/secrets-$(slot).env" || fail "the live slot would start with the new value"
gate 0 deploy "$b" three
same "the setting after the retry" three "$(get /setting)"

step "an entrance that refuses the switch"
cp /etc/antojo/nginx.conf /tmp/nginx.conf
echo 'not nginx' >>/etc/antojo/nginx.conf
gate 1 deploy "$(release refused)" three
same "live after the refused switch" "$b" "$(live)"
cp /tmp/nginx.conf /etc/antojo/nginx.conf

step "third release, after the failed ones"
c=$(release c)
gate 0 deploy "$c" two
same "live" "$c" "$(live)"
same "a script of two releases before" '// a' "$(get /_next/static/a.js)"
gate 0 deploy "$c" two
gate 126 deploy "$b" two
gate 126 'rm -rf /'
gate 0 status

step "the visitors' account"
visitors_leave "$log" || fail "visitors saw errors"

step "after a restart of the machine: only the live slot starts"
same "enabled slots" 1 "$(for p in 3422 3423; do systemctl is-enabled "antojo@$p" 2>/dev/null || true; done | grep -c '^enabled')"
same "the live one" enabled "$(systemctl is-enabled "antojo@$(slot)")"
same "the entrance" enabled "$(systemctl is-enabled antojo-front)"

step "the visitors do notice a cut (otherwise this test proves nothing)"
visitors "$log"
systemctl restart "antojo@$(slot)"
if visitors_leave "$log" >/dev/null; then fail "a restart in place went unnoticed"; fi
echo "noticed: $(head -n 1 "$log")"

step "a stopped site is left alone"
d=$(release d)
systemctl stop "antojo@$(slot)"
gate 3 deploy "$d" two
systemctl start "antojo@$(slot)"
systemctl stop antojo-front
gate 3 deploy "$d" two
echo; echo "all passed"
