import { requireUser } from "@/lib/auth";
import { loadBookingDashboard } from "@/lib/booking-queries";
import BookingManagementClient from "@/components/BookingManagementClient";

export default async function HostBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const user = await requireUser();
  const { eventId } = await searchParams;
  const { events, selectedEvent, data } = await loadBookingDashboard(user, eventId);

  return (
    <BookingManagementClient
      isSuperAdmin={user.role === "SUPER_ADMIN"}
      backHref="/dashboard"
      basePath="/dashboard/bookings"
      events={events}
      selectedEvent={selectedEvent}
      metrics={data?.metrics ?? null}
      registrations={data?.registrations ?? []}
      batches={data?.batches ?? []}
      submissions={data?.submissions ?? []}
      auditLogs={data?.auditLogs ?? []}
    />
  );
}
