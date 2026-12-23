import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Simulator from "./Simulator";

export default async function SimulatorPage() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login?next=/admin/dinglehopper/simulator");
  const { data, error } = await client.rpc("is_legacy_link_admin");
  if (error || data !== true) redirect("/dashboard");
  return <Simulator storageKey={"dinglehopper-v1:" + user.id} />;
}
