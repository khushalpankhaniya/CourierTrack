export const colors = {
  brand: {
    primary: '#2563EB',
    navy: '#172554',
    secondary: '#DBEAFE',
    cyan: '#0891B2',
  },
  neutral: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    border: '#E2E8F0',
    text: '#0F172A',
    secondaryText: '#64748B',
    muted: '#94A3B8',
  },
  status: {
    created: '#64748B',
    assigned: '#2563EB',
    out_for_delivery: '#D97706',
    delivered: '#16A34A',
    failed: '#DC2626',
    returned: '#7C3AED',
    cancelled: '#64748B',
  },
  semantic: {
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
  },
} as const

export type ParcelStatus = keyof typeof colors.status
