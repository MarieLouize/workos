import type { Config } from 'tailwindcss';

const withAlpha = (token: string) =>
  `color-mix(in srgb, var(--${token}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: withAlpha('bg'),
        surface: withAlpha('surface'),
        'surface-2': withAlpha('surface-2'),
        surface2: withAlpha('surface-2'),
        border: withAlpha('border'),
        fg: withAlpha('fg'),
        muted: withAlpha('muted'),
        accent: withAlpha('accent'),
        success: withAlpha('success'),
        warning: withAlpha('warning'),
        danger: withAlpha('danger'),
        info: withAlpha('info'),
      },
      borderRadius: {
        input: '8px',
        card: '12px',
        sheet: '16px',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        lift: 'var(--shadow-lift)',
      },
    },
  },
  plugins: [],
};

export default config;
