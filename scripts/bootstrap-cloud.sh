#!/usr/bin/env bash
# Sets up a cloud project for this game: Firestore, anonymous sign-in, Vertex AI, a least-privilege
# identity for the service, a budget alert, a restricted web API key and a time-to-live policy on
# rooms. Safe to run again: every step looks before it creates, and says what it found.
#
# Runs as the signed-in operator (`gcloud auth login`). It creates no key file and reads none.
# Values come from the environment, never from a file in this repository; see docs/deploy.md.
#
#   PROJECT_ID       required  id for the project (created if it does not exist)
#   BILLING_ACCOUNT  required  billing account id to link and to hang the budget alert on
#   SITE_ORIGIN      required  the site's address, e.g. https://example.com (the web API key is
#                              restricted to it; a key that works anywhere is never created)
#   REGION           optional  Firestore location (default us-central1)
#   BUDGET_AMOUNT    optional  budget alert size, with the account's currency (default 20USD)
#   ROOM_TTL_FIELD   optional  field the rooms' time-to-live policy reads (default expiresAt)
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID (see docs/deploy.md)}"
: "${BILLING_ACCOUNT:?set BILLING_ACCOUNT (see docs/deploy.md)}"
: "${SITE_ORIGIN:?set SITE_ORIGIN (see docs/deploy.md)}"
REGION="${REGION:-us-central1}"
BUDGET_AMOUNT="${BUDGET_AMOUNT:-20USD}"
ROOM_TTL_FIELD="${ROOM_TTL_FIELD:-expiresAt}"

SERVICE_ACCOUNT_NAME="north-pole-service"
SERVICE_ACCOUNT="${SERVICE_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
API_KEY_NAME="north-pole-web"
BUDGET_NAME="north-pole-budget"

say() { printf '%s\n' "$*"; }
found() { say "  ok: $*"; }
made() { say "  created: $*"; }

case "$SITE_ORIGIN" in
  https://*) ;;
  *)
    say "SITE_ORIGIN must start with https:// (got: $SITE_ORIGIN)" >&2
    exit 2
    ;;
esac
SITE_ORIGIN="${SITE_ORIGIN%/}"

say "Project"
if gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1; then
  found "project exists"
else
  gcloud projects create "$PROJECT_ID" --quiet
  made "project"
fi

say "Billing"
if [ "$(gcloud billing projects describe "$PROJECT_ID" --format='value(billingEnabled)')" = "True" ]; then
  found "billing is linked"
else
  gcloud billing projects link "$PROJECT_ID" --billing-account="$BILLING_ACCOUNT" --quiet
  made "billing link"
fi

say "APIs"
gcloud services enable \
  firestore.googleapis.com \
  aiplatform.googleapis.com \
  identitytoolkit.googleapis.com \
  apikeys.googleapis.com \
  billingbudgets.googleapis.com \
  iam.googleapis.com \
  --project="$PROJECT_ID" --quiet
found "required APIs are enabled"

say "Firestore"
if gcloud firestore databases describe --database='(default)' --project="$PROJECT_ID" >/dev/null 2>&1; then
  found "database exists (its location cannot be changed; it is left as is)"
else
  gcloud firestore databases create --database='(default)' --location="$REGION" \
    --type=firestore-native --project="$PROJECT_ID" --quiet
  made "native-mode database in $REGION"
fi

say "Room time-to-live"
if gcloud firestore fields ttls list --collection-group=rooms \
  --format='value(name)' --project="$PROJECT_ID" | grep -q "/fields/${ROOM_TTL_FIELD}\$"; then
  found "rooms already expire on ${ROOM_TTL_FIELD}"
else
  gcloud firestore fields ttls update "$ROOM_TTL_FIELD" --collection-group=rooms \
    --enable-ttl --async --project="$PROJECT_ID" --quiet
  made "time-to-live policy on rooms.${ROOM_TTL_FIELD}"
fi

say "Anonymous sign-in"
ACCESS_TOKEN="$(gcloud auth print-access-token)"
IDENTITY_API="https://identitytoolkit.googleapis.com"
RESPONSE_FILE="$(mktemp)"
trap 'rm -f "$RESPONSE_FILE"' EXIT

identity_call() {
  # identity_call METHOD URL [JSON_BODY]; prints the HTTP status, leaves the body in RESPONSE_FILE.
  local method="$1" url="$2" body="${3:-}"
  local args=(-sS -o "$RESPONSE_FILE" -w '%{http_code}' -X "$method" "$url"
    -H "Authorization: Bearer ${ACCESS_TOKEN}"
    -H "x-goog-user-project: ${PROJECT_ID}"
    -H 'Content-Type: application/json')
  if [ -n "$body" ]; then args+=(-d "$body"); fi
  curl "${args[@]}"
}

CONFIG_URL="${IDENTITY_API}/admin/v2/projects/${PROJECT_ID}/config"
status="$(identity_call GET "$CONFIG_URL")"
if [ "$status" = "404" ]; then
  status="$(identity_call POST "${IDENTITY_API}/v2/projects/${PROJECT_ID}/identityPlatform:initializeAuth" '{}')"
  if [ "$status" != "200" ]; then
    say "could not initialise sign-in (HTTP $status):" >&2
    cat "$RESPONSE_FILE" >&2
    exit 1
  fi
  made "sign-in configuration"
  status="$(identity_call GET "$CONFIG_URL")"
fi
if [ "$status" != "200" ]; then
  say "could not read the sign-in configuration (HTTP $status):" >&2
  cat "$RESPONSE_FILE" >&2
  exit 1
fi
if grep -Eq '"anonymous"[[:space:]]*:[[:space:]]*\{[^}]*"enabled"[[:space:]]*:[[:space:]]*true' "$RESPONSE_FILE"; then
  found "anonymous sign-in is on"
else
  status="$(identity_call PATCH "${CONFIG_URL}?updateMask=signIn.anonymous.enabled" \
    '{"signIn":{"anonymous":{"enabled":true}}}')"
  if [ "$status" != "200" ]; then
    say "could not turn on anonymous sign-in (HTTP $status):" >&2
    cat "$RESPONSE_FILE" >&2
    exit 1
  fi
  made "anonymous sign-in turned on"
fi

say "Service identity"
if gcloud iam service-accounts describe "$SERVICE_ACCOUNT" --project="$PROJECT_ID" >/dev/null 2>&1; then
  found "service account exists"
else
  gcloud iam service-accounts create "$SERVICE_ACCOUNT_NAME" \
    --display-name="North Pole service" --project="$PROJECT_ID" --quiet
  made "service account"
fi
# Call Vertex AI, read rooms, verify sign-in tokens. Nothing else. Adding a binding that is
# already there is a no-op.
for role in roles/aiplatform.user roles/datastore.viewer roles/firebaseauth.viewer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${SERVICE_ACCOUNT}" --role="$role" \
    --condition=None --quiet >/dev/null
done
found "service account holds aiplatform.user, datastore.viewer and firebaseauth.viewer"

# Cloud Run builds from source as the project's default compute identity. In an organization that
# withholds automatic grants from default identities, it starts with no roles and the deploy fails.
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role=roles/cloudbuild.builds.builder --condition=None --quiet >/dev/null
found "build identity holds cloudbuild.builds.builder"

# The service runs as this identity on Cloud Run and needs no key. A key that exists is a fault.
keys="$(gcloud iam service-accounts keys list --iam-account="$SERVICE_ACCOUNT" \
  --managed-by=user --format='value(name)' --project="$PROJECT_ID")"
if [ -n "$keys" ]; then
  say "the service account has user-managed keys; delete them (docs/deploy.md):" >&2
  say "$keys" >&2
  exit 1
fi
found "service account has no keys"

say "Web API key"
key_name="$(gcloud services api-keys list --filter="displayName=${API_KEY_NAME}" \
  --format='value(name)' --project="$PROJECT_ID")"
if [ -z "$key_name" ]; then
  gcloud services api-keys create --display-name="$API_KEY_NAME" \
    --allowed-referrers="${SITE_ORIGIN}/*" \
    --api-target=service=identitytoolkit.googleapis.com \
    --api-target=service=securetoken.googleapis.com \
    --api-target=service=firestore.googleapis.com \
    --project="$PROJECT_ID" --quiet
  made "web API key restricted to ${SITE_ORIGIN}"
else
  gcloud services api-keys update "$key_name" \
    --allowed-referrers="${SITE_ORIGIN}/*" \
    --api-target=service=identitytoolkit.googleapis.com \
    --api-target=service=securetoken.googleapis.com \
    --api-target=service=firestore.googleapis.com \
    --quiet
  found "web API key restriction set to ${SITE_ORIGIN}"
fi

say "Budget alert"
if [ -n "$(gcloud billing budgets list --billing-account="$BILLING_ACCOUNT" \
  --filter="displayName=${BUDGET_NAME}" --format='value(name)' --billing-project="$PROJECT_ID")" ]; then
  found "budget exists (left as is; edit it in the console to change the amount)"
else
  gcloud billing budgets create --billing-account="$BILLING_ACCOUNT" \
    --display-name="$BUDGET_NAME" --budget-amount="$BUDGET_AMOUNT" \
    --filter-projects="projects/${PROJECT_ID}" \
    --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0 \
    --billing-project="$PROJECT_ID" --quiet
  made "budget alert of ${BUDGET_AMOUNT} with alerts at 50%, 90% and 100%"
fi

say "Done. See docs/deploy.md for what to do next and how to check each step."
