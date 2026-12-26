import tokens from "./tokens";

// Raw values for places that can't take a className (navigation options, icon/spinner colors).
const c = tokens.colors;
export const colors = {
  bg: c.bg, card: c.card, text: c.ink, muted: c.muted,
  primary: c.primary, primaryText: c["primary-ink"], border: c.line,
  danger: c.danger, good: c.good, chip: c.chip,
};
export const radius = tokens.radius;
