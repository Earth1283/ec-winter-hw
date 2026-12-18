# Deploy English C

This guide runs one English C server on a Linux host with systemd, Caddy and persistent local storage. Students and teachers use HTTPS. Caddy forwards requests to Node on `127.0.0.1:9004`. SQLite stores accounts and progress separately from each release.

**For a classroom preview**, use [the development instructions](README.md#run) with sample data. **For school accounts**, follow the steps below. The production server requires sign-in and disables the signed-out demo.

[Install](#1-prepare-the-host) | [Check the site](#5-verify-and-activate) | [Back up](#back-up-and-restore) | [Update or roll back](#update-or-roll-back) | [Troubleshoot](#troubleshooting)

## 1. Prepare the host

Use a Debian or Ubuntu host with Bash, sudo, systemd, curl, OpenSSL, Caddy, and a system-wide installation of Node.js 24 or newer with npm. The service cannot use Node installed inside a user's home directory because the unit sets `ProtectHome=yes`.

- Point the school hostname at this host. Replace `english.example.org` below with that hostname. Allow public traffic to Caddy on TCP ports 80 and 443. Keep port 9004 private.
- Run commands from a private copy of the repository as a regular deployment user with sudo access. Keep the same shell open through installation. Stop on any failed command.
- Check which process owns port 9004. If the development preview is using it, stop that preview before starting production or choose another port in both [the service](deploy/english-c.service) and [the Caddy site](deploy/Caddyfile).

```bash
node --version
npm --version
caddy version
sudo ss -ltnp 'sport = :9004'
```

Create the service account once on a new host. If it already exists, verify that it has a matching group and no interactive login.

```bash
sudo useradd --system --user-group --no-create-home \
  --home-dir /var/lib/english-c --shell /usr/sbin/nologin english-c
sudo -u english-c env PATH=/usr/local/bin:/usr/bin:/bin node --version
```

## 2. Supply the question bank and build

**Git excludes the question archive.** Use the same private archive when upgrading so saved answers still reference the correct question IDs. Confirm the school has permission to use the material. The file contains answer keys.

If the checkout already has `data/english.jsonl`, keep it. Otherwise, use **one** of these methods.

- For the filtered English bank, securely transfer the file to the host and run `install -D -m 600 /private/path/english.jsonl data/english.jsonl`.
- For the original mixed archive, run `npm run bundle -- /private/path/questions.jsonl`. This writes the Reading and Writing records to `data/english.jsonl`.

Build and test outside the live release. The suite expects the current 1,845-question archive. It builds `dist/` and starts disposable servers with separate test databases.

```bash
test -s data/english.jsonl
npm ci --include=dev
npx playwright install chromium
npm test
npm audit --omit=dev
```

If Chromium is already installed, you can skip the download and run `CHROMIUM=/path/to/chromium npm test`. If browser libraries are missing, run the browser tests on a build host with those libraries and transfer the tested build with its matching source files.

## 3. Stage a release

Run this step for every release. It copies the server, built client and archive into a new directory. Preview accounts, local configuration and browser tests stay in the checkout.

```bash
stage=$(mktemp -d)
release="/opt/english-c-releases/$(date -u +%Y%m%dT%H%M%SZ)"
cp package.json package-lock.json server.js config.js accounts.js backup.mjs \
  bonus.js irt.js math-bank.js practice-review.js verona.js "$stage/"
cp -R dist "$stage/"
install -D -m 600 data/english.jsonl "$stage/data/english.jsonl"
(cd "$stage" && npm ci --omit=dev)
sudo install -d -m 755 /opt/english-c-releases
sudo cp -aT "$stage" "$release"
sudo chown -R root:english-c "$release"
sudo chmod -R u=rwX,g=rX,o= "$release"
sudo -u english-c test -r "$release/data/english.jsonl"
sudo -u english-c test -r "$release/dist/index.html"
printf 'Staged %s\n' "$release"
```

Record the release path. Remove the temporary staging directory after checking its location. It holds a private copy of the archive. For an existing installation, continue at [Update or roll back](#update-or-roll-back).

## 4. Start the service and enable HTTPS

On first installation, create the release link and install the supplied unit. If `/opt/english-c` already exists, inspect it before proceeding. The unit creates `/var/lib/english-c` with mode `0700` and uses that directory for SQLite and the initial activation file.

```bash
sudo ln -sT "${release:?Set the staged release path}" /opt/english-c
sudo install -m 644 deploy/english-c.service /etc/systemd/system/english-c.service
sudo systemd-analyze verify /etc/systemd/system/english-c.service
sudo systemctl daemon-reload
sudo systemctl enable --now english-c
sudo systemctl status english-c --no-pager
curl --fail --retry 5 --retry-connrefused http://127.0.0.1:9004/healthz
```

Expect `OK`. A direct HTTP request to the app root will return `400` because production expects HTTPS through the proxy.

Use `sudoedit /etc/caddy/Caddyfile` to add the following site block. Preserve any unrelated sites. If the hostname already has a block, edit it in place.

```caddyfile
english.example.org {
    reverse_proxy 127.0.0.1:9004
}
```

Validate the full configuration before applying it. If Caddy is already running, reload it. For a first start, use `sudo systemctl enable --now caddy` instead of the reload command.

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

With another proxy, forward all paths to the loopback listener. Set `X-Forwarded-Proto` and `X-Forwarded-For` from the incoming connection and discard untrusted client values. Serve the site through the app. Never expose the project directory, question bank or SQLite files as a static site.

## 5. Verify and activate

Replace the hostname before running these checks from a device that can reach the site.

```bash
site=https://english.example.org
curl -fsS "$site/healthz"
curl -fsS "$site/api/state"
curl -sS -o /dev/null -w '%{http_code}\n' "$site/api/staff"
curl -sS -o /dev/null -w '%{http_code}\n' "$site/data/english.jsonl"
```

Expect `OK`, `{"signInRequired":true}`, `401` and `404`, in order. Open `/#teacher` in a private browser window and confirm that it shows Sign in.

1. In a private terminal on the server, run `sudo cat /var/lib/english-c/lead-activation.txt`. Keep the code out of logs, screenshots and shared chat.
2. Open `https://english.example.org/#activate` on the school domain. Enter the lead username and code, then choose a password. The code expires after 14 days. Successful activation removes the file.
3. In **Students**, create a teacher assigned to one test section. Confirm that the teacher sees students in that section and cannot see a student from another section.
4. Activate a test student in a separate browser. Submit an answer, save and exit, then sign in again. Check that the session resumes and the teacher sees the updated count. Verify that the student cannot open staff pages or see their level.

Before assigning work, review the [bonus rules](README.md#practice-review-and-optional-exercises) with staff. The 45-second pause applies to all qualifying students. Answer speed and accuracy alone do not establish cheating. Custom question imports currently support validation and preview only.

## Configuration reference

| Setting | Supplied service | Effect |
| --- | --- | --- |
| `NODE_ENV` | `production` | Requires sign-in, secure cookies and a local HTTPS proxy. |
| `PORT` | `9004` | Binds to loopback. Match the proxy upstream and health checks. |
| `EC_PRIVATE` | `/var/lib/english-c` | Holds `english.sqlite`, WAL files, activation credentials and backups. |
| `EC_ARCHIVE` | Unset | Reads `data/english.jsonl` from the release. If you move it, also update the unit's `ConditionPathExists` for the archive. |

For a manual production launch, run `EC_PRIVATE=/var/lib/english-c npm run start:prod` as the service account from the release directory with the systemd service stopped. Use only one process per database. Without an explicit `EC_PRIVATE`, manual production runs use `private/production` relative to the working directory. The preview uses `private`.

## Back up and restore

After lead activation, run this command from the host and schedule it according to school policy. The app can stay online.

```bash
sudo -u english-c env --chdir=/opt/english-c \
  NODE_ENV=production EC_PRIVATE=/var/lib/english-c node backup.mjs
```

The command prints the path to a new SQLite snapshot under `/var/lib/english-c/backups/`. It includes committed WAL changes, removes sessions from the copy and checks database integrity. Keep encrypted off-host copies of the snapshot and matching archive. Record the release version and restrict access to student data and credential hashes. Check that scheduled backups succeed and expire old copies under the school's retention policy.

**Practice a restore on an isolated host first.** Restoring replaces current progress with the snapshot. For a live recovery, take a fresh backup if possible and arrange downtime.

1. Put the chosen snapshot outside the state directory, for example at `/root/restore/english.sqlite`. Verify its source and select the matching release and question bank.
2. Stop the service and preserve the entire old state directory, including its WAL and SHM files. Keep the old directory until you have verified recovery.
3. Install only the chosen database into a clean state directory. Never combine it with WAL or SHM files from the old database.

```bash
sudo test -s /root/restore/english.sqlite
sudo systemctl stop english-c
sudo mv -T /var/lib/english-c "/var/lib/english-c.saved-$(date -u +%Y%m%dT%H%M%SZ)"
sudo install -d -o english-c -g english-c -m 700 /var/lib/english-c
sudo install -o english-c -g english-c -m 600 \
  /root/restore/english.sqlite /var/lib/english-c/english.sqlite
sudo systemctl start english-c
```

Repeat the health and sign-in checks. Verify recent practice and goals against the snapshot date. All users must sign in again.

## Update or roll back

1. Build and stage the next release using steps 2 and 3. Keep the previous release and its matching archive. Run the backup command above.
2. Check that `/opt/english-c` is a symlink and that `$release` points to the new directory. Record the previous path outside the shell.
3. Switch releases during a maintenance window. If the unit has changed, install and verify it again and run `sudo systemctl daemon-reload` before starting the service.

```bash
test -L /opt/english-c
previous=$(readlink -f /opt/english-c)
printf 'Previous %s\nNew %s\n' "$previous" "$release"
sudo -u english-c test -r "${release:?Set the staged release path}/dist/index.html"
sudo systemctl stop english-c
sudo ln -sfnT "$release" /opt/english-c
sudo systemctl start english-c
curl --fail --retry 5 --retry-connrefused http://127.0.0.1:9004/healthz
```

Repeat the public checks in step 5. If the new release fails and the previous version supports the current database, switch back using the recorded path. Restore the previous unit as well if it changed.

```bash
sudo -u english-c test -r "${previous:?Set the previous release path}/dist/index.html"
sudo systemctl stop english-c
sudo ln -sfnT "$previous" /opt/english-c
sudo systemctl start english-c
```

If an update changed the database incompatibly, review the [restore procedure](#back-up-and-restore) before starting older code. Rolling back the database loses work since the backup.

## Troubleshooting

Start with `sudo journalctl -u english-c -n 80 --no-pager` and `sudo journalctl -u caddy -n 80 --no-pager`. Keep logs private.

| Symptom | What to check |
| --- | --- |
| Unit skipped or inactive | Verify the release symlink and both `ConditionPathExists` paths. A fresh Git checkout lacks the archive and built client. |
| `node` missing or SQLite fails to load | Check the system Node version as `english-c` using step 1. |
| `EADDRINUSE` or HTTP 502 | Check the listener with `sudo ss -ltnp 'sport = :9004'`. Confirm that the running process is the production service and the proxy points to the same port. |
| “Use the HTTPS proxy” | Use the public HTTPS hostname and verify that the proxy forwards the original protocol. |
| Demo accounts appear | Check `NODE_ENV` and the proxy target. Stop entering real data until the signed-out state check passes. |
| Unexpected empty roster or fresh activation file | Stop and verify `EC_PRIVATE` and the mounted storage before activating a new lead. Check for an existing database in the previous state directory. |
| Lead code missing or expired | Check whether activation already succeeded. The initial code is created only when there is no lead account. Preserve the database and contact the administrator for recovery. |
