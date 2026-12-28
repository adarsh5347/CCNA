/**
 * NetOps Command - Lightweight Question Bank Metadata & Lazy Loader
 *
 * Avoids eagerly parsing ~1 MiB of question bank chapters on initial boot.
 * Blueprint counts and difficulty totals match assets/js/qb/index.js exactly
 * and are verified automatically by tools/build.mjs.
 */
import { blueprintDef, blueprintV2Def, mapToV2Domain } from "./qb/build.js?v=78";

export { blueprintV2Def, mapToV2Domain };

export const BANK_DOMAIN_COUNTS = {
  "Network Fundamentals": 210,
  "Network Access": 134,
  "IP Connectivity": 160,
  "IP Services": 65,
  "Security Fundamentals": 98,
  "Automation and Programmability": 73
};

export const BANK_STATS = {
  total: 740,
  Easy: 206,
  Medium: 307,
  Hard: 227,
  v2New: 60
};

export const blueprint = blueprintDef.map((d) => ({
  ...d,
  count: BANK_DOMAIN_COUNTS[d.name] || 0
}));

export const blueprintV2 = blueprintV2Def.map((d) => ({
  ...d,
  count: d.legacyDomains.reduce((sum, dom) => sum + (BANK_DOMAIN_COUNTS[dom] || 0), 0)
}));

let _bankModPromise = null;
let _cachedBankMod = null;

export function getCachedBankModule() {
  return _cachedBankMod;
}

export function loadQuestionBankModule() {
  if (_cachedBankMod) return Promise.resolve(_cachedBankMod);
  if (!_bankModPromise) {
    _bankModPromise = import("./qb/index.js?v=93")
      .then((mod) => {
        _cachedBankMod = mod;
        return mod;
      })
      .catch((err) => {
        _bankModPromise = null;
        throw err;
      });
  }
  return _bankModPromise;
}
