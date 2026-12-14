import { useState, type PropsWithChildren, type ReactNode } from 'react'
import { Avatar, IconButton as MuiIconButton, Tooltip as MuiTooltip } from '@mui/material'
import { UserAvatar } from '../common/data-display'

const navigation = [
  { label: 'Overview', short: 'OV', href: '#overview' },
  { label: 'Parcels', short: 'PA', href: '#parcels' },
  { label: 'Riders', short: 'RI', href: '#riders' },
  { label: 'Live Tracking', short: 'LT', href: '#live-tracking' },
  { label: 'Delivery History', short: 'DH', href: '#delivery-history' },
  { label: 'Settings', short: 'SE', href: '#settings' },
]

export function PageContainer({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  return <div className={`mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 ${className}`}>{children}</div>
}

export function PageHeader({ title, description, breadcrumbs, actions }: { title: string; description?: string; breadcrumbs?: string[]; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {breadcrumbs && <p className="mb-2 text-xs text-secondary">{breadcrumbs.join(' / ')}</p>}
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

export function AppSidebar({ mobileOpen, onNavigate }: { mobileOpen?: boolean; onNavigate?: () => void }) {
  return (
    <aside className={`${mobileOpen ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-30 w-64 border-r border-default bg-surface lg:block`}>
      <a href="#overview" className="flex h-[68px] items-center gap-3 border-b border-default px-5 no-underline">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white">CT</span>
        <span><span className="block text-sm font-bold text-primary">CourierTrack</span><span className="block text-xs text-secondary">Operations</span></span>
      </a>
      <nav aria-label="Main navigation" className="space-y-1 px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Workspace</p>
        {navigation.map((item, index) => (
          <a
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            aria-current={index === 0 ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium no-underline transition-colors ${index === 0 ? 'bg-brand-secondary text-brand' : 'text-secondary hover:bg-background hover:text-primary'}`}
          >
            <span className="grid h-7 w-7 place-items-center rounded-md bg-surface text-[10px] font-bold text-current">{item.short}</span>{item.label}
          </a>
        ))}
      </nav>
      <div className="absolute inset-x-3 bottom-4 rounded-xl border border-default bg-background p-3">
        <p className="text-xs font-semibold text-primary">Need help?</p><p className="mt-1 text-xs text-secondary">Visit the operations guide</p>
      </div>
    </aside>
  )
}

export function AppHeader({ onMenuClick, userName = 'Alex Morgan' }: { onMenuClick?: () => void; userName?: string }) {
  return (
    <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-default bg-surface/95 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <MuiIconButton aria-label="Open navigation" onClick={onMenuClick} className="lg:!hidden">☰</MuiIconButton>
        <span className="hidden text-sm text-secondary sm:block">Good morning, <strong className="font-semibold text-primary">{userName}</strong></span>
      </div>
      <div className="flex items-center gap-3">
        <MuiTooltip title="Notifications"><MuiIconButton aria-label="Notifications">♧</MuiIconButton></MuiTooltip>
        <div className="flex items-center gap-2"><UserAvatar name={userName} /><span className="hidden text-sm font-medium sm:block">{userName}</span></div>
      </div>
    </header>
  )
}

export function AdminLayout({ children, title, description, actions }: PropsWithChildren<{ title: string; description?: string; actions?: ReactNode }>) {
  const [mobileOpen, setMobileOpen] = useState(false)
  return (
    <div className="min-h-screen bg-background">
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-20 bg-primary/30 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <AppSidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
      <div className="min-h-screen lg:pl-64"><AppHeader onMenuClick={() => setMobileOpen((open) => !open)} /><PageContainer><PageHeader title={title} description={description} actions={actions} />{children}</PageContainer></div>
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
