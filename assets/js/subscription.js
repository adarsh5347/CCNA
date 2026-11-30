/**
 * NetOps Command — Access & Entitlement Status Module
 * All CCNA 200-301 modules, exam banks, IOS labs, and video lessons are 100% free and open access.
 */

import { state, byId } from "./core.js?v=78";
import { isFirebaseEnabled, getCachedFirebaseAuth } from "./firebase.js?v=78";

export const OWNER_UIDS = ["NjVurGH5w4TPl8qoJklLyage7UX2"];

export function isOwnerUser(user) {
  if (!user || typeof user.uid !== "string" || !OWNER_UIDS.includes(user.uid)) return false;
  if (isFirebaseEnabled()) {
    const auth = getCachedFirebaseAuth();
    const liveUser = auth && auth.currentUser;
    if (!liveUser || liveUser.uid !== user.uid) return false;
  }
  return true;
}

export function createDefaultSubscription() {
  return {
    plan: "lifetime",
    status: "active",
    current_period_end: null,
    activated_at: new Date().toISOString(),
    loaded: true
  };
}

export async function loadSubscription() {
  state.subscription = createDefaultSubscription();
  return state.subscription;
}

export function isPremium() {
  return true;
}

export function getSubscriptionLabel() {
  return "Full Access";
}

export function renderSubscriptionBadge() {
  const badge = byId("headerSubscriptionBadge");
  if (badge) {
    badge.textContent = "Full Access";
    badge.style.display = "inline-flex";
  }
}

window.renderSubscriptionBadge = renderSubscriptionBadge;
window.isPremium = isPremium;
