#!/usr/bin/env bash
# Deploys the Firestore security rules (firestore.rules) to the cloud project. One command:
# `npm run deploy:rules`. Nothing else is touched: not the service, not the data.
#
# Runs as the signed-in operator (`firebase login`, or the same Google sign-in as `gcloud auth login`
# through `firebase login --reauth`); no key file is read or created. The project comes from the
# environment, never from a file in this repository; see docs/deploy.md.
#
#   PROJECT_ID  required  the cloud project set up by scripts/bootstrap-cloud.sh
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID (see docs/deploy.md)}"

cd "$(dirname "$0")/.."

npx --no-install firebase deploy --only firestore:rules --project "$PROJECT_ID" --non-interactive
