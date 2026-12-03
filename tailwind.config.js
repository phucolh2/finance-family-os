/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        family: {
          bg: '#fff8ef',
          bgDark: '#fff0dd',
          bgDeep: '#f7dec1',
          surface: 'rgba(255, 255, 255, 0.92)',
          text: '#2c2119',
          textMuted: '#6b584b',
          textLight: '#967b67',
          accent: '#d97706',
          accentDark: '#b45309',
          primary: '#b45309',
          border: 'rgba(125, 83, 45, 0.14)',
        }
      },
      boxShadow: {
        '2xs': '0 1px 2px rgba(44, 33, 25, 0.04)',
        'xs': '0 2px 6px -1px rgba(44, 33, 25, 0.06)',
        'family-xs': '0 1px 2px rgba(47, 36, 29, 0.04)',
        'family-sm': '0 4px 14px -3px rgba(92, 61, 33, 0.07), 0 2px 6px -2px rgba(92, 61, 33, 0.04)',
        'family-md': '0 12px 32px -8px rgba(92, 61, 33, 0.10), 0 4px 12px -4px rgba(92, 61, 33, 0.05)',
        'family-glow': '0 6px 20px -4px rgba(217, 119, 6, 0.28)',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
