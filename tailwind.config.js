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
        sans: ['Public Sans','Inter','system-ui','sans-serif'],
        mono: ['ui-monospace','SFMono-Regular','Consolas','monospace']
      },
      colors: Object.fromEntries(
        'gray slate neutral stone zinc indigo blue violet purple emerald green teal cyan lime yellow amber orange red rose sky pink fuchsia'
          .split(' ').map(name => [name, {
            50:'#f5f3ea',100:'#e6e4da',200:'#bab9b0',300:'#bab9b0',400:'#85867e',
            500:'#555750',600:'#40413d',700:'#32332e',800:'#292a26',900:'#20211e',950:'#171815'
          }])
      )
    }
  },
  plugins: []
};
