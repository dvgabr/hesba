/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef7f2',
          100: '#d6ebdf',
          500: '#2f855a',
          600: '#276749',
          700: '#22543d',
        },
      },
    },
  },
  plugins: [],
};
