import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Welcome from "./Welcome";

export default async function SetupSimulatorPage() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login?next=/profile/devices/setup-simulator");
  const { data, error } = await client.rpc("is_legacy_link_admin");
  if (error || data !== true) redirect("/dashboard");
  return <Welcome />;
}
