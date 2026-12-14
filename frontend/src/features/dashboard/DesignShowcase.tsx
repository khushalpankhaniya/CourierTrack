import { lazy, Suspense, useMemo, useState } from 'react'
import { Button, Card, CardContent, Divider } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from '../../api/client'
import {
  DangerButton,
  IconButton,
  LoadingButton,
  OutlinedButton,
  PrimaryButton,
  SecondaryButton,
} from '../../components/common/buttons'
import {
  DataTable,
  DetailItem,
  EventTimeline,
  FilterBar,
  InfoCard,
  Pagination,
  StatCard,
  UserAvatar,
  type DataColumn,
} from '../../components/common/data-display'
import {
  FormDatePicker,
  FormError,
  FormInput,
  FormLabel,
  FormPasswordInput,
  FormSelect,
  FormTextarea,
  SearchInput,
} from '../../components/common/forms'
import {
  AppModal,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  PageLoader,
  StatusBadge,
  SuccessAlert,
  useToast,
} from '../../components/common/feedback'
import { DropdownMenu, Tooltip } from '../../components/common/overlays'
import { AdminLayout, ContentSection, PublicLayout, RiderLayout } from '../../components/layout'
import { colors, type ParcelStatus } from '../../theme'

const MapContainer = lazy(() => import('../../components/map').then((module) => ({ default: module.MapContainer })))

interface ParcelRow {
  id: string
  receiver: string
  destination: string
  rider: string
  status: ParcelStatus
}

const parcels: ParcelRow[] = [
  { id: 'CT-000241', receiver: 'Aarav Sharma', destination: 'Bandra West, Mumbai', rider: 'Imran Khan', status: 'out_for_delivery' },
  { id: 'CT-000240', receiver: 'Maya Patel', destination: 'Andheri East, Mumbai', rider: 'Rohan Das', status: 'assigned' },
  { id: 'CT-000239', receiver: 'Kabir Mehta', destination: 'Powai, Mumbai', rider: 'Imran Khan', status: 'delivered' },
]

const columns: DataColumn<ParcelRow>[] = [
  { key: 'id', header: 'TRACKING ID', render: (row) => <span className="font-semibold text-brand">{row.id}</span> },
  { key: 'receiver', header: 'RECEIVER', render: (row) => <span className="font-medium">{row.receiver}</span> },
  { key: 'destination', header: 'DESTINATION', render: (row) => row.destination },
  { key: 'rider', header: 'RIDER', render: (row) => <span className="inline-flex items-center gap-2"><UserAvatar name={row.rider} size={28} />{row.rider}</span> },
  { key: 'status', header: 'STATUS', render: (row) => <StatusBadge status={row.status} /> },
]

const swatches: Array<{ name: string; token: string }> = [
  { name: 'Primary', token: colors.brand.primary },
  { name: 'Dark navy', token: colors.brand.navy },
  { name: 'Secondary blue', token: colors.brand.secondary },
  { name: 'Accent cyan', token: colors.brand.cyan },
  { name: 'Page background', token: colors.neutral.background },
  { name: 'Card background', token: colors.neutral.surface },
  { name: 'Border', token: colors.neutral.border },
  { name: 'Primary text', token: colors.neutral.text },
  { name: 'Secondary text', token: colors.neutral.secondaryText },
  { name: 'Muted text', token: colors.neutral.muted },
]

const statusNames: Record<ParcelStatus, string> = {
  created: 'Created',
  assigned: 'Assigned',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  failed: 'Failed',
  returned: 'Returned',
  cancelled: 'Cancelled',
}

const statuses = Object.keys(statusNames) as ParcelStatus[]

function ColorSwatch({ name, token }: { name: string; token: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-default bg-surface">
      <div className="h-14 border-b border-default" style={{ backgroundColor: token }} />
      <div className="p-2.5">
        <p className="truncate text-xs font-semibold text-primary">{name}</p>
        <p className="mt-1 truncate font-mono text-[11px] text-secondary">{token}</p>
      </div>
    </div>
  )
}

export default function DesignShowcase() {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const { showToast } = useToast()
  const health = useQuery({ queryKey: ['health'], queryFn: getHealth, retry: 1 })
  const visibleParcels = useMemo(() => parcels.filter((parcel) => {
    const matchesSearch = `${parcel.id} ${parcel.receiver} ${parcel.destination} ${parcel.rider}`.toLowerCase().includes(search.toLowerCase())
    return matchesSearch && (statusFilter === 'all' || parcel.status === statusFilter)
  }), [search, statusFilter])

  return (
    <AdminLayout
      title="UI component showcase"
      description="CourierTrack Lite design system, shared components, and interaction examples."
      actions={
        <>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${health.isSuccess ? 'bg-success/10 text-success' : health.isPending ? 'bg-brand-secondary text-brand' : 'bg-danger/10 text-danger'}`}>
            API {health.isSuccess ? 'connected' : health.isPending ? 'checking' : 'offline'}
          </span>
          <PrimaryButton onClick={() => showToast('Primary action clicked.')}>＋ Create parcel</PrimaryButton>
        </>
      }
    >
      <nav aria-label="Showcase sections" className="mb-6 flex gap-2 overflow-x-auto pb-2">
        {[
          ['palette', 'Colors & type'],
          ['buttons', 'Buttons & forms'],
          ['feedback', 'Feedback'],
          ['data', 'Data display'],
          ['overlays', 'Overlays'],
          ['layouts', 'Layouts & map'],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-default bg-surface px-3 py-1.5 text-xs font-medium text-secondary no-underline hover:border-brand hover:text-brand">
            {label}
          </a>
        ))}
      </nav>

      <section id="palette" className="scroll-mt-24">
        <ContentSection title="Color system" description="Brand and neutral tokens are shared by Tailwind, MUI, badges, and layouts.">
          <Card><CardContent className="space-y-5 !p-5">
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-secondary">Brand & neutral</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {swatches.map((swatch) => <ColorSwatch key={swatch.name} {...swatch} />)}
              </div>
            </div>
            <Divider />
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-secondary">Delivery statuses</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {statuses.map((status) => (
                  <div key={status} className="rounded-lg border border-default bg-surface p-3">
                    <StatusBadge status={status} />
                    <p className="mt-2 font-mono text-[11px] text-secondary">{colors.status[status]}</p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent></Card>
        </ContentSection>

        <ContentSection title="Typography" description="Inter with consistent weights, sizes, and line heights.">
          <Card><CardContent className="grid gap-5 !p-5 sm:grid-cols-2">
            <div><p className="mb-1 text-xs text-muted">Page title · 28 / 600</p><p className="text-2xl font-semibold text-primary">Delivery operations</p></div>
            <div><p className="mb-1 text-xs text-muted">Section heading · 20 / 600</p><p className="text-xl font-semibold text-primary">Recent parcels</p></div>
            <div><p className="mb-1 text-xs text-muted">Subheading · 16 / 600</p><p className="text-base font-semibold text-primary">Rider assignment</p></div>
            <div><p className="mb-1 text-xs text-muted">Body · 14 / 400</p><p className="text-sm text-secondary">Track deliveries and keep dispatch moving.</p></div>
            <div><p className="mb-1 text-xs text-muted">Label · 12 / 500</p><p className="text-xs font-medium text-secondary">DELIVERY STATUS</p></div>
            <div><p className="mb-1 text-xs text-muted">Metric · 30 / 700</p><p className="text-metric font-bold text-primary">1,248</p></div>
          </CardContent></Card>
        </ContentSection>
      </section>

      <section id="buttons" className="scroll-mt-24">
        <ContentSection title="Buttons" description="Variants, loading, disabled, and icon-only actions.">
          <Card><CardContent className="flex flex-wrap items-center gap-3 !p-5">
            <PrimaryButton onClick={() => showToast('Primary button pressed.')}>Primary</PrimaryButton>
            <SecondaryButton onClick={() => showToast('Secondary button pressed.', 'info')}>Secondary</SecondaryButton>
            <OutlinedButton onClick={() => setModalOpen(true)}>Outlined</OutlinedButton>
            <DangerButton onClick={() => setConfirmOpen(true)}>Danger</DangerButton>
            <LoadingButton loading>Saving</LoadingButton>
            <OutlinedButton disabled>Disabled</OutlinedButton>
            <Tooltip title="Icon-only accessible action">
              <IconButton aria-label="More button options" onClick={() => showToast('Icon button pressed.', 'info')}>•••</IconButton>
            </Tooltip>
          </CardContent></Card>
        </ContentSection>

        <ContentSection title="Form controls" description="Reusable inputs with labels, helper text, validation, and responsive sizing.">
          <Card><CardContent className="grid gap-4 !p-5 sm:grid-cols-2">
            <FormInput label="Tracking ID" placeholder="CT-000241" helperText="Enter the parcel tracking ID." />
            <FormPasswordInput label="Password" placeholder="Enter password" />
            <FormSelect label="Delivery status" defaultValue="assigned" options={statuses.map((status) => ({ label: statusNames[status], value: status }))} />
            <FormDatePicker label="Pickup date" />
            <FormTextarea label="Delivery note" placeholder="Add a note for the rider" className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <FormLabel htmlFor="sample-search">Search field label</FormLabel>
              <SearchInput id="sample-search" placeholder="Search parcels or riders" />
              <FormError>Example validation message for an invalid value.</FormError>
            </div>
          </CardContent></Card>
        </ContentSection>
      </section>

      <section id="feedback" className="scroll-mt-24">
        <ContentSection title="Feedback & statuses" description="All parcel states plus loading, empty, error, success, and toast examples.">
          <Card><CardContent className="space-y-5 !p-5">
            <div className="flex flex-wrap gap-2">{statuses.map((status) => <StatusBadge key={status} status={status} />)}</div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-4 rounded-lg border border-default p-4">
                <div className="flex items-center gap-3"><LoadingSpinner label="Loading records" /><span className="text-sm text-secondary">Inline loading spinner</span></div>
                <div className="rounded-lg border border-default"><PageLoader label="Page loading state" /></div>
              </div>
              <div className="space-y-3">
                <SuccessAlert>Parcel details saved successfully.</SuccessAlert>
                <ErrorState title="Could not load parcels" description="Check your connection and try again." onRetry={() => void health.refetch()} />
              </div>
            </div>
            <EmptyState title="No deliveries need attention" description="Failed or delayed parcels will appear here." action={<OutlinedButton onClick={() => showToast('Empty state action selected.', 'info')}>View delivery history</OutlinedButton>} />
            <div className="flex flex-wrap gap-2">
              <PrimaryButton onClick={() => showToast('Success notification example.')}>Show success toast</PrimaryButton>
              <OutlinedButton onClick={() => showToast('Informational notification example.', 'info')}>Show info toast</OutlinedButton>
              <DangerButton onClick={() => showToast('Example error notification.', 'error')}>Show error toast</DangerButton>
            </div>
          </CardContent></Card>
        </ContentSection>
      </section>

      <section id="data" className="scroll-mt-24">
        <ContentSection title="Data display" description="Cards, avatars, details, timeline, table, filters, and pagination.">
          <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total parcels" value="248" note="18 more than yesterday" icon={<span aria-hidden="true">▤</span>} />
            <StatCard label="Out for delivery" value="64" note="Across 12 active runs" icon={<span aria-hidden="true">➤</span>} />
            <StatCard label="Delivered" value="172" note="69% completed today" icon={<span aria-hidden="true">✓</span>} />
            <StatCard label="Need attention" value="12" note="Failed or delayed" icon={<span aria-hidden="true">!</span>} />
          </div>

          <InfoCard title="Parcel details" action={<StatusBadge status="out_for_delivery" />}>
            <dl className="grid gap-4 sm:grid-cols-3">
              <DetailItem label="Tracking ID" value="CT-000241" />
              <DetailItem label="Receiver" value="Aarav Sharma" />
              <DetailItem label="Delivery address" value="Bandra West, Mumbai" />
            </dl>
          </InfoCard>

          <Card className="mt-4"><CardContent className="space-y-4 !p-4 sm:!p-5">
            <FilterBar
              search={search}
              onSearchChange={(value) => { setSearch(value); setPage(1) }}
              selectedFilter={statusFilter}
              onFilterChange={(value) => { setStatusFilter(value); setPage(1) }}
              filters={statuses.map((status) => ({ label: statusNames[status], value: status }))}
            >
              <DropdownMenu
                actions={[
                  { label: 'Export CSV', onClick: () => showToast('Export started.', 'info') },
                  { label: 'Archive selected', onClick: () => showToast('Selected parcels archived.') },
                  { label: 'Delete selected', destructive: true, onClick: () => setConfirmOpen(true) },
                ]}
              />
            </FilterBar>
            <DataTable columns={columns} rows={visibleParcels} getRowKey={(row) => row.id} emptyTitle="No matching parcels" emptyDescription="Try changing the search or status filter." />
            <div className="flex justify-end"><Pagination count={visibleParcels.length} page={page} onChange={setPage} pageSize={5} /></div>
          </CardContent></Card>
        </ContentSection>

        <ContentSection title="Activity timeline" description="Reusable event list with optional parcel status.">
          <InfoCard title="CT-000241 · Parcel activity" action={<UserAvatar name="Imran Khan" />}>
            <EventTimeline events={[
              { title: 'Run started', description: 'Imran Khan started the delivery run.', timestamp: 'Today, 9:42 AM', status: 'out_for_delivery' },
              { title: 'Parcel assigned', description: 'Assigned to Imran Khan.', timestamp: 'Today, 8:16 AM', status: 'assigned' },
              { title: 'Parcel created', description: 'Order received and entered into the system.', timestamp: 'Today, 7:55 AM', status: 'created' },
            ]} />
          </InfoCard>
        </ContentSection>
      </section>

      <section id="overlays" className="scroll-mt-24">
        <ContentSection title="Overlays" description="Accessible menus, tooltips, modal, and a destructive confirmation dialog.">
          <Card><CardContent className="flex flex-wrap items-center gap-3 !p-5">
            <DropdownMenu actions={[
              { label: 'View parcel', onClick: () => showToast('Opening parcel details.', 'info') },
              { label: 'Copy tracking link', onClick: () => showToast('Tracking link copied.') },
              { label: 'Cancel parcel', destructive: true, onClick: () => setConfirmOpen(true) },
            ]} />
            <Tooltip title="Tooltips explain controls without adding visual clutter.">
              <Button variant="outlined">Hover or focus for tooltip</Button>
            </Tooltip>
            <OutlinedButton onClick={() => setModalOpen(true)}>Open modal</OutlinedButton>
            <DangerButton onClick={() => setConfirmOpen(true)}>Open confirm dialog</DangerButton>
          </CardContent></Card>
        </ContentSection>
      </section>

      <section id="layouts" className="scroll-mt-24">
        <ContentSection title="Layouts & map" description="This page demonstrates the admin shell; rider and public layout components are available for their feature routes.">
          <Card className="mb-4"><CardContent className="grid gap-4 !p-5 md:grid-cols-2">
            <div className="rounded-lg border border-default bg-background p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary">RiderLayout preview</p>
              <RiderLayout title="Today’s run" preview>
                <div className="rounded-lg border border-default bg-surface p-4">
                  <p className="font-semibold">3 parcels assigned</p>
                  <p className="mt-1 text-sm text-secondary">Location sharing starts only when a run is active.</p>
                  <PrimaryButton className="mt-3">Start run</PrimaryButton>
                </div>
              </RiderLayout>
            </div>
            <div className="rounded-lg border border-default bg-background p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary">PublicLayout preview</p>
              <PublicLayout preview>
                <div className="rounded-lg border border-default bg-surface p-4">
                  <StatusBadge status="out_for_delivery" />
                  <p className="mt-3 font-semibold">Your parcel is on its way</p>
                  <p className="mt-1 text-sm text-secondary">Estimated arrival: 20–30 minutes</p>
                </div>
              </PublicLayout>
            </div>
          </CardContent></Card>
          <Suspense fallback={<PageLoader label="Loading OpenStreetMap" />}>
            <MapContainer
              center={[19.076, 72.8777]}
              zoom={12}
              riders={[{ position: [19.08, 72.87], label: 'Imran Khan', description: 'Run active · Updated just now' }]}
              destinations={[{ position: [19.065, 72.89], label: 'CT-000241', description: 'Destination · Bandra West' }]}
            />
          </Suspense>
        </ContentSection>
      </section>

      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable modal"
        actions={<><OutlinedButton onClick={() => setModalOpen(false)}>Cancel</OutlinedButton><PrimaryButton onClick={() => { setModalOpen(false); showToast('Modal action confirmed.') }}>Continue</PrimaryButton></>}
      >
        <p className="text-sm text-secondary">Use this dialog for forms, details, and other focused workflows.</p>
      </AppModal>
      <ConfirmDialog
        open={confirmOpen}
        title="Confirm parcel action?"
        message="This action changes the selected parcel. Review the details before confirming."
        confirmLabel="Confirm action"
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => { setConfirmOpen(false); showToast('Parcel action confirmed.') }}
      />
    </AdminLayout>
  )
}
