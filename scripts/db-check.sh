#!/usr/bin/env bash
# Reads the public website content through the publishable key, the same way the
# website does. Run daily by GitHub Actions: it checks the data is there and the
# activity keeps the free Supabase project from pausing.
set -euo pipefail
U="${SUPABASE_URL:?}"; K="${SUPABASE_KEY:?}"
get() {
  local out code
  out=$(curl -sS -m 30 -w '\n%{http_code}' "$U/rest/v1/$1" -H "apikey: $K")
  code=${out##*$'\n'}; out=${out%$'\n'*}
  if [ "$code" != 200 ]; then echo "Reading $1 failed (HTTP $code): $out" >&2; exit 1; fi
  echo "$out"
}
projects=$(get "projects?select=slug,published,sort_order&order=sort_order")
media=$(get "project_media?select=src")
site=$(get "site_content?select=key")
echo "Projects: $(echo "$projects" | jq -r 'map(.slug) | join(", ")')"
echo "Published projects: $(echo "$projects" | jq '[.[] | select(.published)] | length')"
echo "Media rows: $(echo "$media" | jq length)"
echo "Site sections: $(echo "$site" | jq -r 'map(.key) | join(", ")')"
[ "$(echo "$projects" | jq length)" -gt 0 ] && [ "$(echo "$site" | jq length)" -gt 0 ] || { echo "Database is empty"; exit 1; }

# The live website: is it reading from the database, and does it match the files?
if [ -n "${SITE_URL:-}" ]; then
  health=$(curl -sS -m 30 "$SITE_URL/api/health")
  echo "Live site health: $health"
  [ "$(echo "$health" | jq -r .database)" = ok ] || { echo "Live site is not reading from the database"; exit 1; }
fi

# The admin app answers (sign-in page) and the website still works.
if [ -n "${SITE_URL:-}" ]; then
  for path in / /admin /projects; do
    code=$(curl -s -o /dev/null -w '%{http_code}' -m 30 "$SITE_URL$path")
    echo "GET $path -> $code"
    [ "$code" = 200 ] || { echo "$path is not answering"; exit 1; }
  done
fi

# The admin app's notification helper must be allowed to look after /admin.
if [ -n "${SITE_URL:-}" ]; then
  h=$(curl -sI -m 30 "$SITE_URL/admin/sw.js" | tr -d '\r' | grep -i '^service-worker-allowed:' || true)
  echo "sw.js header: ${h:-missing}"
  [ -n "$h" ] || { echo "Service-Worker-Allowed header missing"; exit 1; }
fi
