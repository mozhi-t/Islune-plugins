import { Tooltip } from '@islune/ui';
import { useEffect, useState } from 'react';

// A single tooltip serves the virtualized sidebar, Tiptap's native buttons and
// the formatting menus portalled outside the workspace.
const controls = [
  '[data-note-tip]',
  '.notes-view-switch [role="tab"]',
  ':is(.notes-workspace, .note-inline-menu, .note-align, .note-heading-options, .note-colors, .note-image-size-menu) button[aria-label]',
].join(',');

function control(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>(controls) : null;
}

function tipFor(anchor: HTMLElement) {
  const text = anchor.dataset.noteTip || anchor.getAttribute('aria-label') || anchor.textContent;
  if (!text) return null;
  // Clear the entire toolbar, including its second row in narrow windows.
  const menu = anchor.closest('.note-inline-menu')?.getBoundingClientRect();
  if (!menu) return { anchor, text, placement: 'bottom' as const, offset: 6 };
  const button = anchor.getBoundingClientRect();
  return menu.top >= 48
    ? { anchor, text, placement: 'top' as const, offset: button.top - menu.top + 6 }
    : { anchor, text, placement: 'bottom' as const, offset: menu.bottom - button.bottom + 6 };
}

export function NoteTooltips() {
  const [tip, setTip] = useState<ReturnType<typeof tipFor>>(null);
  useEffect(() => {
    let timer: number | undefined;
    let active: HTMLElement | null = null;
    let keyboard = true;
    const dismiss = () => {
      if (!active) return;
      window.clearTimeout(timer);
      active = null;
      setTip(null);
    };
    const enter = (event: PointerEvent | FocusEvent) => {
      const anchor = control(event.target);
      if (!anchor || anchor === active) return;
      const hover = event instanceof PointerEvent;
      // A select can restore focus after the pointer is already over the next tool.
      if (
        hover
          ? event.pointerType === 'touch' || event.buttons
          : !keyboard || !anchor.matches(':focus-visible')
      )
        return;
      dismiss();
      active = anchor;
      timer = window.setTimeout(
        () => {
          if (!anchor.isConnected || !anchor.getClientRects().length) return dismiss();
          setTip(tipFor(anchor));
        },
        hover ? 350 : 0,
      );
    };
    const leave = (event: PointerEvent | FocusEvent) => {
      if (active && active === control(event.target) && active !== control(event.relatedTarget))
        dismiss();
    };
    const keyDown = (event: KeyboardEvent) => {
      keyboard = true;
      if (['Escape', 'Enter', ' '].includes(event.key)) dismiss();
    };
    const pointerDown = () => {
      keyboard = false;
      dismiss();
    };
    const scroll = (event: Event) => {
      if (!active || !(event.target instanceof Node)) return;
      if (
        event.target.contains(active) ||
        (event.target instanceof Element &&
          event.target.matches('.notes-main') &&
          active.closest('.note-inline-menu'))
      )
        dismiss();
    };
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    document.addEventListener('pointerover', enter, options);
    document.addEventListener('pointerout', leave, options);
    document.addEventListener('focusin', enter, options);
    document.addEventListener('focusout', leave, options);
    document.addEventListener('pointerdown', pointerDown, options);
    document.addEventListener('scroll', scroll, options);
    document.addEventListener('keydown', keyDown, options);
    window.addEventListener('blur', dismiss, { signal: controller.signal });
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  return tip ? (
    <Tooltip isOpen>
      <Tooltip.Content
        triggerRef={{ current: tip.anchor }}
        placement={tip.placement}
        offset={tip.offset}
        className="note-tooltip"
      >
        {tip.text}
      </Tooltip.Content>
    </Tooltip>
  ) : null;
}
