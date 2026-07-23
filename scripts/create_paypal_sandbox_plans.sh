#!/usr/bin/env bash
# =============================================================================
# Crea Prodotto + 2 Piani di Abbonamento PayPal in SANDBOX (€19/mese, €149/anno)
# e stampa i due Plan ID da incollare nel pannello admin (tab "Prezzi").
#
# NON tocca l'app. Usa solo le API sandbox di PayPal.
# Richiede: le credenziali della TUA app SANDBOX (Client ID + Secret).
#
# USO:
#   CLIENT_ID="AxxSandboxClientId" SECRET="ExxSandboxSecret" \
#     bash scripts/create_paypal_sandbox_plans.sh
#
# (Il Secret serve SOLO qui per creare i piani; NON viene salvato nell'app.)
# =============================================================================
set -euo pipefail

BASE="https://api-m.sandbox.paypal.com"
: "${CLIENT_ID:?Imposta CLIENT_ID (Client ID app sandbox)}"
: "${SECRET:?Imposta SECRET (Secret app sandbox)}"

echo "→ 1/4  Ottengo access token sandbox…"
ACCESS_TOKEN=$(curl -s "$BASE/v1/oauth2/token" \
  -u "$CLIENT_ID:$SECRET" \
  -d "grant_type=client_credentials" \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

echo "→ 2/4  Creo il Prodotto…"
PRODUCT_ID=$(curl -s "$BASE/v1/catalogs/products" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Vocal Fitness Premium","description":"Accesso alle phoneme card premium","type":"SERVICE","category":"EDUCATIONAL_AND_TEXTBOOKS"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
echo "   Prodotto: $PRODUCT_ID"

make_plan () {
  local NAME="$1" UNIT="$2" VALUE="$3"
  curl -s "$BASE/v1/billing/plans" \
    -H "Authorization: Bearer $ACCESS_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{
      \"product_id\":\"$PRODUCT_ID\",
      \"name\":\"$NAME\",
      \"status\":\"ACTIVE\",
      \"billing_cycles\":[{
        \"frequency\":{\"interval_unit\":\"$UNIT\",\"interval_count\":1},
        \"tenure_type\":\"REGULAR\",\"sequence\":1,\"total_cycles\":0,
        \"pricing_scheme\":{\"fixed_price\":{\"value\":\"$VALUE\",\"currency_code\":\"EUR\"}}
      }],
      \"payment_preferences\":{
        \"auto_bill_outstanding\":true,
        \"setup_fee\":{\"value\":\"0\",\"currency_code\":\"EUR\"},
        \"setup_fee_failure_action\":\"CONTINUE\",
        \"payment_failure_threshold\":3
      }
    }" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])"
}

echo "→ 3/4  Creo il piano MENSILE (€19)…"
MONTHLY_PLAN=$(make_plan "Vocal Fitness Premium – Mensile" "MONTH" "19")
echo "   Plan ID mensile: $MONTHLY_PLAN"

echo "→ 4/4  Creo il piano ANNUALE (€149)…"
ANNUAL_PLAN=$(make_plan "Vocal Fitness Premium – Annuale" "YEAR" "149")
echo "   Plan ID annuale: $ANNUAL_PLAN"

echo ""
echo "============================================================"
echo " FATTO. Incolla questi valori nel pannello admin → Prezzi:"
echo "   Client ID Sandbox : $CLIENT_ID"
echo "   Plan ID Sandbox (mensile) : $MONTHLY_PLAN"
echo "   Plan ID Sandbox (annuale) : $ANNUAL_PLAN"
echo " Poi seleziona l'ambiente 'Sandbox' e Salva."
echo "============================================================"
