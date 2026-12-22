#!/usr/bin/env bash
# Installed once by the administrator; never replaced automatically from Git.
set -Eeuo pipefail
umask 077
root=/opt/budgetapp
config=/etc/budgetapp.env
exec 9>/run/lock/budgetapp-update.lock
flock -n 9 || exit 0
test -r "$config"
export GIT_TERMINAL_PROMPT=0
git -C "$root/repo" fetch --prune origin main
revision=$(git -C "$root/repo" rev-parse --verify 'origin/main^{commit}')
previous=$(cat "$root/current" 2>/dev/null || true)
[[ "$revision" != "$previous" ]] || exit 0
release="$root/releases/$revision"
mkdir -p "$release"
git -C "$root/repo" archive "$revision" | tar -x -C "$release"
test -f "$release/package-lock.json"
test -f "$release/deploy/lan/compose.yaml"

# Tests and compilation finish before the running application is touched.
docker build --target verify -t "budgetapp-verify:$revision" "$release"
docker build -t "budgetapp:$revision" "$release"
compose() {
  local version=$1
  shift
  BUDGETAPP_IMAGE="budgetapp:$version" docker compose --project-name budgetapp \
    --env-file "$config" -f "$root/releases/$version/compose.yaml" \
    -f "$root/releases/$version/deploy/lan/compose.yaml" "$@"
}

if [[ -n "$previous" ]]; then
  # Consistent logical export while SQLite remains open. Never overwrite backups.
  compose "$previous" exec -T budgetapp node --input-type=module -e '
    import {mkdirSync, writeFileSync} from "node:fs";
    import {DatabaseSync, backup} from "node:sqlite";
    import {openBudgetDatabase} from "./server/database.mjs";
    const directory = process.env.DATA_DIR + "/backups";
    mkdirSync(directory, {recursive:true, mode:0o700});
    const prefix = directory + "/" + Date.now();
    const snapshot = new DatabaseSync(process.env.DATA_DIR + "/budget.sqlite");
    try { await backup(snapshot, prefix + ".sqlite"); }
    finally { snapshot.close(); }
    const db = openBudgetDatabase(process.env.DATA_DIR + "/budget.sqlite");
    try {
      const {bundle} = db.read();
      if (bundle) {
        writeFileSync(prefix + ".dodo",
          JSON.stringify(bundle), {flag:"wx", mode:0o600});
      }
    } finally { db.close(); }
  '
fi

healthy() {
  compose "$1" exec -T budgetapp node --input-type=module -e '
    const authorization = "Basic " + Buffer.from(
      process.env.BUDGETAPP_USER + ":" + process.env.BUDGETAPP_PASSWORD
    ).toString("base64");
    for (const path of ["/", "/api/budget"]) {
      const response = await fetch("http://127.0.0.1:3001" + path,
        {headers:{authorization}, signal:AbortSignal.timeout(3000)});
      if (!response.ok) process.exit(1);
    }
  '
}
success=false
if compose "$revision" up -d --no-build; then
  for attempt in {1..15}; do
    if healthy "$revision"; then success=true; break; fi
    sleep 2
  done
fi
if [[ "$success" != true ]]; then
  echo "Deployment failed; restoring previous application image." >&2
  if [[ -n "$previous" ]]; then
    compose "$previous" up -d --no-build
  else
    compose "$revision" stop
  fi
  exit 1
fi
printf '%s\n' "$revision" > "$root/current.next"
mv "$root/current.next" "$root/current"
echo "BudgetApp deployed: $revision"
