() => {
  const vw = innerWidth, vh = innerHeight;
  const out = [];
  const els = Array.from(document.querySelectorAll('button, [role=button], input[type=submit], a[data-testid]'));
  for (const b of els) {
    const st = getComputedStyle(b);
    if (st.visibility === 'hidden' || st.display === 'none' || parseFloat(st.opacity) === 0) continue;
    const r = b.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const id = b.getAttribute('data-testid') || (b.innerText || b.getAttribute('aria-label') || b.title || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    let p = b.parentElement, issue = null, reachableX = false, collapsed = false;
    while (p && p !== document.documentElement) {
      const ps = getComputedStyle(p);
      const pr = p.getBoundingClientRect();
      if (pr.height < 2 || pr.width < 2) { collapsed = true; break; }
      const ox = ps.overflowX, oy = ps.overflowY;
      if (ox !== 'visible' || oy !== 'visible') {
        const clipX = r.right > pr.right + 1 || r.left < pr.left - 1;
        const clipY = r.bottom > pr.bottom + 1 || r.top < pr.top - 1;
        const scrollX = (ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth;
        const scrollY = (oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight;
        if (clipX && scrollX) reachableX = true;
        if ((clipX && !scrollX) || (clipY && !scrollY)) {
          issue = `clipped-by(${p.tagName}[${p.getAttribute('data-testid') || ''}].${(p.className || '').toString().slice(0, 70)}) ox=${ox} oy=${oy}`;
          break;
        }
      }
      p = p.parentElement;
    }
    if (collapsed) continue;
    if (!issue && !reachableX && (r.right > vw + 1 || r.left < -1)) issue = 'outside-viewport-x';
    if (!issue && r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw) {
      const c = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (c && !b.contains(c) && !c.contains(b)) issue = 'covered-by ' + c.tagName + '[' + (c.getAttribute('data-testid') || '') + '].' + (c.className || '').toString().slice(0, 60);
    }
    if (issue) out.push({ id, issue, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
  }
  return { docSW: document.documentElement.scrollWidth, vw, n: els.length, issues: out.slice(0, 25), total: out.length };
}
