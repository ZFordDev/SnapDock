// ZFordDev: experimental; textarea offsets cannot distinguish both sides of a soft wrap.
// A caret at a wrapped row's end can therefore highlight the following row instead.
const STORAGE_KEY = "snapdock_active_line";
const LAYOUT_PROPERTIES = [
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant", "fontStretch",
  "lineHeight", "letterSpacing", "wordSpacing", "textTransform", "textIndent", "textAlign",
  "direction", "tabSize", "whiteSpace", "wordBreak", "overflowWrap",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
];

export function initActiveLine({
  editor = document.getElementById("markdownInputMain"),
  toggleBtn = document.getElementById("activeLineBtn"),
} = {}) {
  if (!editor || !toggleBtn) return;

  let enabled = false;
  try { enabled = localStorage.getItem(STORAGE_KEY) === "true"; } catch (_) {}
  let frame = null;
  let mirror = null;
  let marker = null;
  let layoutKey = "";
  let referenceTop = 0;
  let lastValue = null;
  let lastCaret = -1;
  let rowTop = 0;

  function updateButton() {
    toggleBtn.textContent = `Active Line: ${enabled ? "On" : "Off"}`;
    toggleBtn.setAttribute("aria-pressed", String(enabled));
  }

  function update() {
    frame = null;
    if (!enabled || document.activeElement !== editor || !editor.getClientRects().length) {
      editor.classList.remove("active-line-visible");
      return;
    }

    // ZFordDev: measure wrapping with the same text layout, without replacing the textarea.
    if (!mirror) {
      mirror = document.createElement("div");
      mirror.className = "active-line-mirror";
      mirror.setAttribute("aria-hidden", "true");
      marker = document.createElement("span");
      document.body.appendChild(mirror);
    }
    const style = getComputedStyle(editor);
    const nextLayoutKey = [editor.clientWidth, ...LAYOUT_PROPERTIES.map(key => style[key])].join("|");
    const layoutChanged = nextLayoutKey !== layoutKey;
    if (layoutChanged) {
      LAYOUT_PROPERTIES.forEach(key => { mirror.style[key] = style[key]; });
      mirror.style.width = `${editor.clientWidth}px`;
      // ZFordDev: subtract the font's own leading rather than guessing the caret's vertical offset.
      marker.textContent = "M";
      mirror.replaceChildren(marker);
      referenceTop = marker.getBoundingClientRect().top - mirror.getBoundingClientRect().top;
      layoutKey = nextLayoutKey;
    }

    const value = editor.value;
    const caret = editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd;
    if (layoutChanged || value !== lastValue || caret !== lastCaret) {
      const lineEnd = value.indexOf("\n", caret);
      marker.textContent = value.slice(caret, lineEnd === -1 ? value.length : lineEnd) || "\u200b";
      mirror.replaceChildren(document.createTextNode(value.slice(0, caret)), marker);
      const rect = marker.getClientRects()[0];
      rowTop = rect.top - mirror.getBoundingClientRect().top - referenceTop + parseFloat(style.paddingTop);
      lastValue = value;
      lastCaret = caret;
    }

    // ZFordDev: scrolling reuses the measured row; paint only a background, never editor text.
    editor.style.setProperty("--active-line-top", `${rowTop - editor.scrollTop}px`);
    editor.style.setProperty("--active-line-height", style.lineHeight);
    editor.classList.add("active-line-visible");
  }

  function schedule() {
    if (enabled && frame === null) frame = requestAnimationFrame(update);
  }

  toggleBtn.addEventListener("click", () => {
    enabled = !enabled;
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch (_) {}
    updateButton();
    if (!enabled) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      editor.classList.remove("active-line-visible");
      mirror?.remove();
      mirror = null;
      layoutKey = "";
    }
    editor.focus();
    schedule();
  });

  ["input", "keyup", "click", "select", "selectionchange", "scroll", "focus", "blur",
    "snapdock:editorChanged", "snapdock:editorLayoutChanged"].forEach(event => {
    editor.addEventListener(event, schedule);
  });
  document.addEventListener("selectionchange", schedule);
  new ResizeObserver(schedule).observe(editor);
  document.fonts?.addEventListener("loadingdone", () => {
    layoutKey = "";
    schedule();
  });

  updateButton();
  schedule();
}
