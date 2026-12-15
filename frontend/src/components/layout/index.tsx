import { useState, type PropsWithChildren, type ReactNode } from 'react'
import { Avatar, Button, IconButton as MuiIconButton, Menu, MenuItem, Tooltip } from '@mui/material'
import { Link, NavLink } from 'react-router-dom'
import { AppIcon, type AppIconName } from '../common/icons'
import { UserAvatar } from '../common/data-display'

type NavigationItem = {
  label: string
  icon: AppIconName
  href?: string
  end?: boolean
}

const navigationSections: { label: string; items: NavigationItem[] }[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', icon: 'dashboard', href: '/admin', end: true }],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Parcels', icon: 'package', href: '/admin/parcels', end: false },
      { label: 'Assignments', icon: 'assignments' },
      { label: 'Live Tracking', icon: 'pin' },
      { label: 'Runs', icon: 'route' },
    ],
  },
  {
    label: 'Management',
    items: [{ label: 'Riders', icon: 'users' }],
  },
  {
    label: 'System',
    items: [{ label: 'Settings', icon: 'settings' }],
  },
]

export function PageContainer({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  return <div className={`mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-4 ${className}`}>{children}</div>
}

export type BreadcrumbItem = string | { label: string; to?: string }

export function PageHeader({ title, description, breadcrumbs, actions }: { title: string; description?: string; breadcrumbs?: BreadcrumbItem[]; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        {breadcrumbs && (
          <p className="mb-2 text-sm text-secondary">
            {breadcrumbs.map((item) => (typeof item === 'string' ? item : item.label)).join(' / ')}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-primary sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function ContentSection({ title, description, action, children }: PropsWithChildren<{ title?: string; description?: string; action?: ReactNode }>) {
  return (
    <section className="mb-6">
      {(title || action) && <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div>{title && <h2 className="text-xl font-semibold text-primary">{title}</h2>}{description && <p className="mt-1 text-sm text-secondary">{description}</p>}</div>{action}</div>}
      {children}
    </section>
  )
}

export function AppSidebar({
  mobileOpen,
  onNavigate,
  userName = 'Admin',
}: {
  mobileOpen?: boolean
  onNavigate?: () => void
  userName?: string
}) {
  return (
    <aside className={`${mobileOpen ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-30 flex w-56 flex-col border-r border-default bg-surface lg:flex`}>
      <Link to="/admin" className="flex h-16 items-center gap-3 border-b border-default px-4 no-underline">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white">CT</span>
        <span><span className="block text-sm font-bold text-primary">CourierTrack</span><span className="block text-xs text-secondary">Operations</span></span>
      </Link>
      <nav aria-label="Main navigation" className="flex-1 space-y-4 overflow-y-auto px-3 py-5">
        {navigationSections.map((section) => (
          <div key={section.label}>
            <p className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">{section.label}</p>
            <div className="space-y-0.5">
              {section.items.map((item) =>
                item.href ? (
                  <NavLink
                    key={item.label}
                    to={item.href}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium no-underline transition-colors ${isActive ? 'bg-brand-secondary text-brand' : 'text-secondary hover:bg-background hover:text-primary'}`}
                  >
                    <AppIcon name={item.icon} size={16} className="shrink-0" />
                    {item.label}
                  </NavLink>
                ) : (
                  // Keep future modules visible without sending users to routes that do not exist yet.
                  <span
                    key={item.label}
                    aria-disabled="true"
                    title="Available in a later phase"
                    className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-secondary/70"
                  >
                    <AppIcon name={item.icon} size={16} className="shrink-0" />
                    {item.label}
                  </span>
                ),
              )}
            </div>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-default p-3">
        <UserAvatar name={userName} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-primary">{userName}</p>
          <p className="text-xs text-secondary">Administrator</p>
        </div>
      </div>
    </aside>
  )
}

export function AppHeader({
  onMenuClick,
  userName = 'Admin',
  onLogout,
  breadcrumbs = [{ label: 'Operations', to: '/admin' }],
}: {
  onMenuClick?: () => void
  userName?: string
  onLogout?: () => void
  breadcrumbs?: BreadcrumbItem[]
}) {
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null)

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-default bg-surface/95 px-3 backdrop-blur sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <MuiIconButton aria-label="Open navigation" onClick={onMenuClick} className="lg:!hidden">
          <AppIcon name="menu" />
        </MuiIconButton>
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center text-sm">
          <ol className="flex min-w-0 items-center gap-1.5">
            {breadcrumbs.map((crumb, index) => {
              const item = typeof crumb === 'string' ? { label: crumb } : crumb
              const isLast = index === breadcrumbs.length - 1
              return (
                <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                  {index > 0 && <span className="text-muted" aria-hidden="true">/</span>}
                  {item.to && !isLast ? (
                    <Link
                      to={item.to}
                      className="truncate text-secondary no-underline transition-colors hover:text-primary hover:underline"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className={isLast ? 'truncate font-semibold text-primary' : 'truncate text-secondary'}
                    >
                      {item.label}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <Tooltip title="Notifications are not enabled yet">
          <span>
            <MuiIconButton aria-label="Notifications" disabled size="small">
              <span className="relative">
                <AppIcon name="bell" size={18} />
                <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-red-500" />
              </span>
            </MuiIconButton>
          </span>
        </Tooltip>
        <Button
          variant="text"
          color="inherit"
          onClick={(event) => setProfileAnchor(event.currentTarget)}
          aria-label="Open profile menu"
          aria-haspopup="menu"
          aria-expanded={Boolean(profileAnchor)}
          className="!min-w-0 !px-1"
        >
          <UserAvatar name={userName} size={30} />
          <span className="ml-1.5 hidden text-sm sm:inline">{userName}</span>
          <AppIcon name="chevronDown" size={14} className="ml-1" />
        </Button>
        <Menu anchorEl={profileAnchor} open={Boolean(profileAnchor)} onClose={() => setProfileAnchor(null)}>
          <MenuItem disabled>{userName}</MenuItem>
          {onLogout && (
            <MenuItem
              onClick={() => {
                setProfileAnchor(null)
                onLogout()
              }}
            >
              Logout
            </MenuItem>
          )}
        </Menu>
      </div>
    </header>
  )
}

export function AdminLayout({
  children,
  title,
  description,
  actions,
  userName,
  onLogout,
  breadcrumbs,
}: PropsWithChildren<{
  title: string
  description?: string
  actions?: ReactNode
  userName?: string
  onLogout?: () => void
  breadcrumbs?: BreadcrumbItem[]
}>) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const resolvedBreadcrumbs = breadcrumbs ?? [{ label: 'Operations', to: '/admin' }, { label: title }]
  return (
    <div className="min-h-screen bg-background">
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-20 bg-primary/30 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <AppSidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} userName={userName} />
      <div className="min-h-screen lg:pl-56"><AppHeader onMenuClick={() => setMobileOpen((open) => !open)} userName={userName} onLogout={onLogout} breadcrumbs={resolvedBreadcrumbs} /><PageContainer><PageHeader title={title} description={description} actions={actions} />{children}</PageContainer></div>
    </div>
  )
}

export function RiderLayout({ children, title = 'My deliveries', preview = false }: PropsWithChildren<{ title?: string; preview?: boolean }>) {
  return (
    <div className={`${preview ? 'min-h-0' : 'min-h-screen'} bg-background`}>
      <header className={`${preview ? '' : 'sticky top-0 z-10'} border-b border-default bg-surface px-4 py-3`}><div className="mx-auto flex max-w-3xl items-center justify-between"><strong className="text-sm">CourierTrack Rider</strong><Avatar sx={{ width: 34, height: 34 }}>R</Avatar></div></header>
      <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 sm:pb-6"><h1 className="mb-5 text-2xl font-semibold">{title}</h1>{children}</main>
      <nav aria-label="Rider navigation" className={`${preview ? 'flex' : 'fixed inset-x-0 bottom-0 sm:hidden'} justify-around border-t border-default bg-surface p-3`}><a href="#deliveries" className="text-sm font-medium text-brand">Deliveries</a><a href="#run" className="text-sm text-secondary">Current run</a><a href="#profile" className="text-sm text-secondary">Profile</a></nav>
    </div>
  )
}

export function PublicLayout({ children, preview = false }: PropsWithChildren<{ preview?: boolean }>) {
  return <div className={`${preview ? 'min-h-0' : 'min-h-screen'} bg-background`}><header className="border-b border-default bg-surface px-4 py-4"><div className="mx-auto max-w-5xl font-semibold text-primary">CourierTrack <span className="text-brand">Lite</span></div></header><main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-10">{children}</main></div>
}

export function DashboardFrame({ title, children }: PropsWithChildren<{ title: string }>) {
  return <AdminLayout title={title}>{children}</AdminLayout>
}
