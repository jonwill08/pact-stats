/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        elev: 'var(--elev)',
        panel: 'var(--panel)',
        fg: 'var(--fg)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        accent: 'var(--accent)',
        soft: 'var(--soft)',
        ink: 'var(--ink)',
        gold: 'var(--gold)',
        good: 'var(--good)',
        bad: 'var(--bad)',
        head: 'var(--head)',
        ice: 'var(--ice)',
        baby: 'var(--baby)',
        navy: 'var(--navy)',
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
