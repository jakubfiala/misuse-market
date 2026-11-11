/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Indigo-tinted gray scale. 600-950 are translucent so panels and borders
        // everywhere pick up the glowing page background (glassmorphism).
        gray: {
          50: '#f6f6fe',
          100: '#ebebfa',
          200: '#d4d5ee',
          300: '#b0b2d6',
          400: '#8b8db5',
          500: '#686a92',
          600: 'rgba(167, 139, 250, 0.18)',
          700: 'rgba(148, 150, 255, 0.12)',
          800: 'rgba(28, 28, 58, 0.62)',
          900: 'rgba(16, 16, 36, 0.72)',
          950: 'rgba(7, 7, 18, 0.8)',
        },
        'primary-background': {
          DEFAULT: 'rgba(9, 9, 22, 0.55)',
        },
        surface: {
          DEFAULT: 'rgba(22, 22, 48, 0.5)',
          raised: 'rgba(60, 60, 110, 0.32)',
          border: 'rgba(255, 255, 255, 0.07)',
        },
        accent: {
          DEFAULT: '#8b5cf6',
          hover: '#a78bfa',
        },
        yes: {
          DEFAULT: '#20b26c',
          hover: '#27c77a',
          soft: 'rgba(16, 185, 129, 0.14)',
        },
        no: {
          DEFAULT: '#e5484d',
          hover: '#f05a5f',
          soft: 'rgba(229, 72, 77, 0.14)',
        },
        'custom-gray-verylight': {
          DEFAULT: '#DBD4D3',
        },
        'custom-gray-light': {
          DEFAULT: '#8b8db5',
        },
        'custom-gray-dark': {
          DEFAULT: 'rgba(28, 28, 58, 0.62)',
        },
        'beige': {
          DEFAULT: '#F9D3A5',
          hover: '#F9D3A5',
          active: '#F9D3A5'
        },
        'green-btn': {
          DEFAULT: '#20b26c',
          hover: '#27c77a',
          'border-default': '#20b26c',
          'border-hover': '#27c77a',
        },
        'red-btn': {
          DEFAULT: '#e5484d',
          hover: '#f05a5f',
          'border-default': '#e5484d',
          'border-hover': '#f05a5f',
        },
        'gold-btn': {
          DEFAULT: '#FFC107',
          hover: '#FFC107',
          active: '#FFC107',
        },
        'neutral-btn': {
          DEFAULT: '#8b5cf6',
          hover: '#a78bfa',
          active: '#8b5cf6',
        },
        // Legacy name kept for the ~100 existing usages; it is now the violet accent.
        'primary-pink': {
          DEFAULT: '#8b5cf6',
        },
        'info-blue': {
          DEFAULT: '#17a2b8',
        },
        'warning-orange': {
          DEFAULT: '#ffc107',
        },
      },
      borderRadius: {
        'badge': '12px'
      },
      spacing: {
        'sidebar': '8rem', // more rem means sidebar thicker
      },
      zIndex: {
        'sidebar': 40, // higher number means more on top
      },
    },
  },
  plugins: [],
};
