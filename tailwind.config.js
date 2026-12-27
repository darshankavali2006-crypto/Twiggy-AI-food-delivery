/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/client/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#eef7f5',
          100: '#d5ebe6',
          200: '#add7ce',
          500: '#0f6a5c',
          700: '#08473e',
          800: '#063d35',
          900: '#04332c',
          950: '#02221d',
        },
        limezest: {
          300: '#c7f77d',
          400: '#b6f25c',
          500: '#a3e635',
          600: '#84cc16',
        },
        cream: {
          50: '#fffdf4',
          100: '#fef6db',
          200: '#fbedc0',
        },
        plum: {
          50: '#fcf0f6',
          100: '#f8e0ec',
          700: '#7d1552',
          800: '#640f41',
          900: '#4a0b30',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 14px -2px rgba(4, 51, 44, 0.06), 0 1px 3px rgba(4, 51, 44, 0.04)',
        cardHover: '0 12px 30px -6px rgba(4, 51, 44, 0.12), 0 4px 10px rgba(4, 51, 44, 0.05)',
        lime: '0 6px 20px -4px rgba(163, 230, 53, 0.55)',
      },
    },
  },
  plugins: [],
};
