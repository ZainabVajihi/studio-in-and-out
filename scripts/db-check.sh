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
