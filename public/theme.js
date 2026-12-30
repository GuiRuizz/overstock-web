/* global localStorage, document, matchMedia */
// Runs before the first paint, so a dark page does not flash white. src/features/appearance/theme.ts
// does the rest, with the same rule.
try {
  var saved = localStorage.getItem('theme')
} catch {
  // Storage can be blocked. The page then follows the system.
}
document.documentElement.dataset.theme =
  saved === 'light' || saved === 'dark'
    ? saved
    : matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
