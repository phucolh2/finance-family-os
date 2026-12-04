/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        family: {
          bg: '#faf7f2',
          bgDark: '#f3ede3',
          bgDeep: '#ebe2d5',
          surface: 'rgba(255, 255, 255, 0.96)',
          text: '#261d16',
          textMuted: '#6b584b',
          textLight: '#947e6e',
          accent: '#d97706',
          accentHover: '#b45309',
          accentDark: '#b45309',
          primary: '#b45309',
          border: 'rgba(120, 86, 52, 0.14)',
        }
      },
      boxShadow: {
        '2xs': '0 1px 2px rgba(38, 29, 22, 0.04)',
        'xs': '0 2px 6px -1px rgba(38, 29, 22, 0.06)',
        'family-xs': '0 1px 2px rgba(38, 29, 22, 0.04)',
        'family-sm': '0 4px 14px -3px rgba(78, 54, 32, 0.06), 0 2px 6px -2px rgba(78, 54, 32, 0.04)',
        'family-md': '0 12px 32px -8px rgba(78, 54, 32, 0.10), 0 4px 12px -4px rgba(78, 54, 32, 0.05)',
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
