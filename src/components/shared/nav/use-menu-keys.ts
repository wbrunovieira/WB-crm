import { useEffect, type KeyboardEvent, type RefObject } from "react";

/**
 * Keyboard behaviour for a menu-button pattern: focuses the first item on open,
 * arrow/Home/End navigation, Esc closes and returns focus to the trigger.
 */
export function useMenuKeys(
  open: boolean,
  onClose: () => void,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) return;
    const first = panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
  }, [open, panelRef]);

  const onPanelKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const idx = items.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) => {
      e.preventDefault();
      items[(i + items.length) % items.length]?.focus();
    };
    switch (e.key) {
      case "ArrowDown": return focusAt(idx + 1);
      case "ArrowUp": return focusAt(idx <= 0 ? items.length - 1 : idx - 1);
      case "Home": return focusAt(0);
      case "End": return focusAt(items.length - 1);
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        onClose();
        triggerRef.current?.focus();
        return;
      case "Tab":
        onClose();
        return;
    }
  };

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLElement>, openMenu: () => void) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      openMenu();
    }
  };

  return { onPanelKeyDown, onTriggerKeyDown };
}
