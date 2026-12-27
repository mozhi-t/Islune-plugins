const directionThreshold = 12;

// Measure from the last turning point so small trackpad deltas accumulate,
// while minor changes of direction don't continually toggle the title.
export function nextTitleHidden(hidden: boolean, anchor: number, top: number) {
  if (top <= 8) return false;
  return hidden
    ? anchor - top < directionThreshold
    : top >= 56 && top - anchor >= directionThreshold;
}

export function trackNoteTitle(header: HTMLDivElement | null) {
  const pane = header?.closest<HTMLElement>('.notes-main');
  const title = header?.querySelector<HTMLElement>('.notes-title-row');
  if (!header || !pane || !title) return;
  let anchor = 0;
  const update = () => {
    const top = Math.max(0, pane.scrollTop);
    const hidden = header.hasAttribute('data-title-hidden');
    if (title.contains(document.activeElement)) {
      anchor = top;
      return;
    }
    const next = nextTitleHidden(hidden, anchor, top);
    if (hidden !== next) {
      header.toggleAttribute('data-title-hidden', next);
      title.inert = next;
      anchor = top;
    } else {
      anchor = hidden ? Math.max(anchor, top) : Math.min(anchor, top);
    }
  };
  pane.addEventListener('scroll', update, { passive: true });
  return () => pane.removeEventListener('scroll', update);
}

// The title stays in the layout during its slide. Outline jumps and reading
// position need the visible portion of the sticky header instead.
export function noteHeaderHeight(
  header: Element | null,
  hidden = header?.hasAttribute('data-title-hidden'),
) {
  const visible = hidden ? header?.querySelector('.notes-topbar-row') : header;
  return visible?.clientHeight ?? 60;
}
