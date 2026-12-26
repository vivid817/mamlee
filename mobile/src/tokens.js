// Design tokens shared by Tailwind (tailwind.config.js) and code that needs raw values (src/theme.ts).
// Plain CommonJS so the Tailwind config can require it.
module.exports = {
  colors: {
    bg: "#faf7f2",
    card: "#ffffff",
    ink: "#2b2118", // main text
    muted: "#7a6e63",
    primary: "#e2572b",
    "primary-ink": "#ffffff", // text on primary
    line: "#e7dfd4", // borders
    danger: "#c0392b",
    good: "#2e7d32",
    chip: "#f1e7da",
  },
  radius: 12,
};
