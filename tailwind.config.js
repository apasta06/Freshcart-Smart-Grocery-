/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
      },
      colors: {
        leaf: {
          50: '#f1f8f1', 100: '#dceedd', 200: '#bbddbd',
          300: '#8cc490', 400: '#57a55d', 500: '#34883b',
          600: '#256d2c', 700: '#1f5625', 800: '#1c4621', 900: '#183a1d',
        },
        ink: '#10231a',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,35,26,0.04), 0 8px 24px -12px rgba(16,35,26,0.18)',
        float: '0 12px 40px -12px rgba(16,35,26,0.30)',
      },
    },
  },
  plugins: [],
}
