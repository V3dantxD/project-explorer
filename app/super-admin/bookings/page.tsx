import { requireUser } from "@/lib/auth";
import { loadBookingDashboard } from "@/lib/booking-queries";
import BookingManagementClient from "@/components/BookingManagementClient";

export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const admin = await requireUser(true);
  const { eventId } = await searchParams;
  const { events, selectedEvent, data } = await loadBookingDashboard(admin, eventId);

  return (
    <BookingManagementClient
      isSuperAdmin
      backHref="/super-admin"
      basePath="/super-admin/bookings"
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
