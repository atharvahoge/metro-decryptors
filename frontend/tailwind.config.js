/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#081828',
          900: '#0F2942',
          800: '#173A5E',
          700: '#214E7A',
        },
        teal: {
          700: '#0A5C60',
          600: '#0D7377',
          500: '#14919B',
          50: '#EFFAFB',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};

