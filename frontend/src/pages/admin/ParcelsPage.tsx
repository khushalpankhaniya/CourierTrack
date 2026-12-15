import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, CircularProgress, Drawer, IconButton, Tooltip } from "@mui/material";
import {
  formatRupees,
  getParcel,
  getParcelErrorMessage,
  getParcelFilterOptions,
  getParcelSummary,
  getParcels,
} from "../../api/parcels";
import type { ParcelListItem } from "../../api/parcels";
import { DetailItem, EventTimeline, Pagination, DataTable, type DataColumn } from "../../components/common/data-display";
import { OutlinedButton, PrimaryButton } from "../../components/common/buttons";
import { AppIcon } from "../../components/common/icons";
import { ErrorState, StatusBadge, useToast } from "../../components/common/feedback";
import { FormDatePicker, FormSelect, SearchInput } from "../../components/common/forms";
import type { ParcelStatus } from "../../theme";
import { AdminShell } from "./AdminShell";

const pageSize = 6;
const statusOptions: { label: string; value: ParcelStatus }[] = [
  { label: "Created", value: "created" },
  { label: "Assigned", value: "assigned" },
  { label: "Out for Delivery", value: "out_for_delivery" },
  { label: "Delivered", value: "delivered" },
  { label: "Failed", value: "failed" },
  { label: "Returned", value: "returned" },
  { label: "Cancelled", value: "cancelled" },
];

function localDateRange(dateValue: string): { from: string; before: string } {
  const [year, month, day] = dateValue.split("-").map(Number);
  // Build midnight in the browser's timezone, then send explicit offsets to the API.
  const from = new Date(year, month - 1, day);
  const before = new Date(year, month - 1, day + 1);
  return { from: from.toISOString(), before: before.toISOString() };
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatWeight(value: string): string {
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 3 })} kg`;
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+91 ${phone}`;
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString();
}

export function ParcelsPage() {
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<ParcelStatus | "">("");
  const [riderId, setRiderId] = useState("");
  const [createdOn, setCreatedOn] = useState("");
  const [page, setPage] = useState(1);
  const [selectedParcelId, setSelectedParcelId] = useState<number | null>(null);
  const { showToast } = useToast();
  const dateRange = createdOn ? localDateRange(createdOn) : null;

  const summaryQuery = useQuery({
    queryKey: ["parcel-summary"],
    queryFn: getParcelSummary,
  });
  const filterOptionsQuery = useQuery({
    queryKey: ["parcel-filter-options"],
    queryFn: getParcelFilterOptions,
  });
  const parcelsQuery = useQuery({
    queryKey: ["parcels", { search, selectedStatus, riderId, dateRange, page }],
    queryFn: () =>
      getParcels({
        q: search,
        status: selectedStatus,
        rider_id: riderId ? Number(riderId) : undefined,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        created_from: dateRange?.from,
        created_before: dateRange?.before,
      }),
  });
  const parcelDetailQuery = useQuery({
    queryKey: ["parcel", selectedParcelId],
    queryFn: () => {
      if (selectedParcelId === null) throw new Error("No parcel is selected.");
      return getParcel(selectedParcelId);
    },
    enabled: selectedParcelId !== null,
  });

  async function copyTrackingLink() {
    const trackingLink = parcelDetailQuery.data?.tracking_url;
    if (!trackingLink) return;
    try {
      await navigator.clipboard.writeText(trackingLink);
      showToast("Private tracking link copied.");
    } catch {
      showToast("Could not copy the tracking link.", "error");
    }
  }

  async function copyTrackingLinkById(parcelId: number) {
    try {
      const detail = await getParcel(parcelId);
      await navigator.clipboard.writeText(detail.tracking_url);
      showToast("Private tracking link copied.");
    } catch {
      showToast("Could not copy the tracking link.", "error");
    }
  }

  const columns: DataColumn<ParcelListItem>[] = [
    {
      key: "tracking",
      header: "Tracking ID",
      width: 115,
      render: (parcel) => (
        <span className="font-semibold text-brand">
          {parcel.tracking_id}
        </span>
      ),
    },
    {
      key: "receiver",
      header: "Receiver",
      width: 135,
      render: (parcel) => <span className="font-medium text-primary">{parcel.receiver_name}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      width: 150,
      render: (parcel) => <span className="whitespace-nowrap text-secondary">{formatPhone(parcel.receiver_phone)}</span>,
    },
    {
      key: "destination",
      header: "Destination",
      width: 210,
      render: (parcel) => (
        <span className="block max-w-[210px] truncate text-primary" title={parcel.address}>
          {parcel.address}
        </span>
      ),
    },
    { key: "weight", header: "Weight", width: 85, render: (parcel) => <span className="whitespace-nowrap">{formatWeight(parcel.weight_kg)}</span> },
    { key: "price", header: "Price", width: 90, render: (parcel) => <span className="whitespace-nowrap font-medium text-primary">{formatRupees(parcel.price_paise)}</span> },
    {
      key: "rider",
      header: "Assigned rider",
      width: 130,
      render: (parcel) => parcel.rider_name ?? <span className="text-muted">Unassigned</span>,
    },
    { key: "status", header: "Status", width: 150, render: (parcel) => <StatusBadge status={parcel.status} /> },
    { key: "created", header: "Created date", width: 120, render: (parcel) => <span className="whitespace-nowrap text-secondary">{formatDate(parcel.created_at)}</span> },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      width: 120,
      render: (parcel) => {
        const canAssign = parcel.status !== "delivered" && parcel.status !== "returned" && parcel.status !== "cancelled";
        return (
          <div className="flex items-center justify-end gap-0.5" onClick={(event) => event.stopPropagation()}>
            <Tooltip title="View details">
              <IconButton
                size="small"
                aria-label={`View ${parcel.tracking_id}`}
                onClick={() => setSelectedParcelId(parcel.id)}
                sx={{ color: "text.secondary" }}
              >
                <AppIcon name="eye" size={16} />
              </IconButton>
            </Tooltip>
            {canAssign && (
              <Tooltip title="Assign rider">
                <IconButton
                  size="small"
                  aria-label={`Assign rider to ${parcel.tracking_id}`}
                  onClick={() => showToast("Rider assignment will be available in the next phase.", "info")}
                  sx={{ color: "text.secondary" }}
                >
                  <AppIcon name="userPlus" size={16} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Copy tracking link">
              <IconButton
                size="small"
                aria-label={`Copy tracking link for ${parcel.tracking_id}`}
                onClick={() => void copyTrackingLinkById(parcel.id)}
                sx={{ color: "text.secondary" }}
              >
                <AppIcon name="link" size={16} />
              </IconButton>
            </Tooltip>
          </div>
        );
      },
    },
  ];

  return (
    <AdminShell
      title="Parcels"
      description="Manage all shipments"
      breadcrumbs={[{ label: "Operations", to: "/admin" }, { label: "Parcels" }]}
      actions={
        <PrimaryButton component={Link} to="/admin/parcels/new" startIcon={<AppIcon name="plus" size={16} />}>
          Create Parcel
        </PrimaryButton>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          size="small"
          variant={selectedStatus === "" ? "contained" : "outlined"}
          sx={{
            minWidth: 0,
            minHeight: 34,
            px: 1.75,
            borderRadius: 999,
            border: "1px solid",
            borderColor: selectedStatus === "" ? "primary.main" : "divider",
            bgcolor: selectedStatus === "" ? "primary.main" : "background.paper",
            color: selectedStatus === "" ? "common.white" : "text.secondary",
            whiteSpace: "nowrap",
            fontSize: 13,
          }}
          onClick={() => {
            setSelectedStatus("");
            setPage(1);
          }}
        >
          All ({summaryQuery.data?.total ?? "—"})
        </Button>
        {statusOptions.map((option) => (
          <Button
            key={option.value}
            size="small"
            variant={selectedStatus === option.value ? "contained" : "outlined"}
            sx={{
              minWidth: 0,
              minHeight: 34,
              px: 1.75,
              borderRadius: 999,
              border: "1px solid",
              borderColor: selectedStatus === option.value ? "primary.main" : "divider",
              bgcolor: selectedStatus === option.value ? "primary.main" : "background.paper",
              color: selectedStatus === option.value ? "common.white" : "text.secondary",
              whiteSpace: "nowrap",
              fontSize: 13,
            }}
            onClick={() => {
              setSelectedStatus(option.value);
              setPage(1);
            }}
          >
            {option.label} ({summaryQuery.data?.by_status?.[option.value] ?? "—"})
          </Button>
        ))}
      </div>

      <section className="mb-4 rounded-xl border border-default bg-surface p-3 sm:p-4">
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px_220px]">
          <SearchInput
            fullWidth
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search tracking ID or receiver name..."
            aria-label="Search tracking ID or receiver name"
            sx={{ minWidth: 0 }}
          />
          <FormSelect
            fullWidth
            label="All Riders"
            value={riderId}
            onChange={(event) => {
              setRiderId(String(event.target.value));
              setPage(1);
            }}
            options={[
              { label: "All Riders", value: "" },
              ...(filterOptionsQuery.data?.riders.map((rider) => ({
                label: rider.name,
                value: String(rider.id),
              })) ?? []),
            ]}
            sx={{ minWidth: 0 }}
          />
          <div className="flex min-w-0 items-center gap-2">
            <FormDatePicker
              fullWidth
              label="Created date"
              value={createdOn}
              onChange={(event) => {
                setCreatedOn(event.target.value);
                setPage(1);
              }}
              aria-label="Filter parcels by created date"
              sx={{ minWidth: 0 }}
            />
            {createdOn && (
              <Button
                size="small"
                variant="text"
                onClick={() => {
                  setCreatedOn("");
                  setPage(1);
                }}
                sx={{ minWidth: "auto", px: 1, fontSize: 13, whiteSpace: "nowrap" }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-default bg-surface">

        {summaryQuery.isError || filterOptionsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Could not load parcel filters"
              description={getParcelErrorMessage(
                summaryQuery.error ?? filterOptionsQuery.error,
                "Please try again.",
              )}
              onRetry={() => {
                void summaryQuery.refetch();
                void filterOptionsQuery.refetch();
              }}
            />
          </div>
        ) : parcelsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Could not load parcels"
              description={getParcelErrorMessage(parcelsQuery.error, "Please try again.")}
              onRetry={() => void parcelsQuery.refetch()}
            />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={parcelsQuery.data?.items ?? []}
              getRowKey={(parcel) => parcel.id}
              onRowClick={(parcel) => setSelectedParcelId(parcel.id)}
              loading={parcelsQuery.isPending}
              compact
              embedded
              emptyTitle="No parcels match these filters"
              emptyDescription="Try a different search or date, or create a parcel."
            />
            {parcelsQuery.data && parcelsQuery.data.total > 0 && (
              <div className="flex flex-col gap-3 border-t border-default px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <p className="text-sm text-secondary">
                  Showing {parcelsQuery.data.offset + 1}–
                  {Math.min(
                    parcelsQuery.data.offset + parcelsQuery.data.items.length,
                    parcelsQuery.data.total,
                  )}{" "}
                  of {parcelsQuery.data.total} parcels
                </p>
                <Pagination
                  count={parcelsQuery.data.total}
                  page={page}
                  pageSize={pageSize}
                  showNavigationLabels
                  visiblePageCount={3}
                  onChange={setPage}
                />
              </div>
            )}
          </>
        )}
      </section>
      <Drawer
        anchor="right"
        open={selectedParcelId !== null}
        onClose={() => setSelectedParcelId(null)}
        sx={{ "& .MuiDrawer-paper": { width: { xs: "100%", sm: 520 }, maxWidth: "100vw" } }}
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-default px-5 py-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary">Parcel details</p>
              <h2 className="mt-1 truncate text-xl font-bold text-primary">
                {parcelDetailQuery.data?.tracking_id ?? (selectedParcelId ? `Parcel #${selectedParcelId}` : "Parcel")}
              </h2>
            </div>
            <OutlinedButton onClick={() => setSelectedParcelId(null)}>Close</OutlinedButton>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {parcelDetailQuery.isPending ? (
              <div className="grid min-h-48 place-items-center" role="status" aria-label="Loading parcel details">
                <CircularProgress />
              </div>
            ) : parcelDetailQuery.isError ? (
              <ErrorState
                title="Could not load parcel details"
                description={getParcelErrorMessage(parcelDetailQuery.error, "Please try again.")}
                onRetry={() => void parcelDetailQuery.refetch()}
              />
            ) : parcelDetailQuery.data ? (
              <>
                <section className="rounded-xl border border-default bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <StatusBadge status={parcelDetailQuery.data.status} />
                    <p className="text-xl font-bold text-primary">
                      {formatRupees(parcelDetailQuery.data.price_paise)}
                    </p>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-4">
                    <DetailItem label="Weight" value={formatWeight(parcelDetailQuery.data.weight_kg)} />
                    <DetailItem label="Created" value={formatDateTime(parcelDetailQuery.data.created_at)} />
                  </dl>
                </section>

                <section className="rounded-xl border border-default bg-surface p-4">
                  <h3 className="mb-3 text-base font-semibold text-primary">People</h3>
                  <dl className="grid grid-cols-2 gap-4">
                    <DetailItem label="Sender" value={parcelDetailQuery.data.sender_name} />
                    <DetailItem label="Sender phone" value={`+91 ${parcelDetailQuery.data.sender_phone}`} />
                    <DetailItem label="Receiver" value={parcelDetailQuery.data.receiver_name} />
                    <DetailItem label="Receiver phone" value={`+91 ${parcelDetailQuery.data.receiver_phone}`} />
                  </dl>
                </section>

                <section className="rounded-xl border border-default bg-surface p-4">
                  <h3 className="mb-3 text-base font-semibold text-primary">Delivery</h3>
                  <dl className="grid grid-cols-2 gap-4">
                    <DetailItem label="Address" value={parcelDetailQuery.data.address} />
                    <DetailItem
                      label="Coordinates"
                      value={
                        parcelDetailQuery.data.dest_lat !== null && parcelDetailQuery.data.dest_lng !== null
                          ? `${parcelDetailQuery.data.dest_lat.toFixed(6)}, ${parcelDetailQuery.data.dest_lng.toFixed(6)}`
                          : "Not provided"
                      }
                    />
                    <DetailItem label="Assigned rider" value={parcelDetailQuery.data.rider_name ?? "Unassigned"} />
                    <DetailItem label="Run" value={parcelDetailQuery.data.run_id ?? "Not assigned"} />
                    <DetailItem label="Stop order" value={parcelDetailQuery.data.stop_order ?? "Not assigned"} />
                  </dl>
                </section>

                <section className="rounded-xl border border-default bg-surface p-4">
                  <h3 className="mb-3 text-base font-semibold text-primary">Private tracking link</h3>
                  <p className="break-all text-sm text-secondary">{parcelDetailQuery.data.tracking_url}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <OutlinedButton onClick={() => void copyTrackingLink()} startIcon={<AppIcon name="link" size={16} />}>
                      Copy link
                    </OutlinedButton>
                    <PrimaryButton component={Link} to={`/admin/parcels/${parcelDetailQuery.data.id}`}>
                      Full details
                    </PrimaryButton>
                  </div>
                </section>

                <section className="rounded-xl border border-default bg-surface p-4">
                  <h3 className="mb-4 text-base font-semibold text-primary">Parcel history</h3>
                  <EventTimeline
                    events={parcelDetailQuery.data.events.map((event) => ({
                      title: event.from_status
                        ? `Status changed to ${event.to_status.replaceAll("_", " ")}`
                        : "Parcel created",
                      description: [event.actor_name ? `By ${event.actor_name}` : "", event.note ?? ""]
                        .filter(Boolean)
                        .join(" · ") || undefined,
                      timestamp: formatDateTime(event.created_at),
                      status: event.to_status,
                    }))}
                  />
                </section>
              </>
            ) : (
              <Alert severity="info">Select a parcel row to view its details.</Alert>
            )}
          </div>
        </div>
      </Drawer>
    </AdminShell>
  );
}
