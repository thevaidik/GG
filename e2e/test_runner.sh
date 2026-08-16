#!/usr/bin/env bash
# ==============================================================================
# GameGram E2E Test Runner
# 
# Comprehensive test execution script supporting multi-tier execution:
# Tier 1 (Feature Coverage), Tier 2 (Boundaries), Tier 3 (Cross-Feature),
# Tier 4 (Real-World Scenarios), Tier 5 (Adversarial Coverage Hardening).
# ==============================================================================

set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Defaults
TIER="all"
LIVE_BACKEND_URL=""
VERBOSE=false
BAIL=false

print_banner() {
  echo -e "${CYAN}${BOLD}"
  echo "======================================================================"
  echo "                GAMEGRAM E2E MULTI-TIER TEST SUITE                    "
  echo "======================================================================"
  echo -e "${NC}"
}

show_help() {
  print_banner
  echo -e "${BOLD}USAGE:${NC}"
  echo "  bash e2e/test_runner.sh [OPTIONS]"
  echo ""
  echo -e "${BOLD}OPTIONS:${NC}"
  echo "  --tier=<1|2|3|4|5|all>     Run a specific tier or all tiers (default: all)"
  echo "                               Tier 1: Feature Coverage (>=70 tests)"
  echo "                               Tier 2: Boundary & Corner Cases (>=70 tests)"
  echo "                               Tier 3: Cross-Feature Interactions (>=14 tests)"
  echo "                               Tier 4: Real-World Application Scenarios (>=7 tests)"
  echo "                               Tier 5: Adversarial Hardening & Stress (>=22 tests)"
  echo "  --live-backend[=<url>]     Run tests against a live Go backend (default: http://localhost:8080)"
  echo "  --verbose                  Enable verbose test output"
  echo "  --bail                     Exit on first test failure"
  echo "  --help, -h                 Show this help documentation"
  echo ""
  echo -e "${BOLD}EXAMPLES:${NC}"
  echo "  bash e2e/test_runner.sh"
  echo "  bash e2e/test_runner.sh --tier=1"
  echo "  bash e2e/test_runner.sh --tier=5"
  echo "  bash e2e/test_runner.sh --tier=5 --verbose"
  echo "  bash e2e/test_runner.sh --live-backend=http://localhost:8080"
  echo ""
  exit 0
}

# Parse Arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    --tier=*)
      TIER="${1#*=}"
      shift
      ;;
    --tier)
      TIER="$2"
      shift 2
      ;;
    --live-backend=*)
      LIVE_BACKEND_URL="${1#*=}"
      shift
      ;;
    --live-backend)
      if [[ -n "$2" && "$2" != --* ]]; then
        LIVE_BACKEND_URL="$2"
        shift 2
      else
        LIVE_BACKEND_URL="http://localhost:8080"
        shift
      fi
      ;;
    --verbose)
      VERBOSE=true
      shift
      ;;
    --bail)
      BAIL=true
      shift
      ;;
    --help|-h)
      show_help
      ;;
    *)
      echo -e "${RED}Error: Unknown argument '$1'${NC}"
      echo "Use --help to view available options."
      exit 2
      ;;
  esac
done

# Validate Tier
case "$TIER" in
  1|tier1|2|tier2|3|tier3|4|tier4|5|tier5|all)
    ;;
  *)
    echo -e "${RED}Error: Invalid tier '$TIER'. Must be one of: 1, 2, 3, 4, 5, all${NC}"
    exit 2
    ;;
esac

# Check Prerequisites
if ! command -v node >/dev/null 2>&1; then
  echo -e "${RED}Error: Node.js is required but was not found in PATH.${NC}"
  exit 3
fi

NODE_VERSION=$(node -v)

print_banner

# Determine target test files based on tier
TEST_FILES=()
case "$TIER" in
  5|tier5)
    TEST_FILES=("${SCRIPT_DIR}/test_tier5_adversarial.js")
    ;;
  1|tier1|2|tier2|3|tier3|4|tier4)
    TEST_FILES=("${SCRIPT_DIR}/test_e2e.js")
    ;;
  all)
    TEST_FILES=("${SCRIPT_DIR}/test_e2e.js" "${SCRIPT_DIR}/test_tier5_adversarial.js")
    ;;
esac

echo -e "${BOLD}Configuration:${NC}"
echo -e "  • ${BOLD}Target Tier:${NC}        ${YELLOW}${TIER}${NC}"
echo -e "  • ${BOLD}Execution Mode:${NC}     $([ -n "$LIVE_BACKEND_URL" ] && echo -e "${GREEN}Live Backend (${LIVE_BACKEND_URL})${NC}" || echo -e "${BLUE}In-Memory Mock Backend${NC}")"
echo -e "  • ${BOLD}Node.js Version:${NC}    ${NODE_VERSION}"
echo -e "  • ${BOLD}Test Suite Files:${NC}   ${TEST_FILES[*]}"
echo ""

START_TIME=$(date +%s%N 2>/dev/null || date +%s)

export TEST_TIER="$TIER"
if [[ -n "$LIVE_BACKEND_URL" ]]; then
  export LIVE_BACKEND_URL="$LIVE_BACKEND_URL"
fi

TEST_ARGS=("--test")
if [[ "$VERBOSE" == "true" ]]; then
  TEST_ARGS+=("--test-reporter=spec")
fi
if [[ "$BAIL" == "true" ]]; then
  TEST_ARGS+=("--test-bail")
fi

echo -e "${BLUE}Executing test suite...${NC}"
echo "----------------------------------------------------------------------"

set +e
node "${TEST_ARGS[@]}" "${TEST_FILES[@]}"
EXIT_CODE=$?
set -e

END_TIME=$(date +%s%N 2>/dev/null || date +%s)
DURATION_MS=0
if [[ "$START_TIME" =~ ^[0-9]{10,}$ ]] && [[ "$END_TIME" =~ ^[0-9]{10,}$ ]]; then
  DURATION_MS=$(( (END_TIME - START_TIME) / 1000000 ))
fi

echo "----------------------------------------------------------------------"
if [[ $EXIT_CODE -eq 0 ]]; then
  echo -e "${GREEN}${BOLD}✓ ALL TESTS PASSED SUCCESSFULLY!${NC}"
  if [[ "$DURATION_MS" -gt 0 ]]; then
    echo -e "Total execution time: ${CYAN}${DURATION_MS}ms${NC}"
  fi
  exit 0
else
  echo -e "${RED}${BOLD}✗ TEST SUITE FAILED (Exit Code: ${EXIT_CODE})${NC}"
  exit "$EXIT_CODE"
fi
