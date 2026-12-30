/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: '#09090b',
        surface: '#18181b',
        'surface-2': '#27272a',
        line: '#27272a',
        accent: {
          DEFAULT: '#a3e635',
          muted: '#365314',
        },
        warmup: '#fbbf24',
      },
    },
  },
  plugins: [],
};
