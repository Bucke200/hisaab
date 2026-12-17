import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      element.getAttribute('aria-hidden') !== 'true',
  );
}

// Keeps keyboard focus inside a dialog while active, focuses the first
// focusable element when it opens, and restores focus on close/unmount.
export function useFocusTrap(active, containerRef) {
  useEffect(() => {
    if (!active) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusable = getFocusableElements(container);
    const initialTarget =
      container.querySelector('[data-autofocus]') ?? focusable[0];
    if (initialTarget) {
      initialTarget.focus();
    } else if (container.hasAttribute('tabindex')) {
      container.focus();
    }

    function handleKeyDown(event) {
      if (event.key !== 'Tab') return;
      const elements = getFocusableElements(container);
      if (elements.length === 0) {
        event.preventDefault();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      const current = document.activeElement;
      const inside = container.contains(current);

      if (event.shiftKey) {
        if (!inside || current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || current === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (
        previouslyFocused?.isConnected &&
        previouslyFocused !== document.body
      ) {
        previouslyFocused.focus();
        return;
      }
      const fallback =
        document.querySelector('[data-focus-fallback]') ??
        document.querySelector('main');
      if (fallback instanceof HTMLElement) {
        fallback.focus();
      }
    };
  }, [active, containerRef]);
}
