#!/usr/bin/env bash
# Deploys the service to Cloud Run: builds the Dockerfile in Cloud Build and rolls out the service
# `north-pole`, which scales to zero. One command: `npm run deploy`.
#
# Runs as the signed-in operator (`gcloud auth login`); no key file is read or created. The project
# comes from the environment, never from a file in this repository; see docs/deploy.md.
#
#   PROJECT_ID  required  the cloud project set up by scripts/bootstrap-cloud.sh
#   REGION      optional  where the service runs (default us-central1)
#   SOURCE_URL  optional  an https link to this repository, for the finale's QR code and link
#   POST_SHOW   optional  `on` switches the site to its capped post-show mode: no model calls, the
#                         Head Elf shows the Backup playbook. Unset or `off` is the live-show mode.
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID (see docs/deploy.md)}"
REGION="${REGION:-us-central1}"

# Cloud Run's service name is part of the address the web API key is restricted to.
SERVICE="north-pole"
SERVICE_ACCOUNT="north-pole-service@${PROJECT_ID}.iam.gserviceaccount.com"
API_KEY_NAME="north-pole-web"

cd "$(dirname "$0")/.."

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  --project="$PROJECT_ID" --quiet

# The web key is a public identifier restricted to the site's address. It is read here and handed to
# the service as configuration, so the built site never contains it (GET /api/config serves it).
key_name="$(gcloud services api-keys list --project="$PROJECT_ID" \
  --filter="displayName=${API_KEY_NAME}" --format='value(name)')"
if [ -z "$key_name" ]; then
  echo "No API key named ${API_KEY_NAME} in ${PROJECT_ID}. Run scripts/bootstrap-cloud.sh first." >&2
  exit 1
fi
api_key="$(gcloud services api-keys get-key-string "$key_name" --project="$PROJECT_ID" \
  --format='value(keyString)')"

env_vars="FIREBASE_API_KEY=${api_key},FIREBASE_AUTH_DOMAIN=${PROJECT_ID}.firebaseapp.com,FIREBASE_PROJECT_ID=${PROJECT_ID}"
if [ -n "${SOURCE_URL:-}" ]; then
  case "$SOURCE_URL" in
    https://*,*) echo "SOURCE_URL must not contain a comma." >&2; exit 1 ;;
    https://*) env_vars="${env_vars},SOURCE_URL=${SOURCE_URL}" ;;
    *) echo "SOURCE_URL must be an https address." >&2; exit 1 ;;
  esac
fi

# --set-env-vars replaces every variable, so a deploy that does not say `on` returns to the show mode.
case "${POST_SHOW:-off}" in
  on) env_vars="${env_vars},POST_SHOW_MODE=on"; echo "Post-show mode: on. /api/plan makes no model call." ;;
  off) ;;
  *) echo "POST_SHOW must be on or off." >&2; exit 1 ;;
esac

gcloud run deploy "$SERVICE" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --source=. \
  --service-account="$SERVICE_ACCOUNT" \
  --no-invoker-iam-check \
  --min-instances=0 \
  --max-instances=3 \
  --cpu-boost \
  --set-env-vars="${env_vars}" \
  --quiet

# `status.url` is the older hash-style address; the web key allows only the deterministic one,
# https://<service>-<project number>.<region>.run.app, so that is the one printed and opened.
project_number="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
url="https://${SERVICE}-${project_number}.${REGION}.run.app"
echo "Deployed: ${url}"
echo "The stage is at ${url}/stage and the phones' address is ${url}/join."
echo "The web API key must allow ${url}; if it does not, run scripts/bootstrap-cloud.sh with SITE_ORIGIN=${url}."
