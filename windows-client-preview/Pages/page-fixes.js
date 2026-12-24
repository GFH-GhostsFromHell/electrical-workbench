/* Runs inside packaged worksheets before they start. Improves reading and keyboard use only:
   it never changes an input, a formula or a result. The portal files stay exactly as published. */
(function () {
  'use strict';
  const css = `
    .device{background:var(--ewb-fix-panel)!important;border-color:var(--ewb-fix-line)!important}
    #warnings,#warnings li{color:var(--ewb-fix-warn)!important}
    html:root body header>.subtle.subtle{color:#d7e5f0!important}
    .wrap>.footer{color:var(--ewb-fix-quiet)!important}
    .tablewrap:focus-visible{outline:3px solid #0b84a5;outline-offset:2px}
    :root{--ewb-fix-panel:#f7fafc;--ewb-fix-line:#d2e0e9;--ewb-fix-warn:#62441d;--ewb-fix-quiet:#4c6175}
    :root[data-ewb-theme=midnight]{--ewb-fix-panel:#13263a;--ewb-fix-line:#4a677f;--ewb-fix-warn:#ffd98a;--ewb-fix-quiet:#c3d3e2}
    :root[data-ewb-theme=contrast]{--ewb-fix-panel:#080808;--ewb-fix-line:#ffe15c;--ewb-fix-warn:#ffe15c;--ewb-fix-quiet:#fff}
    :root[data-ewb-theme=workshop]{--ewb-fix-quiet:#64503e}`;
  let next = 0;
  // A visible label sits beside each field but is not connected to it, so screen readers announce the field without a name.
  function nameFields(root) {
    for (const field of root.querySelectorAll('input,select,textarea')) {
      if (field.type === 'hidden' || field.labels?.length || field.hasAttribute('aria-label') || field.hasAttribute('aria-labelledby') || field.title) continue;
      const label = field.previousElementSibling;
      if (label?.tagName !== 'LABEL' || label.htmlFor || label.querySelector('input,select,textarea') || !label.textContent.trim()) continue;
      if (!label.id) label.id = 'ewb-label-' + ++next;
      field.setAttribute('aria-labelledby', label.id);
    }
    for (const box of root.querySelectorAll('.tablewrap:not([tabindex])')) { box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Table, scrolls sideways'); }
  }
  function start() {
    const style = document.createElement('style'); style.textContent = css; document.head.append(style);
    nameFields(document);
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; nameFields(document); }); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
