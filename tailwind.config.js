/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
    './apps/flipped-classroom/**/*.{html,js,jsx}'
  ],
  darkMode: 'class',
  future: {
    hoverOnlyWhenSupported: true
  },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Space Grotesk', 'Noto Sans TC', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        /* 主色：深青 (Deep Teal) — 取代原 indigo */
        indigo: {
          50:  '#eef7f7',
          100: '#d4ecec',
          200: '#a9d9da',
          300: '#74c0c2',
          400: '#40a3a6',
          500: '#1f8a8d',
          600: '#157175',
          700: '#135c60',
          800: '#144a4d',
          900: '#143d40',
          950: '#0a2426'
        },
        /* 次色：深藍青 (Deep Cerulean) — 取代原 purple */
        purple: {
          50:  '#eef4fb',
          100: '#d8e5f4',
          200: '#b4cce8',
          300: '#84aad8',
          400: '#5285c3',
          500: '#3468ab',
          600: '#26548f',
          700: '#204575',
          800: '#1e3b61',
          900: '#1c3352',
          950: '#111f34'
        }
      }
    }
  },
  plugins: []
};
