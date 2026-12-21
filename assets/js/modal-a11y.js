/**
 * NetOps Command - Modal Focus Trap & Accessibility Helper
 */

const _modalFocusState = new WeakMap();

export function getModalFocusableElements(modal) {
  if (!modal) return [];
  return [
    ...modal.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ].filter((el) => {
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && !el.closest(".hidden");
  });
}

export function activateModalFocus(modal, initialFocusEl, onEscapeClose) {
  if (!modal) return;
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const existing = _modalFocusState.get(modal);
  if (existing && existing.onKeyDown) {
    document.removeEventListener("keydown", existing.onKeyDown);
  }

  const onKeyDown = (e) => {
    if (!modal || modal.classList.contains("hidden")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (typeof onEscapeClose === "function") onEscapeClose(true);
      return;
    }
    if (e.key === "Tab") {
      const focusables = getModalFocusableElements(modal);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      const idx = focusables.indexOf(document.activeElement);
      const nextIdx =
        idx === -1
          ? e.shiftKey
            ? focusables.length - 1
            : 0
          : (idx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
      focusables[nextIdx].focus();
    }
  };

  _modalFocusState.set(modal, { previousFocus, onKeyDown });
  document.addEventListener("keydown", onKeyDown);

  const focusTarget = () => {
    if (!modal || modal.classList.contains("hidden")) return;
    const target =
      initialFocusEl && !initialFocusEl.disabled ? initialFocusEl : getModalFocusableElements(modal)[0];
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  };
  focusTarget();
  requestAnimationFrame(() => {
    if (modal && !modal.classList.contains("hidden") && !modal.contains(document.activeElement)) {
      focusTarget();
    }
  });
}

export function deactivateModalFocus(modal, restoreFocus = true, fallbackEl = null) {
  if (!modal) return;
  const entry = _modalFocusState.get(modal);
  if (entry) {
    if (entry.onKeyDown) document.removeEventListener("keydown", entry.onKeyDown);
    if (restoreFocus) {
      const target =
        entry.previousFocus && entry.previousFocus.isConnected && entry.previousFocus.offsetParent !== null
          ? entry.previousFocus
          : fallbackEl;
      if (target && typeof target.focus === "function") target.focus();
    }
    _modalFocusState.delete(modal);
  } else if (restoreFocus && fallbackEl && typeof fallbackEl.focus === "function") {
    fallbackEl.focus();
  }
}
