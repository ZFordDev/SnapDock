const fs = require("fs");
const path = require("path");

const themesDirectory = path.join(__dirname, "..", "src", "styles", "themes");

// ZFordDev: discover each theme once at build time, keeping CSS and dropdown choices together.
module.exports = {
  name: "snapdock-themes",
  setup(build) {
    build.onResolve({ filter: /^snapdock:themes$/ }, () => ({
      path: "registry",
      namespace: "snapdock-themes",
    }));

    build.onLoad({ filter: /.*/, namespace: "snapdock-themes" }, () => {
      const themes = fs.readdirSync(themesDirectory, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith(".css"))
        .map(entry => {
          const id = path.basename(entry.name, ".css");
          if (!/^[a-z][a-z0-9-]*$/.test(id)) {
            throw new Error(`Theme filename must use lowercase letters, numbers, and hyphens: ${entry.name}`);
          }
          const css = fs.readFileSync(path.join(themesDirectory, entry.name), "utf8");
          const name = css.match(/\/\*\s*@theme-name:\s*([^\r\n*]+?)\s*\*\//)?.[1].trim();
          if (!name) {
            throw new Error(`Theme ${entry.name} needs a /* @theme-name: Display Name */ comment.`);
          }
          return { id, name };
        });

      // ZFordDev: keep a known fallback available when an old saved theme is removed.
      if (!themes.some(theme => theme.id === "light")) {
        throw new Error("The default light.css theme is required.");
      }
      themes.sort((a, b) => a.id === "light" ? -1 : b.id === "light" ? 1 : a.name.localeCompare(b.name, "en"));

      return {
        contents: themes.map(theme => `import ${JSON.stringify(`./${theme.id}.css`)};`).join("\n")
          + `\nexport default ${JSON.stringify(themes)};`,
        loader: "js",
        resolveDir: themesDirectory,
      };
    });
  },
};
