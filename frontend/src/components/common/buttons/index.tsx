import { Button, CircularProgress, IconButton as MuiIconButton, type ButtonProps, type IconButtonProps } from '@mui/material'

export function PrimaryButton(props: ButtonProps) {
  return <Button variant="contained" color="primary" {...props} />
}

export function SecondaryButton(props: ButtonProps) {
  return <Button variant="contained" color="secondary" {...props} />
}

export function OutlinedButton(props: ButtonProps) {
  return <Button variant="outlined" {...props} />
}

export function DangerButton(props: ButtonProps) {
  return <Button variant="contained" color="error" {...props} />
}

export function IconButton(props: IconButtonProps) {
  return <MuiIconButton {...props} />
}

export function LoadingButton({ loading, disabled, children, ...props }: ButtonProps & { loading?: boolean }) {
  return (
    <Button {...props} disabled={disabled || loading}>
      {loading && <CircularProgress size={16} color="inherit" className="mr-2" />}
      {children}
    </Button>
  )
}
