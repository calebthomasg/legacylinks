import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Simulator from "./Simulator";

export default async function SimulatorPage({searchParams}:{searchParams:Promise<{restore?:string}>}) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login?next=/admin/dinglehopper/simulator");
  const { data, error } = await client.rpc("is_legacy_link_admin");
  if (error || data !== true) redirect("/dashboard");
  return <Simulator clean={(await searchParams).restore==="cloud"} storageKey={"dinglehopper-v1:" + user.id} />;
}
