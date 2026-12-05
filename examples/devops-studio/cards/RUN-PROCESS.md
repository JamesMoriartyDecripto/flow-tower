# RUN-PROCESS · How do we run the app directly on a VM?

- **Area**: runtime
- **Owner**: runtime
- **Related checks**: DOP11, DOP16, DOP35, DOP38, DOP39, DOP42
- **Last checked**: 2026-12-04

## Short answer
This card applies only if [RUN-WHERE](RUN-WHERE.md) chose a VM (step 3-4); at tier 0-1 the default is a PaaS,
where the platform runs the process. On a Linux VM, run the app as a **systemd service**: a dedicated non-root user, `Restart=on-failure` with a
start limit, sandboxing (`NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`), secrets
through `LoadCredential=` or a root-only `EnvironmentFile=`, logs to the journal with a size cap, and a
reverse proxy (Caddy or nginx) in front for TLS. systemd is already on the host and needs no extra daemon.
Use **pm2** only for a Node.js team that already knows it, started by systemd, with a non-root user and
`max_restarts`. The runtime version is pinned in the repo and the same as CI. Move to containers
([RUN-CONTAINERS](RUN-CONTAINERS.md)) when several apps or runtimes share a host or deploys need to be
identical across hosts.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | **systemd unit** per process + reverse proxy (Caddy for automatic HTTPS, or nginx + certbot) on one VM | 1-3 processes, one runtime, Linux skills | the VM: 5-50 | one person who reads `journalctl` and patches the OS | hours |
| 2 | **pm2 under systemd** (Node.js), cluster mode for multi-core | Node team already on pm2, needs zero-downtime `pm2 reload` on one host | same | Node developer | hours |
| 3 | **Same unit on 2+ VMs behind a load balancer**, deployed by a script, Ansible or Kamal | `99.9%`, a VM shop | 50-500 | `99.9%` around the clock needs redundancy that heals without a human (two VMs behind a health-checked load balancer) plus a business-hours promise, or a staffed rotation ([PROC-TEAM](PROC-TEAM.md)); never one part-time person | days |
| 4 | **Golden image** (Packer) or OS package per release, VMs replaced not patched | many VMs, audited change | 200+ | ops person with IaC | weeks |
| next | containers ([RUN-CONTAINERS](RUN-CONTAINERS.md)) or a PaaS ([RUN-WHERE](RUN-WHERE.md)) | several runtimes per host, drift between hosts | | | |

Alternatives at step 1-2: supervisord, runit or the language's own manager (gunicorn/uvicorn workers, Puma)
under systemd. Avoid `nohup`, `screen`, `tmux` or `forever` for production: nothing restarts them at boot
with limits.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| On a PaaS ([RUN-WHERE](RUN-WHERE.md) step 1-2) | n/a | the platform restarts, logs and drains the process; keep graceful shutdown and the pinned runtime |
| Tier 0 · prototype, if RUN-WHERE chose a VM | 1 | one unit file, restart on crash, HTTPS by Caddy |
| Tier 1 · first customers, if RUN-WHERE chose a VM | 1 hardened (below), outside uptime probe, the database apart from the host and managed (self-run only with budget `<100`, Linux skills and a tested restore, [COST-TCO](COST-TCO.md)), backups ([DATA-BACKUPS](DATA-BACKUPS.md)) | recover in hours, know when it is down |
| Tier 2 · growth, if RUN-WHERE chose a VM | 3 | no single VM whose loss is an outage |
| Tier 3 · enterprise or regulated, if RUN-WHERE chose a VM | 4, or containers on a managed service | immutable, reviewed artifacts; CIS-hardened images; change records |
| Node.js team on pm2 | 2, pm2 started by `pm2 startup systemd` as a non-root user | keep what works, add the limits |
| No Linux skills | do not run a VM: PaaS ([RUN-WHERE](RUN-WHERE.md)) | patching and TLS will be skipped |

## Move up when
- **More than one runtime or major version on a host**, or "works on host A not on B": containers.
- **A host loss caused an outage you had promised against**: step 3 (two VMs, a load balancer, health checks).
- **Deploys take more than about 15 minutes of manual steps** or differ by host: script them (Kamal,
  Ansible), then step 4. The 15 minutes is engineering judgement.
- **An auditor asks how a host was built**: step 4 (image built in CI, versioned, CIS benchmark).

## Do not adopt when
- **pm2 as root, or pm2 without a unit that starts it at boot**: one more daemon to trust; systemd alone does
  restart, limits, logs and sandboxing.
- **`Restart=always` with no start limit change and no alert**: the default limit (5 starts in 10 s) stops
  retrying silently; combine restarts with a `OnFailure=` alert or an outside probe.
- **Hand-edited production hosts**: put the unit, proxy config and setup script in the repo (DOP42).
- **pm2 cluster mode for a non-Node process**: it falls back to fork mode.

## Minimum good setup
The unit lives in the repo (for example `deploy/app.service`) and is copied to `/etc/systemd/system/`.

```ini
# systemd reads "#" only at the start of a line: never put a comment after a value.
[Unit]
Description=example API
After=network-online.target
Wants=network-online.target
# give up after 5 failed starts in 5 minutes (defaults: 5 in 10 s), then run the alert unit,
# a template unit you write (for example one that posts to the on-call channel)
StartLimitIntervalSec=300
StartLimitBurst=5
OnFailure=notify-failure@%n.service

[Service]
Type=exec
User=app
Group=app
WorkingDirectory=/opt/app/current
ExecStart=/opt/app/runtime/bin/node server.js
# root-owned, mode 0600, non-secret config
EnvironmentFile=/etc/app/app.env
# secrets: the app reads $CREDENTIALS_DIRECTORY/db-password
LoadCredential=db-password:/etc/app/secrets/db-password
Restart=on-failure
# exponential backoff from 2 s to 60 s in 5 steps
RestartSec=2s
RestartSteps=5
RestartMaxDelaySec=60s
# the app must drain within this (default 90 s), then SIGKILL
TimeoutStopSec=30s
KillSignal=SIGTERM
# sandboxing: check with `systemd-analyze security app.service`
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
RestrictNamespaces=yes
LockPersonality=yes
CapabilityBoundingSet=
SystemCallFilter=@system-service
SystemCallArchitectures=native
# /var/lib/app is writable; LogsDirectory only if the app writes files (prefer stdout)
StateDirectory=app
LimitNOFILE=65536
# illustrative: size from real use
MemoryMax=1G

[Install]
WantedBy=multi-user.target
```

Notes on the settings:
- **Secrets**: systemd's documentation says not to pass secrets with `Environment=` (visible over D-Bus,
  inherited by children). Use `LoadCredential=` or at least a root-only `EnvironmentFile=`.
- **`MemoryDenyWriteExecute=yes`** breaks JIT runtimes (Node.js/V8, JVM, PyPy): leave it off for them.
- **`DynamicUser=yes`** is an option for stateless services; UIDs are recycled, so keep state in
  `StateDirectory=`.
- **Restart limits**: systemd defaults are `Restart=no`, `RestartSec=100ms`, 5 starts per 10 s
  (`DefaultStartLimitBurst`, `DefaultStartLimitIntervalSec`), stop timeout 90 s. Set them explicitly.
- **Bind to loopback** (`127.0.0.1:3000`) and let the proxy face the internet; open 80 and 443 to
  the internet, and 22 only from a tunnel, VPN or admin IPs ([SEC-NETWORK](SEC-NETWORK.md) step 2).

**Graceful shutdown** (DOP38): on SIGTERM, stop accepting connections, finish in-flight requests, close the DB
pool, exit within `TimeoutStopSec`. systemd then sends SIGKILL. Under pm2 the default signal is SIGINT and the
kill timeout 1.6 s: handle SIGINT like SIGTERM and raise `kill_timeout`. After `max_restarts` (16 by default) crashes in a row,
each within `min_uptime` of starting, pm2 marks the app `errored` and stops restarting it: alert on that
state.

**pm2** (step 2), `ecosystem.config.cjs` in the repo:
```js
module.exports = { apps: [{
  name: 'api', script: 'server.js', exec_mode: 'cluster', instances: 2,
  max_restarts: 10, min_uptime: '10s', exp_backoff_restart_delay: 100,
  kill_timeout: 10000, wait_ready: true, listen_timeout: 10000,
  max_memory_restart: '800M', time: true,
  env: { NODE_ENV: 'production' }, // secrets from the environment, not this file
}] }
```
Start it at boot as the app user: `pm2 startup systemd -u app --hp /srv/app`, then `pm2 save`. Rotate its
files with `pm2-logrotate` (defaults 10 MB, 30 files, daily, not compressed), or log to stdout only.

**Logs** (DOP35): write JSON lines to stdout; the journal stores them. journald defaults cap disk use at 10%
of the filesystem (max 4 GB) with no time limit; set `SystemMaxUse=` and `MaxRetentionSec=` in
`/etc/systemd/journald.conf.d/app.conf` to match the retention decision, and ship logs off the host from
tier 1 when there is more than one host, or when logs must survive a rebuild ([OBS-LOGS](OBS-LOGS.md)).

**Runtime version pinning** (DOP39): one source of truth in the repo (`.nvmrc` or `.node-version`,
`engines` in `package.json`, `.python-version`, `.tool-versions`, `go.mod` `toolchain`) read by CI and by the
host install. Install the runtime from a versioned tarball or the vendor's package repo into
`/opt/app/runtime`, not the distribution's default package. Use only Active or Maintenance LTS Node.js lines
for production (v22, v24 and v26 are LTS on 2026-12-04; v20 reached end of life on 2026-04-30). Node.js 27
starts a yearly release cycle.

**Host basics**: unattended security updates, SSH keys only and no root login, SSH reachable only
from a tunnel, VPN or admin IPs, a firewall, time sync, and
the reverse proxy config in the repo. Caddy obtains and renews certificates automatically once DNS points to
the host and ports 80/443 are open.

## Automate
- Deploy script or Kamal/Ansible: upload the release to `/opt/app/releases/<sha>`, switch the `current`
  symlink, `systemctl restart app` (or `pm2 reload api`), check `/readyz`, switch back on failure.
- Security updates: `unattended-upgrades` (Debian/Ubuntu) or `dnf-automatic`. Keep kernel reboots and OS
  major upgrades manual and scheduled.
- `systemd-analyze security app.service` in a CI or host check; fail if the exposure score rises.
- Leave manual: the first creation of the host secrets, OS major upgrades, restoring from backup.

## Where to look
- **In the repo**: `*.service`, `*.socket`, `*.timer`, `deploy/**`, `ops/**`, `ecosystem.config.{js,cjs,json}`,
  `pm2.json`, `Procfile`, `Caddyfile`, `nginx/*.conf`, `ansible/**`, `playbook*.yml`, `config/deploy.yml`
  (Kamal), `packer/*.pkr.hcl`, `.nvmrc`, `.node-version`, `.python-version`, `.ruby-version`,
  `.tool-versions`, `package.json` `engines`, `go.mod` `toolchain`, `.env.example`. Flags: `User=root` or no
  `User=`, `Restart=always` without `StartLimit*`, paths under `/root` or `/home/<other>`, `Environment=` with
  a secret-looking name.
- **Outside the repo** (read-only): `systemctl status app`, `systemctl show app -p User,Restart,NRestarts`,
  `systemd-analyze security app.service`, `journalctl -u app --since -1h`, `journalctl --disk-usage`,
  `pm2 ls`, `pm2 describe api`, `node --version`, `ss -ltnp`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Crash loop hits the start limit | `systemctl status` shows `start-limit-hit`; health probe fails | read `journalctl -u app -n 200`, fix config or roll back the symlink, then `systemctl reset-failed app && systemctl start app` |
| Killed on stop, requests cut | 502s during deploys, `SIGKILL` in the journal | handle SIGTERM, raise `TimeoutStopSec` (pm2 `kill_timeout`) |
| Out of memory | `oom-kill` in `journalctl -k`, restarts | find the leak; `MemoryMax=` keeps it from taking the host |
| Disk full by logs | write errors, app hangs | `journalctl --vacuum-size=`, set `SystemMaxUse=`, rotate pm2 or app logs |
| Certificate expired | browser errors | check Caddy/certbot logs and that port 80 is reachable |
| Runtime drift | works in CI, fails on host | compare `node --version` with `.nvmrc`; reinstall the pinned version |

## Cost levers
- One VM runs several small services as separate units at no extra cost; size the VM from measured memory.
- Two small VMs for `99.9%` cost less than one big one plus downtime; a managed load balancer is the main
  added fee (to verify per provider).
- The cost that grows is people time: script everything you did twice.

## Sources
- [God.js](https://github.com/Unitech/pm2/blob/master/lib/God.js) · PM2 source · `unstable_restarts` against `max_restarts` (default 16), `errored` status (read 2026-12-05)
- [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html) · systemd · Restart=, RestartSec, RestartSteps, TimeoutStopSec, Type=exec/notify, SIGTERM then SIGKILL (read 2026-12-04)
- [systemd.unit](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html) · systemd · StartLimitIntervalSec/Burst in [Unit], StartLimitAction (read 2026-12-04)
- [systemd-system.conf](https://www.freedesktop.org/software/systemd/man/latest/systemd-system.conf.html) · systemd · defaults 90 s stop, 10 s / 5 starts, 100 ms restart (read 2026-12-04)
- [systemd.exec](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html) · systemd · sandboxing options, LoadCredential and the warning against secrets in Environment=, MemoryDenyWriteExecute and JIT (read 2026-12-04)
- [systemd-analyze](https://www.freedesktop.org/software/systemd/man/latest/systemd-analyze.html) · systemd · `security` exposure score and its limits (read 2026-12-04)
- [journald.conf](https://www.freedesktop.org/software/systemd/man/latest/journald.conf.html) · systemd · SystemMaxUse 10% / 4 GB, no time-based retention by default (read 2026-12-04)
- [PM2 restart strategies](https://pm2.keymetrics.io/docs/usage/restart-strategies/) · PM2 · exponential backoff, max_memory_restart (read 2026-12-04)
- [PM2 graceful start and shutdown](https://pm2.keymetrics.io/docs/usage/signals-clean-restart/) · PM2 · SIGINT, 1.6 s kill timeout, wait_ready, 3 s listen timeout (read 2026-12-04)
- [PM2 ecosystem file](https://pm2.keymetrics.io/docs/usage/application-declaration/) · PM2 · max_restarts 16, min_uptime 1 s, uid/gid (read 2026-12-04)
- [pm2-logrotate](https://github.com/keymetrics/pm2-logrotate) · Keymetrics · rotation defaults (read 2026-12-04)
- [Node.js releases](https://nodejs.org/en/about/previous-releases) · Node.js · LTS lines, v20 EOL, production on LTS only (read 2026-12-04)
- [The Twelve-Factor App: Disposability](https://12factor.net/disposability) · 12factor.net · fast start, graceful SIGTERM (read 2026-12-04)
- [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · Caddy · certificates, renewal, requirements (read 2026-12-04)
- [Kamal](https://kamal-deploy.org/) · 37signals · container deploys to plain servers (read 2026-12-04)
