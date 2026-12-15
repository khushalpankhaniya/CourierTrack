import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card, CardContent } from "@mui/material";
import { getParcel, getParcelErrorMessage, formatRupees } from "../../api/parcels";
import { DetailItem, EventTimeline } from "../../components/common/data-display";
import { ErrorState, StatusBadge } from "../../components/common/feedback";
import { OutlinedButton, PrimaryButton } from "../../components/common/buttons";
import { AppIcon } from "../../components/common/icons";
import { AdminShell } from "./AdminShell";

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString();
}

export function ParcelDetailPage() {
  const { parcelId } = useParams();
  const id = Number(parcelId);
  const [copyMessage, setCopyMessage] = useState("");
  const parcelQuery = useQuery({
    queryKey: ["parcel", id],
    queryFn: () => getParcel(id),
    enabled: Number.isInteger(id) && id > 0,
  });

  async function copyTrackingLink() {
    const trackingLink = parcelQuery.data?.tracking_url;
    if (!trackingLink) return;
    try {
      await navigator.clipboard.writeText(trackingLink);
      setCopyMessage("Private tracking link copied.");
    } catch {
      setCopyMessage("Could not copy the link. Check browser clipboard permissions.");
    }
  }

  if (!Number.isInteger(id) || id < 1) {
    return (
      <AdminShell
        title="Parcel not found"
        breadcrumbs={[
          { label: "Operations", to: "/admin" },
          { label: "Parcels", to: "/admin/parcels" },
          { label: "Parcel not found" },
        ]}
        actions={<OutlinedButton component={Link} to="/admin/parcels">Back to parcels</OutlinedButton>}
      >
        <ErrorState title="Invalid parcel ID" description="Choose a parcel from the management list." />
      </AdminShell>
    );
  }

  if (parcelQuery.isError) {
    return (
      <AdminShell
        title="Parcel details"
        breadcrumbs={[
          { label: "Operations", to: "/admin" },
          { label: "Parcels", to: "/admin/parcels" },
          { label: "Parcel details" },
        ]}
      >
        <ErrorState
          title="Could not load this parcel"
          description={getParcelErrorMessage(parcelQuery.error, "Please try again.")}
          onRetry={() => void parcelQuery.refetch()}
        />
      </AdminShell>
    );
  }

  if (parcelQuery.isPending || !parcelQuery.data) {
    return (
      <AdminShell
        title="Parcel details"
        breadcrumbs={[
          { label: "Operations", to: "/admin" },
          { label: "Parcels", to: "/admin/parcels" },
          { label: "Parcel details" },
        ]}
      >
        <div className="min-h-64 animate-pulse rounded-xl bg-surface" />
      </AdminShell>
    );
  }

  const parcel = parcelQuery.data;
  return (
    <AdminShell
      title={parcel.tracking_id}
      description="Parcel details and status history."
      breadcrumbs={[
        { label: "Operations", to: "/admin" },
        { label: "Parcels", to: "/admin/parcels" },
        { label: parcel.tracking_id },
      ]}
      actions={<OutlinedButton component={Link} to="/admin/parcels">All parcels</OutlinedButton>}
    >
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardContent className="!p-4 sm:!p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-default pb-4">
                <div>
                  <p className="text-sm text-secondary">Current status</p>
                  <div className="mt-2"><StatusBadge status={parcel.status} /></div>
                </div>
                <p className="text-xl font-bold text-primary">{formatRupees(parcel.price_paise)}</p>
              </div>
              <dl className="grid gap-5 sm:grid-cols-2">
                <DetailItem label="Weight" value={`${parcel.weight_kg} kg`} />
                <DetailItem label="Created" value={formatDateTime(parcel.created_at)} />
                <DetailItem label="Sender" value={`${parcel.sender_name} · ${parcel.sender_phone}`} />
                <DetailItem label="Receiver" value={`${parcel.receiver_name} · ${parcel.receiver_phone}`} />
                <DetailItem label="Delivery address" value={parcel.address} />
                <DetailItem
                  label="Destination coordinates"
                  value={parcel.dest_lat !== null && parcel.dest_lng !== null
                    ? `${parcel.dest_lat.toFixed(6)}, ${parcel.dest_lng.toFixed(6)}`
                    : "Not provided"}
                />
                <DetailItem label="Assigned rider" value={parcel.rider_id === null ? "Unassigned" : `Rider #${parcel.rider_id}`} />
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="!p-4 sm:!p-5">
              <div className="mb-5 flex items-center gap-2">
                <AppIcon name="route" className="text-brand" />
                <h2 className="text-lg font-semibold text-primary">Parcel history</h2>
              </div>
              <EventTimeline
                events={parcel.events.map((event) => ({
                  title: event.from_status ? `Status changed to ${event.to_status.replaceAll("_", " ")}` : "Parcel created",
                  description: [event.actor_name ? `By ${event.actor_name}` : "", event.note ?? ""].filter(Boolean).join(" · ") || undefined,
                  timestamp: formatDateTime(event.created_at),
                  status: event.to_status,
                }))}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <Card>
            <div className="flex items-center gap-2 border-b border-default px-4 py-4">
              <AppIcon name="link" className="text-brand" />
              <h2 className="text-base font-semibold text-primary">Private tracking link</h2>
            </div>
            <CardContent className="!p-4">
              <p className="mt-2 break-all text-sm text-secondary">
                {parcel.tracking_url}
              </p>
              <PrimaryButton onClick={() => void copyTrackingLink()} fullWidth className="mt-4">
                Copy tracking link
              </PrimaryButton>
              {copyMessage && <Alert severity={copyMessage.startsWith("Private") ? "success" : "warning"} className="mt-3">{copyMessage}</Alert>}
              <p className="mt-3 text-xs text-secondary">This link contains a secret token. Share it only with the intended receiver.</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </AdminShell>
  );
}
