#!/bin/bash
# Runs the five test suites of Sato's Harvest (the rules, the words, the maps, the Lower deck, the comment lint) and
# fails if any of them fails. Both workflows (.github/workflows) run it before they build, so that a game with a broken
# rule is not published: the live site and the offline zip stay as they were (2026-12-22).
#   bash tools/farm-test.sh [project dir]
# tests/farm-browser.mjs is not run here: it needs a browser (see docs/FARM.md).
set -e
cd "${1:-.}"
LOGS=$(mktemp -d)
for t in farm-sim farm-story farm-maps farm-lower farm-lint; do
  if node "tests/$t.mjs" > "$LOGS/$t.log" 2>&1; then
    echo "ok      tests/$t.mjs: $(tail -n 1 "$LOGS/$t.log")"
  else
    echo "FAILED  tests/$t.mjs"
    grep -a "^FAIL" "$LOGS/$t.log" | head -n 60 || true
    echo "--- the end of its output:"
    tail -n 25 "$LOGS/$t.log"
    rm -rf "$LOGS"
    exit 1
  fi
done
rm -rf "$LOGS"
echo "all five farm suites passed"
