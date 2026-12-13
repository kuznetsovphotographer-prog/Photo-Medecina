/** Trim the unused width of wrapped titles before positioning their illustrations. */
export function initServiceHeadings() {
  const headings = [...document.querySelectorAll<HTMLElement>('.service-story-heading')];
  if (!headings.length) return;
  let frame = 0;
  function measure() {
    frame = 0;
    const titles = headings.map(heading => heading.querySelector<HTMLElement>('h3')!);
    titles.forEach(title => title.style.removeProperty('inline-size'));
    const widths = titles.map(title => {
      const range = document.createRange();
      range.selectNodeContents(title);
      return Math.max(0, ...[...range.getClientRects()].map(rect => rect.width));
    });
    titles.forEach((title, index) => {
      // One subpixel avoids an extra wrap caused by rounding a glyph advance.
      if (widths[index]) title.style.inlineSize = `${widths[index] + 1 / 64}px`;
    });
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  window.addEventListener('resize', schedule, { passive: true });
  document.fonts.ready.then(schedule);
  schedule();
}
