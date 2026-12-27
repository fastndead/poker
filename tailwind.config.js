/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './client/**/*.{js,jsx,ts,tsx}'],
  theme: {
    fontFamily: {
      barriecito: ['Barriecito'],
      bangers: ['Bangers'],
    },
    extend: {
      colors: {
        'primary-emphasis': '#7589CC',
        'primary-dark': '#30364F',
        'secondary-emphasis': '#E1E6FA',
        'secondary-dark': '#596BA4',
        'secondary-light': '#EEF0FB',
        'primary-idle': '#BAC8EC',
        'secondary-idle': '#F1F3FC',
        'danger': '#BF4949',
        'black': '#34394F',
        'grey': '#B3BACD',
        'modal-grey': '#BDBDBD',
        'light-grey': '#EEF0F7',
      },
      borderRadius: {
        '3xl': '30px',
      },
      backgroundSize: {
        '200%': '200%',
      },
      boxShadow: {
        'button-primary-emphasis': '0px 2px 2px 1px',
        'input-border': '0px 0px 0px 1px',
        'input-border-hover': '0px 0px 0px 2px',
        'card': '-2px 4px 2px rgba(0, 0, 0, 0.25)',
        'modal': '-2px 4px 2px #7893DC',
      },
      spacing: {},
    },
  },
  plugins: [],
}
