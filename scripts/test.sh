#!/usr/bin/env bash
# 一键测试入口：单测 + 静态校验（可选 --e2e 追加端到端），输出写入 logs/
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

export PATH="/Users/chenKS/.nvm/versions/node/v22.14.0/bin:$PATH"
export NODE_NO_WARNINGS=1
mkdir -p logs
TS=$(date '+%Y%m%d-%H%M%S')
LOG="logs/test-${TS}.log"
exec > >(tee -a "$LOG") 2>&1

echo "=== mini-atoms test @ ${TS} ==="
echo "log: $LOG"
FAIL=0

echo
echo "--- [1] core unit tests ---"
if node --experimental-strip-types --test tests/*.test.ts; then
  echo "RESULT: unit PASS"
else
  echo "RESULT: unit FAIL"
  FAIL=1
fi

echo
echo "--- [2] static syntax check (.mjs scripts) ---"
SYN_OK=1
for f in scripts/*.mjs; do
  [ -f "$f" ] || continue
  if node --check "$f"; then :; else echo "SYNTAX FAIL: $f"; SYN_OK=0; fi
done
if [ "$SYN_OK" = 1 ]; then echo "RESULT: scripts syntax PASS"; else echo "RESULT: scripts syntax FAIL"; FAIL=1; fi

if [ -d node_modules ]; then
  echo
  echo "--- [3] typecheck ---"
  if npm run --silent typecheck; then
    echo "RESULT: typecheck PASS"
  else
    echo "RESULT: typecheck FAIL"
    FAIL=1
  fi
else
  echo
  echo "--- [3] typecheck SKIP (node_modules absent; run 'pnpm install' in your terminal) ---"
fi

for arg in "$@"; do
  case "$arg" in
    --e2e)
      echo
      echo "--- [4] e2e ---"
      if [ -f scripts/e2e.mjs ]; then
        if node scripts/e2e.mjs; then echo "RESULT: e2e PASS"; else echo "RESULT: e2e FAIL"; FAIL=1; fi
      else
        echo "RESULT: e2e SKIP (scripts/e2e.mjs not found)"
      fi
      ;;
  esac
done

echo
echo "=== DONE (exit=$FAIL) ==="
exit "$FAIL"
