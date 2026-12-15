import { createTheme, type Theme } from '@mui/material/styles'
import { colors } from './colors'
import { typography } from './typography'

const shadows = [
  'none',
  '0 1px 2px rgb(15 23 42 / 0.04)',
  '0 2px 6px rgb(15 23 42 / 0.05)',
  ...Array(22).fill('0 4px 12px rgb(15 23 42 / 0.06)'),
] as Theme['shadows']

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: colors.brand.primary, dark: colors.brand.navy, light: colors.brand.secondary },
    secondary: { main: colors.brand.cyan },
    background: { default: colors.neutral.background, paper: colors.neutral.surface },
    text: { primary: colors.neutral.text, secondary: colors.neutral.secondaryText },
    divider: colors.neutral.border,
    success: { main: colors.semantic.success },
    warning: { main: colors.semantic.warning },
    error: { main: colors.semantic.danger },
    info: { main: colors.brand.cyan },
  },
  typography: {
    fontFamily: typography.fontFamily,
    h1: typography.pageTitle,
    h2: typography.sectionHeading,
    h3: typography.subheading,
    body1: typography.body,
    body2: { ...typography.body, color: colors.neutral.secondaryText },
    caption: typography.label,
    button: { fontSize: '14px', fontWeight: 600, textTransform: 'none' },
  },
  shape: { borderRadius: 10 },
  shadows,
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, minHeight: 40, paddingInline: 16 },
      },
    },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 8, backgroundColor: colors.neutral.surface },
        notchedOutline: { borderColor: colors.neutral.border },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { border: `1px solid ${colors.neutral.border}`, borderRadius: 12 },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 14, border: `1px solid ${colors.neutral.border}` } },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 7, fontWeight: 600 } } },
    MuiTableCell: {
      styleOverrides: {
        head: {
          color: colors.neutral.secondaryText,
          backgroundColor: colors.neutral.background,
          fontWeight: 600,
          fontSize: 13,
        },
        root: { borderColor: colors.neutral.border },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: {
          fontSize: '12px',
          lineHeight: 1.4,
          marginTop: 4,
          '&.Mui-error': { fontWeight: 500 },
        },
      },
    },
  },
})
