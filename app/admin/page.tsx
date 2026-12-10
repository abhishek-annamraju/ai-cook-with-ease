import { redirect } from "next/navigation";

/** /admin → the cost dashboard (the only admin page for now). */
export default function AdminPage() {
  redirect("/admin/costs");
}
