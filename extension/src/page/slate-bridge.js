/* Juiced Up Twitch — runs inside Twitch's own page (world: MAIN).
 *
 * Twitch's chat box is a Slate editor that keeps its own copy of the text. Faking keystrokes from the extension changed
 * what's on screen but not that copy, so the box broke (placeholder over the text, or the box vanishing).
 * This bridge edits through Slate's own API instead: the extension asks, the editor does it, everything stays in sync.
 * It only ever touches the chat box, and only when the extension asks with { jt: 'emote' }. */
(function () {
  function editor() {
    const el = document.querySelector('[data-a-target="chat-input"][data-slate-editor], [data-slate-editor]');
    if (!el) return null;
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'));
    let f = key && el[key];
    for (let i = 0; i < 40 && f; i++, f = f.return) {
      const p = f.memoizedProps;
      if (p && p.editor && Array.isArray(p.editor.children) && typeof p.editor.insertText === 'function') return p.editor;
    }
    return null;
  }

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.jt !== 'emote' || typeof d.text !== 'string') return;
    const ed = editor();
    let ok = false;
    try {
      if (ed && ed.selection) {
        const len = Math.max(0, Math.min(200, d.len | 0));
        if (len) ed.delete({ distance: len, unit: 'character', reverse: true });   // the half-typed word
        ed.insertText(d.text.slice(0, 200));
        ok = true;
      }
    } catch { ok = false; }
    window.postMessage({ jt: 'emote-done', id: d.id, ok }, '*');
  });
})();
