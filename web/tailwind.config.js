/** @type {import('tailwindcss').Config} */
const token = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('--bg'),
        elev: token('--elev'),
        panel: token('--panel'),
        fg: token('--fg'),
        muted: token('--muted'),
        line: token('--line'),
        accent: token('--accent'),
        soft: token('--soft'),
        ink: token('--ink'),
        gold: token('--gold'),
        good: token('--good'),
        bad: token('--bad'),
        head: token('--head'),
        headfg: token('--head-fg'),
        hero: token('--hero-fg'),
        ice: token('--ice'),
        baby: token('--baby'),
        navy: token('--navy'),
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'Arial Narrow', 'sans-serif'],
        sans: ['Barlow', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      maxWidth: {
        site: '72rem',
      },
      boxShadow: {
        card: '0 1px 0 rgba(8,27,56,.04), 0 12px 28px rgba(8,27,56,.08)',
      },
    },
  },
  plugins: [],
};
