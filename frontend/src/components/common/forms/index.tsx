import { useState } from 'react'
import {
  FormControl,
  FormHelperText,
  InputAdornment,
  InputLabel,
  MenuItem,
  OutlinedInput,
  TextField,
  type TextFieldProps,
} from '@mui/material'
import { IconButton } from '../buttons'

export function FormLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-secondary">{children}</label>
}

export function FormError({ children }: { children?: React.ReactNode }) {
  return children ? <p role="alert" className="mt-1 text-xs text-danger">{children}</p> : null
}

export function FormField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <FormControl fullWidth error={Boolean(error)}>
      <InputLabel shrink>{label}</InputLabel>
      {children}
      {error && <FormHelperText>{error}</FormHelperText>}
    </FormControl>
  )
}

export function FormInput(props: TextFieldProps) {
  return <TextField {...props} />
}

export function FormPasswordInput(props: TextFieldProps) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      slotProps={{
        ...props.slotProps,
        input: {
          ...props.slotProps?.input,
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible((current) => !current)}
                edge="end"
              >
                <span aria-hidden="true">{visible ? 'Hide' : 'Show'}</span>
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

export interface SelectOption {
  label: string
  value: string
}

export function FormSelect({
  label,
  options,
  ...props
}: Omit<TextFieldProps, 'select'> & { options: SelectOption[] }) {
  return (
    <TextField select label={label} {...props}>
      {options.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
    </TextField>
  )
}

export function FormTextarea(props: TextFieldProps) {
  return <TextField multiline minRows={3} {...props} />
}

export function SearchInput(props: TextFieldProps) {
  return (
    <TextField
      {...props}
      placeholder={props.placeholder ?? 'Search'}
      slotProps={{
        ...props.slotProps,
        input: {
          ...props.slotProps?.input,
          startAdornment: <InputAdornment position="start"><span aria-hidden="true">⌕</span></InputAdornment>,
        },
      }}
    />
  )
}

export function FormDatePicker(props: TextFieldProps) {
  return (
    <TextField
      {...props}
      type="date"
      slotProps={{
        ...props.slotProps,
        inputLabel: { ...props.slotProps?.inputLabel, shrink: true },
      }}
    />
  )
}

export { OutlinedInput }
