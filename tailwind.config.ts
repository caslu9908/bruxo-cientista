import type { Config } from 'tailwindcss';
import typography from '@tailwindcss/typography';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#070708',
          900: '#101012',
          850: '#141417',
          800: '#17171A',
          700: '#242429',
          600: '#33333A',
        },
        brown: {
          50: '#FBF5EE',
          100: '#F5E6D3',
          200: '#E8CBA8',
          300: '#D4A574',
          400: '#C2854E',
          500: '#A46331',
          600: '#874D22',
          700: '#693917',
          800: '#47250E',
          900: '#241207',
        },
        alchemy: {
          400: '#D4A574',
          500: '#A46331',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-merriweather)', 'Georgia', 'serif'],
        mono: ['var(--font-jetbrains)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [typography],
};

export default config;
