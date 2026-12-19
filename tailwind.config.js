/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './drop/templates/**/*.html',
    './drop/static/drop/js/**/*.js',
  ],
  theme: {
    extend: {
      fontFamily: {
        spidey: ['Bangers', 'cursive'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        spidey: {
          red: '#E23636',
          blue: '#518CCA',
          dark: '#0f0f13',
        },
      },
    },
  },
  plugins: [],
};
