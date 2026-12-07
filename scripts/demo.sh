#!/usr/bin/env bash
set -euo pipefail

# CarbonVeritas Interactive Demo
# Walks through the full credit lifecycle using the CLI

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}================================================"
echo -e "  CarbonVeritas — Interactive Demo"
echo -e "================================================${NC}"
echo ""

# Check CLI is built
if [ ! -f cli/dist/index.mjs ]; then
  echo "Building CLI..."
  npm run build --workspace=@carbonveritas/sdk
  npm run build --workspace=@carbonveritas/cli
fi

CLI="node cli/dist/index.mjs"

echo -e "${YELLOW}Step 1: Check health${NC}"
$CLI doctor || echo "  (expected to warn if services not running)"

echo ""
echo -e "${YELLOW}Step 2: Register as a verifier${NC}"
$CLI verify register --stake 1000 || echo "  (requires CV_AUTH_TOKEN / testnet setup)"

echo ""
echo -e "${YELLOW}Step 3: Issue a credit${NC}"
$CLI credits issue \
  --project-id "AMZ-REF-001" \
  --methodology "VCS:VM0007" \
  --vintage-start 2023-01-01 \
  --vintage-end 2023-12-31 \
  --tonnes 10000 \
  --geography BR \
  --sdg 1,6,13,15 \
  --permanence 87 \
  || echo "  (requires CV_AUTH_TOKEN)"

echo ""
echo -e "${YELLOW}Step 4: Approve the credit (2-of-3)${NC}"
$CLI verify approve 1 || echo "  (requires verifier CV_AUTH_TOKEN)"

echo ""
echo -e "${YELLOW}Step 5: List on marketplace${NC}"
$CLI marketplace create-offer --credit-id 1 --price 500 --amount 10000 --currency USDC || echo "  (requires CV_AUTH_TOKEN)"

echo ""
echo -e "${YELLOW}Step 6: Buy credits${NC}"
$CLI marketplace buy 1 --amount 5000 || echo "  (requires buyer CV_AUTH_TOKEN)"

echo ""
echo -e "${YELLOW}Step 7: Retire credits${NC}"
$CLI retire retire 1 --beneficiary "Demo Corp" --reason "Demo offset" --period 2026-12 \
  || echo "  (requires CV_AUTH_TOKEN)"

echo ""
echo -e "${YELLOW}Step 8: Generate certificate${NC}"
$CLI retire certificate 1 || echo "  (requires API running)"

echo ""
echo -e "${GREEN}================================================"
echo -e "  Demo Complete!"
echo -e "================================================${NC}"
echo ""
echo "See the full API reference at http://localhost:3000/docs"
echo "Explore the frontend at http://localhost:3001"
