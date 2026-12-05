const FIND_TOGGLE_EVENT = "snapdock:find:toggle";

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function createFindState(text = "", query = "", options = {}) {
  const normalizedQuery = (query ?? "").toString().trim();
  if (!normalizedQuery) {
    return {
      query: "",
      matches: [],
      activeIndex: -1,
      count: 0
    };
  }

  const flags = options.caseSensitive ? "g" : "gi";
  const regex = new RegExp(escapeRegExp(normalizedQuery), flags);
  const matches = [];
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }

    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0]
    });

    if (regex.lastIndex === match.index) {
      regex.lastIndex += 1;
    }
  }

  return {
    query: normalizedQuery,
    matches,
    activeIndex: matches.length ? 0 : -1,
    count: matches.length
  };
}

export function findNextMatch(state, currentIndex = state.activeIndex ?? -1) {
  if (!state?.matches?.length) return state;
  const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % state.matches.length;
  return { ...state, activeIndex: nextIndex, index: nextIndex };
}

export function findPreviousMatch(state, currentIndex = state.activeIndex ?? -1) {
  if (!state?.matches?.length) return state;
  const previousIndex = currentIndex < 0
    ? state.matches.length - 1
    : (currentIndex - 1 + state.matches.length) % state.matches.length;
  return { ...state, activeIndex: previousIndex, index: previousIndex };
}

export function getMatchSummary(state) {
  if (!state?.matches?.length) {
    return state?.query ? "No matches" : "Find in document";
  }

  return `${state.matches.length} match${state.matches.length === 1 ? "" : "es"}`;
}

export function replaceMatchRanges(text, matches, replacement) {
  const parts = [];
  let end = 0;

  // ZFordDev: use the original ranges so inserted text can't become another match in this pass.
  for (const match of matches) {
    parts.push(text.slice(end, match.start), replacement);
    end = match.end;
  }

  parts.push(text.slice(end));
  return parts.join("");
}

export function getScrollTarget(text = "", index = 0, options = {}) {
  const lineHeight = options.lineHeight || 20;
  const viewportHeight = options.viewportHeight || 240;
  const lineIndex = (text.slice(0, index).match(/\n/g) || []).length;
  const targetTop = lineIndex * lineHeight - viewportHeight / 3;

  return Math.max(0, targetTop);
}

export function initFindBox({ editor, host }) {
  if (!editor) {
    return {
      openFind() {},
      closeFind() {},
      focusFind() {},
      isVisible() { return false; }
    };
  }

  const container = host || editor.parentElement;
  if (!container) {
    return {
      openFind() {},
      closeFind() {},
      focusFind() {},
      isVisible() { return false; }
    };
  }

  const bar = document.createElement("div");
  bar.className = "find-bar";
  bar.innerHTML = `
    <div class="find-bar__row">
      <span class="find-bar__icon" aria-hidden="true">⌕</span>
      <input type="text" class="find-bar__input" data-field="find" placeholder="Find in document" aria-label="Find" />
      <span class="find-bar__summary" role="status">Find in document</span>
      <button class="find-bar__button" data-action="prev" type="button" aria-label="Previous match">↑</button>
      <button class="find-bar__button" data-action="next" type="button" aria-label="Next match">↓</button>
      <button class="find-bar__button" data-action="toggle-replace" type="button" aria-expanded="false" aria-controls="find-replace-row">Replace…</button>
      <button class="find-bar__button find-bar__close" data-action="close" type="button" aria-label="Close Find">✕</button>
    </div>
    <div class="find-bar__row" id="find-replace-row" hidden>
      <input type="text" class="find-bar__input" data-field="replace" placeholder="Replace with" aria-label="Replace with" />
      <button class="find-bar__button" data-action="replace" type="button" disabled>Replace</button>
      <button class="find-bar__button" data-action="replace-all" type="button" disabled>Replace All</button>
    </div>
  `;

  const input = bar.querySelector('[data-field="find"]');
  const summary = bar.querySelector(".find-bar__summary");
  const prevBtn = bar.querySelector('[data-action="prev"]');
  const nextBtn = bar.querySelector('[data-action="next"]');
  const replaceToggle = bar.querySelector('[data-action="toggle-replace"]');
  const replaceRow = bar.querySelector("#find-replace-row");
  const replaceInput = bar.querySelector('[data-field="replace"]');
  const replaceBtn = bar.querySelector('[data-action="replace"]');
  const replaceAllBtn = bar.querySelector('[data-action="replace-all"]');

  container.appendChild(bar);

  let searchedText = editor.value;
  let currentState = createFindState(searchedText, "");

  function isVisible() {
    return bar.classList.contains("is-visible");
  }

  function clearSelection() {
    if (typeof editor.setSelectionRange === "function") {
      editor.setSelectionRange(editor.value.length, editor.value.length);
    }
  }

  function applySelection(index, focusEditor = true) {
    if (!currentState.matches.length) {
      clearSelection();
      return;
    }

    const safeIndex = (index + currentState.matches.length) % currentState.matches.length;
    const match = currentState.matches[safeIndex];
    if (!match) {
      clearSelection();
      return;
    }

    if (focusEditor) editor.focus();
    editor.setSelectionRange(match.start, match.end);
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 20;
    const viewportHeight = editor.clientHeight || 240;
    editor.scrollTop = getScrollTarget(editor.value, match.start, {
      lineHeight,
      viewportHeight
    });
    currentState = { ...currentState, activeIndex: safeIndex };
    summary.textContent = `${safeIndex + 1}/${currentState.matches.length}`;
  }

  function updateState(query, from = 0) {
    searchedText = editor.value;
    currentState = createFindState(searchedText, query);
    const hasMatches = currentState.count > 0;
    prevBtn.disabled = currentState.count < 2;
    nextBtn.disabled = prevBtn.disabled;
    replaceBtn.disabled = !hasMatches;
    replaceAllBtn.disabled = !hasMatches;
    bar.classList.toggle("has-results", hasMatches);

    if (!hasMatches) {
      summary.textContent = getMatchSummary(currentState);
      clearSelection();
      return;
    }

    const nextIndex = currentState.matches.findIndex(match => match.start >= from);
    applySelection(Math.max(0, nextIndex), false);
  }

  function replaceCurrentMatches(replaceAll) {
    if (searchedText !== editor.value) {
      updateState(input.value);
      return;
    }

    const activeMatch = currentState.matches[currentState.activeIndex];
    if (!activeMatch) return;

    const replacement = replaceInput.value;
    const matches = replaceAll ? currentState.matches : [activeMatch];
    const updatedText = replaceMatchRanges(searchedText, matches, replacement);
    const changed = updatedText !== searchedText;
    const from = replaceAll ? 0 : activeMatch.start + replacement.length;

    if (changed) editor.setRangeText(updatedText, 0, searchedText.length, "preserve");
    replaceInput.focus();
    updateState(input.value, from);
    if (changed) editor.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function setReplaceVisible(visible) {
    replaceRow.hidden = !visible;
    replaceToggle.setAttribute("aria-expanded", String(visible));
    if (visible) replaceInput.focus();
  }

  function showFindBar(preselect = true) {
    bar.classList.add("is-visible");
    if (preselect) {
      const selection = window.getSelection?.()?.toString()?.trim();
      const prefill = selection || editor.value.slice(editor.selectionStart, editor.selectionEnd).trim();
      input.value = prefill;
    }
    updateState(input.value);
    input.focus();
    input.select();
  }

  function hideFindBar() {
    bar.classList.remove("is-visible");
    setReplaceVisible(false);
    clearSelection();
  }

  input.addEventListener("input", (event) => {
    updateState(event.target.value);
  });

  editor.addEventListener("input", () => {
    if (isVisible() && searchedText !== editor.value) {
      updateState(input.value);
    }
  });

  editor.addEventListener("snapdock:editorChanged", () => {
    if (isVisible()) updateState(input.value);
  });

  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      hideFindBar();
    } else if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      currentState = event.shiftKey ? findPreviousMatch(currentState) : findNextMatch(currentState);
      applySelection(currentState.activeIndex);
    } else if (event.key === "Enter" && event.target === replaceInput && !event.isComposing) {
      event.preventDefault();
      replaceCurrentMatches(false);
    }
  });

  bar.addEventListener("click", (event) => {
    const action = event.target.closest("button")?.dataset.action;
    if (!action) return;

    event.preventDefault();
    if (action === "next") {
      currentState = findNextMatch(currentState);
      applySelection(currentState.activeIndex);
    } else if (action === "prev") {
      currentState = findPreviousMatch(currentState);
      applySelection(currentState.activeIndex);
    } else if (action === "toggle-replace") {
      setReplaceVisible(replaceRow.hidden);
    } else if (action === "replace" || action === "replace-all") {
      replaceCurrentMatches(action === "replace-all");
    } else if (action === "close") {
      hideFindBar();
    }
  });

  document.addEventListener(FIND_TOGGLE_EVENT, () => {
    if (isVisible()) {
      hideFindBar();
    } else {
      showFindBar();
    }
  });

  return {
    openFind() {
      showFindBar(true);
    },
    closeFind() {
      hideFindBar();
    },
    focusFind() {
      showFindBar(false);
    },
    isVisible
  };
}

export function toggleFindBox() {
  document.dispatchEvent(new CustomEvent(FIND_TOGGLE_EVENT));
}
