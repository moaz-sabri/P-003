/** "system" removes the attribute so the prefers-color-scheme media query decides. */
export function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") root.dataset.theme = theme; else delete root.dataset.theme;
}
