/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Navy-tinted gray scale: restyles every existing gray-* class at once.
        gray: {
          50: '#f5f8fb',
          100: '#e8eef4',
          200: '#cfd9e3',
          300: '#acbccb',
          400: '#8597aa',
          500: '#627589',
          600: '#435568',
          700: '#2e3e4f',
          800: '#1f2b38',
          900: '#17212b',
          950: '#0f171f',
        },
        'primary-background': {
          DEFAULT: '#111a23',
        },
        surface: {
          DEFAULT: '#18232e',
          raised: '#1f2c39',
          border: '#2a3a4a',
        },
        accent: {
          DEFAULT: '#2f7cf6',
          hover: '#4a8ff8',
        },
        yes: {
          DEFAULT: '#20b26c',
          hover: '#27c77a',
          soft: 'rgba(32, 178, 108, 0.14)',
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
          DEFAULT: '#8597aa',
        },
        'custom-gray-dark': {
          DEFAULT: '#1f2b38',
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
          DEFAULT: '#2f7cf6',
          hover: '#4a8ff8',
          active: '#2f7cf6',
        },
        // Legacy name kept for the ~100 existing usages; it is now the blue accent.
        'primary-pink': {
          DEFAULT: '#2f7cf6',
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
