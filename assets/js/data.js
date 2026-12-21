/**
 * NetOps Command - Question Bank Re-Export Compatibility Layer
 *
 * Delegates directly to assets/js/qb/index.js so there is a single
 * source of truth for the 680-question CCNA 200-301 bank.
 */
export { blueprint, questionBank, generateBank, default } from "./qb/index.js?v=93";
