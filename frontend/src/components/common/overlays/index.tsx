import { Menu, MenuItem, Tooltip as MuiTooltip, type MenuProps, type TooltipProps } from '@mui/material'
import { useState, type ReactElement } from 'react'
import { IconButton } from '../buttons'

export const Tooltip = (props: TooltipProps) => <MuiTooltip arrow enterDelay={300} {...props} />

export interface DropdownAction {
  label: string
  onClick: () => void
  disabled?: boolean
  destructive?: boolean
}

export function DropdownMenu({
  actions,
  triggerLabel = 'Open actions',
  children,
  menuProps,
}: {
  actions: DropdownAction[]
  triggerLabel?: string
  children?: ReactElement
  menuProps?: Partial<MenuProps>
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const close = () => setAnchor(null)
  return (
    <>
      {children
        ? <span onClick={(event) => setAnchor(event.currentTarget as HTMLElement)}>{children}</span>
        : <IconButton aria-label={triggerLabel} onClick={(event) => setAnchor(event.currentTarget)}><span aria-hidden="true">•••</span></IconButton>}
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close} {...menuProps}>
        {actions.map((action) => (
          <MenuItem
            key={action.label}
            disabled={action.disabled}
            sx={action.destructive ? { color: 'error.main' } : undefined}
            onClick={() => { close(); action.onClick() }}
          >
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
