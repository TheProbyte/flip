#!/bin/bash
# Solves every trick in the book, in parallel, and writes src/sim/demos.ts.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d); n=$(nproc)
for i in $(seq 0 $((n - 1))); do npx vite-node tests/solve.ts "$i/$n" 200 > "$out/$i" & done
wait
{
  echo "import type { Script } from './demo';"
  echo
  echo "/** Made by \`npm run demos\`: thumb moves that land each trick, at the lowest height they work comfortably. */"
  echo "export const DEMOS: Record<string, Script> = {"
  cat "$out"/* | sort | sed -E 's/^\[("[^"]*"),(.*)\]$/  \1: \2,/'
  echo "};"
} > src/sim/demos.ts
rm -r "$out"
if grep -n 'null,$' src/sim/demos.ts; then echo 'These have no solution.'; exit 1; fi
