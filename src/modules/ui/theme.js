import themes from "snapdock:themes";

const THEME_KEY = "snapdock_theme";

export function initTheme({ selector = document.getElementById("themeSelect") } = {}) {
  const saved = localStorage.getItem(THEME_KEY) || "light";
  const selected = applyTheme(saved);

  // ZFordDev: generate choices from the same registry that loads the theme styles.
  if (selector) {
    selector.replaceChildren(...themes.map(theme => {
      const option = document.createElement("option");
      option.value = theme.id;
      option.textContent = theme.name;
      return option;
    }));
    selector.value = selected;
    selector.addEventListener("change", (e) => {
      selector.value = applyTheme(e.target.value);
    });
  }
}

export function applyTheme(theme) {
  // ZFordDev: a removed or invalid saved theme falls back to Light.
  const selected = themes.some(entry => entry.id === theme) ? theme : "light";
  themes.forEach(entry => {
    document.body.classList.remove(`${entry.id}-theme`);
  });

  // Apply the selected theme
  document.body.classList.add(`${selected}-theme`);

  // Save preference
  localStorage.setItem(THEME_KEY, selected);
  return selected;
}
