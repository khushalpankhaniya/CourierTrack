import { Alert, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, type AlertColor, type DialogProps } from '@mui/material'
import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren } from 'react'
import { PrimaryButton, OutlinedButton, DangerButton } from '../buttons'
import { colors, type ParcelStatus } from '../../../theme'

const statusLabels: Record<ParcelStatus, string> = {
  created: 'Created',
  assigned: 'Assigned',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  failed: 'Failed',
  returned: 'Returned',
  cancelled: 'Cancelled',
}

export function StatusBadge({ status }: { status: ParcelStatus }) {
  const color = colors.status[status]
  return (
    <Chip
      size="small"
      label={
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
          {statusLabels[status]}
        </span>
      }
      sx={{ bgcolor: `color-mix(in srgb, ${color} 12%, white)`, color, border: `1px solid color-mix(in srgb, ${color} 24%, white)` }}
    />
  )
}

export function LoadingSpinner({ label = 'Loading', size = 28 }: { label?: string; size?: number }) {
  return <CircularProgress size={size} aria-label={label} />
}

export function PageLoader({ label = 'Loading page' }: { label?: string }) {
  return <div className="flex min-h-64 items-center justify-center gap-3 text-secondary"><LoadingSpinner label={label} />{label}</div>
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-default bg-surface px-6 py-8 text-center">
      <p className="font-semibold text-primary">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-secondary">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', description, onRetry }: { title?: string; description?: string; onRetry?: () => void }) {
  return (
    <Alert severity="error" action={onRetry ? <PrimaryButton size="small" onClick={onRetry}>Try again</PrimaryButton> : undefined}>
      <strong>{title}</strong>{description && <div>{description}</div>}
    </Alert>
  )
}

export function SuccessAlert({ children, onClose }: { children: React.ReactNode; onClose?: () => void }) {
  return <Alert severity="success" onClose={onClose}>{children}</Alert>
}

export function AppModal({ title, children, actions, ...props }: DialogProps & { title: string; actions?: React.ReactNode }) {
  return (
    <Dialog fullWidth maxWidth="sm" {...props}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
      {actions && <DialogActions>{actions}</DialogActions>}
    </Dialog>
  )
}

interface ToastMessage {
  message: string
  severity: AlertColor
}

interface ToastContextValue {
  showToast: (message: string, severity?: AlertColor) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const showToast = useCallback((message: string, severity: AlertColor = 'success') => setToast({ message, severity }), [])
  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4500}
        onClose={(_, reason) => {
          if (reason !== 'clickaway') setToast(null)
        }}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        sx={{ zIndex: (theme) => theme.zIndex.snackbar + 10 }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} sx={{ width: '100%', boxShadow: 3 }}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}

export function ConfirmDialog({
  open,
  title = 'Confirm action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  loading?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <AppModal open={open} onClose={onCancel} title={title} actions={
      <>
        <OutlinedButton onClick={onCancel} disabled={loading}>{cancelLabel}</OutlinedButton>
        {destructive
          ? <DangerButton onClick={onConfirm} disabled={loading}>{confirmLabel}</DangerButton>
          : <PrimaryButton onClick={onConfirm} disabled={loading}>{confirmLabel}</PrimaryButton>}
      </>
    }>
      <p className="text-sm text-secondary">{message}</p>
    </AppModal>
  )
}

export { Alert }
