/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      borderRadius: { sm: '6px', DEFAULT: '8px', md: '10px', lg: '12px', xl: '16px', full: '9999px' },
      boxShadow: { card: '0 1px 2px rgb(15 23 42 / 0.04)', soft: '0 4px 12px rgb(15 23 42 / 0.06)' },
      colors: {
        brand: {
          DEFAULT: 'var(--brand-primary)',
          primary: 'var(--brand-primary)',
          navy: 'var(--brand-navy)',
          secondary: 'var(--brand-secondary)',
          cyan: 'var(--brand-cyan)',
        },
        background: 'var(--neutral-background)',
        surface: 'var(--neutral-surface)',
        primary: 'var(--neutral-text)',
        secondary: 'var(--neutral-secondary-text)',
        muted: 'var(--neutral-muted)',
        default: 'var(--neutral-border)',
        success: 'var(--status-delivered)',
        warning: 'var(--status-out-for-delivery)',
        danger: 'var(--status-failed)',
        status: {
          created: 'var(--status-created)',
          assigned: 'var(--status-assigned)',
          out_for_delivery: 'var(--status-out-for-delivery)',
          delivered: 'var(--status-delivered)',
          failed: 'var(--status-failed)',
          returned: 'var(--status-returned)',
          cancelled: 'var(--status-cancelled)',
        },
      },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'Arial', 'sans-serif'] },
      fontSize: {
        xs: ['12px', { lineHeight: '1.4' }],
        sm: ['14px', { lineHeight: '1.55' }],
        base: ['14px', { lineHeight: '1.55' }],
        lg: ['16px', { lineHeight: '1.5', fontWeight: '600' }],
        xl: ['20px', { lineHeight: '1.35', fontWeight: '600' }],
        '2xl': ['28px', { lineHeight: '1.25', fontWeight: '600' }],
        metric: ['30px', { lineHeight: '1.2', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
}
