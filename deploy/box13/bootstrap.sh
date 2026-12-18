#!/usr/bin/env bash
# One-time (idempotent) setup of Antojo on box13, run as root from a checkout of this repo:
#
#   bash deploy/box13/bootstrap.sh '<public key line of the CI deploy key>'
#
# The tunnel token, when given, comes on stdin (never on a command line):
#   printf 'TUNNEL_TOKEN=%s\n' "$token" | bash deploy/box13/bootstrap.sh '<key>' --tunnel-token-stdin
#
# After it, every change ships through CI: .github/workflows/ci.yml -> antojo-deploy-gate.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
pubkey=${1:?public key line of the CI deploy key}
token_stdin=${2:-}

id antojo >/dev/null 2>&1 || useradd --system --home-dir /var/lib/antojo --create-home --shell /usr/sbin/nologin antojo
install -d -o antojo -g antojo -m 0755 /opt/antojo /opt/antojo/releases
install -d -o root -g antojo -m 0750 /etc/antojo
[ -f /etc/antojo/secrets.env ] || install -o root -g antojo -m 0640 /dev/null /etc/antojo/secrets.env
if [ ! -d /opt/antojo/repo/.git ]; then
  runuser -u antojo -- env HOME=/var/lib/antojo git clone --quiet --no-checkout https://github.com/eduair94/antojo.git /opt/antojo/repo
fi

install -o root -g root -m 0755 "$here/antojo-deploy-gate" /usr/local/sbin/antojo-deploy-gate
install -o root -g root -m 0644 "$here/antojo.service" /etc/systemd/system/antojo.service
install -o root -g root -m 0644 "$here/cloudflared-antojo.service" /etc/systemd/system/cloudflared-antojo.service
systemctl daemon-reload
systemctl enable antojo >/dev/null 2>&1

line="restrict,command=\"/usr/local/sbin/antojo-deploy-gate\" $pubkey"
grep -qxF "$line" /root/.ssh/authorized_keys || printf '%s\n' "$line" >>/root/.ssh/authorized_keys

if [ "$token_stdin" = --tunnel-token-stdin ]; then
  umask 077
  cat >/etc/cloudflared/antojo-tunnel.env
  chmod 600 /etc/cloudflared/antojo-tunnel.env
  systemctl enable --now cloudflared-antojo >/dev/null 2>&1
  systemctl restart cloudflared-antojo
fi
echo "bootstrap done: gate $(sha256sum /usr/local/sbin/antojo-deploy-gate | cut -c1-12), unit $(systemctl is-enabled antojo), tunnel $(systemctl is-active cloudflared-antojo 2>/dev/null || true)"
