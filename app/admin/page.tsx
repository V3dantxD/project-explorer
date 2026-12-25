import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; error?: string; status?: string }>;
}) {
  await requireUser(true);
  const { edit, error, status } = await searchParams;
  const q = new URLSearchParams();
  if (edit) q.set("edit", edit);
  if (error) q.set("error", error);
  if (status) q.set("status", status);
  redirect(q.size ? `/super-admin?${q}` : "/super-admin");
}
