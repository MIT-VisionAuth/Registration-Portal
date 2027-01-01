// Colours come from CSS variables in styles.css (see the THEME section there).
// Swap palette by adding data-theme="gold|navy|sage|burgundy|teal" to the <html> tag.
const themeColor = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const themeScale = (prefix, steps) => Object.fromEntries(steps.map((s) => [s, themeColor(`${prefix}-${s}`)]));
tailwind.config = {
    theme: {
        extend: {
            colors: {
                navy: {
                    800: '#0f172a',
                    900: '#0b1329',
                    950: '#040711'
                },
                cyan: themeScale('a', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
                blue: { 600: themeColor('a-700') },
                slate: themeScale('n', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
                amber: themeScale('w', [50, 100, 300, 400, 500, 600, 700, 800, 900])
            }
        }
    }
}
