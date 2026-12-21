/**
 * NetOps Command - Lightweight Question Bank Metadata & Lazy Loader
 *
 * Avoids eagerly parsing ~932 KiB of question bank chapters on initial boot.
 * Blueprint counts and difficulty totals match assets/js/qb/index.js exactly
 * and are verified automatically by tools/build.mjs.
 */
import { blueprintDef } from "./qb/build.js?v=78";

export const BANK_DOMAIN_COUNTS = {
  "Network Fundamentals": 198,
  "Network Access": 124,
  "IP Connectivity": 148,
  "IP Services": 59,
  "Security Fundamentals": 90,
  "Automation and Programmability": 61
};

export const BANK_STATS = {
  total: 680,
  Easy: 195,
  Medium: 282,
  Hard: 203
};

export const blueprint = blueprintDef.map((d) => ({
  ...d,
  count: BANK_DOMAIN_COUNTS[d.name] || 0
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
