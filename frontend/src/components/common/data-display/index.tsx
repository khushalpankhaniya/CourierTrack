import { Avatar, Card, CardContent, Pagination as MuiPagination, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material'
import { EmptyState, PageLoader, StatusBadge } from '../feedback'
import type { ParcelStatus } from '../../../theme'
import { SearchInput, FormSelect, type SelectOption } from '../forms'

export function StatCard({ label, value, note, icon }: { label: string; value: string | number; note?: string; icon?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 !p-5">
        <div>
          <p className="text-sm text-secondary">{label}</p>
          <p className="mt-2 text-metric font-bold text-primary">{value}</p>
          {note && <p className="mt-2 text-xs text-secondary">{note}</p>}
        </div>
        {icon && <div className="rounded-lg bg-brand-secondary p-2 text-brand">{icon}</div>}
      </CardContent>
    </Card>
  )
}

export interface DataColumn<Row> {
  key: string
  header: string
  render: (row: Row) => React.ReactNode
  align?: 'left' | 'center' | 'right'
}

export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription,
}: {
  columns: DataColumn<Row>[]
  rows: Row[]
  getRowKey: (row: Row) => string | number
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
}) {
  if (loading) return <PageLoader label="Loading records" />
  if (!rows.length) return <EmptyState title={emptyTitle} description={emptyDescription} />
  return (
    <div className="overflow-x-auto rounded-xl border border-default bg-surface">
      <Table size="small">
        <TableHead><TableRow>{columns.map((column) => <TableCell key={column.key} align={column.align}>{column.header}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow hover key={getRowKey(row)}>
              {columns.map((column) => <TableCell key={column.key} align={column.align}>{column.render(row)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function Pagination({ count, page, onChange, pageSize = 10 }: { count: number; page: number; onChange: (page: number) => void; pageSize?: number }) {
  return <MuiPagination count={Math.max(1, Math.ceil(count / pageSize))} page={page} onChange={(_, nextPage) => onChange(nextPage)} color="primary" shape="rounded" />
}

export function FilterBar({
  search,
  onSearchChange,
  filters,
  selectedFilter = 'all',
  onFilterChange,
  children,
}: {
  search?: string
  onSearchChange?: (value: string) => void
  filters?: SelectOption[]
  selectedFilter?: string
  onFilterChange?: (value: string) => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {onSearchChange && <SearchInput value={search ?? ''} onChange={(event) => onSearchChange(event.target.value)} className="sm:max-w-xs" />}
      {filters && <FormSelect label="Filter" value={selectedFilter} onChange={(event) => onFilterChange?.(event.target.value)} options={[{ label: 'All statuses', value: 'all' }, ...filters]} className="sm:max-w-52" />}
      {children}
    </div>
  )
}

export function UserAvatar({ name, src, size = 36 }: { name: string; src?: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
  return <Avatar src={src} alt={name} sx={{ width: size, height: size, bgcolor: 'primary.light', color: 'primary.dark', fontSize: Math.max(12, size / 2.8), fontWeight: 700 }}>{initials}</Avatar>
}

export function InfoCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <Card><CardContent className="!p-5"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2>{action}</div>{children}</CardContent></Card>
}

export function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs font-medium text-secondary">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-primary">{value}</dd></div>
}

export interface TimelineEvent {
  title: string
  description?: string
  timestamp: string
  status?: ParcelStatus
}

export function EventTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return <EmptyState title="No activity yet" />
  return (
    <ol className="space-y-0">
      {events.map((event, index) => (
        <li key={`${event.title}-${event.timestamp}`} className="relative flex gap-3 pb-6 last:pb-0">
          {index < events.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-default" />}
          <span className="relative mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] border-brand bg-surface" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{event.title}</p>{event.status && <StatusBadge status={event.status} />}</div>
            {event.description && <p className="mt-1 text-sm text-secondary">{event.description}</p>}
            <time className="mt-1 block text-xs text-muted">{event.timestamp}</time>
          </div>
        </li>
      ))}
    </ol>
  )
}
