import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getParcelSummary, getParcels, formatRupees, getParcelErrorMessage } from "../../api/parcels";
import type { ParcelListItem } from "../../api/parcels";
import { DataTable, StatCard, type DataColumn } from "../../components/common/data-display";
import { ErrorState, StatusBadge } from "../../components/common/feedback";
import { PrimaryButton } from "../../components/common/buttons";
import { AppIcon } from "../../components/common/icons";
import { AdminShell } from "./AdminShell";

const recentParcelColumns: DataColumn<ParcelListItem>[] = [
  {
    key: "tracking",
    header: "Tracking ID",
    render: (parcel) => (
      <Link className="font-semibold text-brand no-underline hover:underline" to={`/admin/parcels/${parcel.id}`}>
        {parcel.tracking_id}
      </Link>
    ),
  },
  { key: "receiver", header: "Receiver", render: (parcel) => parcel.receiver_name },
  { key: "status", header: "Status", render: (parcel) => <StatusBadge status={parcel.status} /> },
  { key: "price", header: "Price", align: "right", render: (parcel) => formatRupees(parcel.price_paise) },
];

export function AdminDashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ["parcel-summary"],
    queryFn: getParcelSummary,
  });
  const recentQuery = useQuery({
    queryKey: ["parcels", "recent"],
    queryFn: () => getParcels({ limit: 5, offset: 0 }),
  });

  return (
    <AdminShell
      title="Operations overview"
      description="A quick view of your parcel activity."
      breadcrumbs={[{ label: "Operations", to: "/admin" }, { label: "Dashboard" }]}
      actions={
        <PrimaryButton component={Link} to="/admin/parcels/new" startIcon={<AppIcon name="plus" size={16} />}>
          Create parcel
        </PrimaryButton>
      }
    >
      {summaryQuery.isError ? (
        <ErrorState
          title="Could not load parcel summary"
          description={getParcelErrorMessage(summaryQuery.error, "Please try again.")}
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="All parcels" value={summaryQuery.data?.total ?? "—"} note="Total recorded" icon={<AppIcon name="package" />} />
          <StatCard label="In progress" value={summaryQuery.data?.in_progress ?? "—"} note="Created, assigned or out for delivery" icon={<AppIcon name="route" />} />
          <StatCard label="Delivered" value={summaryQuery.data?.delivered ?? "—"} note="Successfully delivered" icon={<AppIcon name="assignments" />} />
          <StatCard label="Needs attention" value={summaryQuery.data?.needs_attention ?? "—"} note="Failed delivery attempts" icon={<AppIcon name="pin" />} />
        </div>
      )}

      <section className="rounded-xl border border-default bg-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-primary">Recent parcels</h2>
            <p className="mt-1 text-sm text-secondary">The latest parcels added to your workspace.</p>
          </div>
          <Link className="text-sm font-semibold text-brand no-underline hover:underline" to="/admin/parcels">
            View all parcels
          </Link>
        </div>
        {recentQuery.isError ? (
          <ErrorState
            title="Could not load recent parcels"
            description={getParcelErrorMessage(recentQuery.error, "Please try again.")}
            onRetry={() => void recentQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={recentParcelColumns}
            rows={recentQuery.data?.items ?? []}
            getRowKey={(parcel) => parcel.id}
            loading={recentQuery.isPending}
            emptyTitle="No parcels yet"
            emptyDescription="Create your first parcel to start tracking deliveries."
          />
        )}
      </section>
    </AdminShell>
  );
}
