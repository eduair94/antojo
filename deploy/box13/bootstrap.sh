#!/usr/bin/env bash
# One-time (idempotent) setup of Antojo on box13, run as root from a checkout of this repo:
#
#   bash deploy/box13/bootstrap.sh '<public key line of the CI deploy key>'
#
# The tunnel token, when given, comes on stdin (never on a command line):
#   printf 'TUNNEL_TOKEN=%s\n' "$token" | bash deploy/box13/bootstrap.sh '<key>' --tunnel-token-stdin
#
# It interrupts nothing: units and the gate are installed, and the slots start with the next deploy.
# After it, every change ships through CI: .github/workflows/ci.yml -> antojo-deploy-gate.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
pubkey=${1:?public key line of the CI deploy key}
token_stdin=${2:-}

# The box's nginx package brings the binary; its own service belongs to other apps. The entrance's
# configuration is tried before anything is installed, with stand-ins for what only exists later.
[ -x /usr/sbin/nginx ] || { echo "nginx is not installed" >&2; exit 1; }
trial=$(mktemp -d)
trap 'rm -rf "$trial"' EXIT
sed -e 's#include /etc/antojo/upstream.conf;#server 127.0.0.1:3422;#' -e "s#/run/antojo-front#$trial#" "$here/nginx.conf" >"$trial/nginx.conf"
/usr/sbin/nginx -e stderr -t -q -c "$trial/nginx.conf"

id antojo >/dev/null 2>&1 || useradd --system --home-dir /var/lib/antojo --create-home --shell /usr/sbin/nologin antojo
install -d -o antojo -g antojo -m 0755 /opt/antojo /opt/antojo/releases
install -d -o root -g root -m 0755 /opt/antojo/slots
install -d -o root -g antojo -m 0750 /etc/antojo
[ -f /etc/antojo/secrets.env ] || install -o root -g antojo -m 0640 /dev/null /etc/antojo/secrets.env
if [ ! -d /opt/antojo/repo/.git ]; then
  runuser -u antojo -- env HOME=/var/lib/antojo git clone --quiet --no-checkout https://github.com/eduair94/antojo.git /opt/antojo/repo
fi

install -o root -g root -m 0755 "$here/antojo-deploy-gate" /usr/local/sbin/antojo-deploy-gate
install -o root -g root -m 0644 "$here/nginx.conf" /etc/antojo/nginx.conf
install -o root -g root -m 0644 "$here/antojo@.service" "$here/antojo-front.service" /etc/systemd/system/
install -o root -g root -m 0644 "$here/cloudflared-antojo.service" /etc/systemd/system/cloudflared-antojo.service
systemctl daemon-reload
# Applies a changed nginx.conf; before the first deploy there is no entrance yet.
if systemctl is-active --quiet antojo-front; then systemctl reload antojo-front; fi

line="restrict,command=\"/usr/local/sbin/antojo-deploy-gate\" $pubkey"
grep -qxF "$line" /root/.ssh/authorized_keys || printf '%s\n' "$line" >>/root/.ssh/authorized_keys

if [ "$token_stdin" = --tunnel-token-stdin ]; then
  umask 077
  cat >/etc/cloudflared/antojo-tunnel.env
  chmod 600 /etc/cloudflared/antojo-tunnel.env
  systemctl enable --now cloudflared-antojo >/dev/null 2>&1
  systemctl restart cloudflared-antojo
fi
echo "bootstrap done: gate $(sha256sum /usr/local/sbin/antojo-deploy-gate | cut -c1-12), entrance $(systemctl is-active antojo-front || true), tunnel $(systemctl is-active cloudflared-antojo 2>/dev/null || true)"
