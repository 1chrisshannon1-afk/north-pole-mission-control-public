#!/bin/sh
# Secret scan. `--staged` scans what is about to be committed (the pre-commit hook); with no
# argument it scans the whole history (CI). A missing scanner fails the run: it is never skipped.
set -eu

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks is not installed, so the secret scan cannot run. Install it: brew install gitleaks" >&2
  echo "(https://github.com/gitleaks/gitleaks#installing)" >&2
  exit 2
fi

if [ "${1:-}" = "--staged" ]; then
  exec gitleaks git --staged --redact --no-banner
fi
exec gitleaks git --redact --no-banner
