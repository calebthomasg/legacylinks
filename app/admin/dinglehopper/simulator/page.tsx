import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Activation from "./Activation";
import Simulator from "./Simulator";

export default async function SimulatorPage({searchParams}:{searchParams:Promise<{registration?:string;app?:string;restore?:string;child?:string}>}) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login?next=/admin/dinglehopper/simulator");
  const { data, error } = await client.rpc("is_legacy_link_admin");
  if (error || data !== true) redirect("/dashboard");
  const {restore,child,app,registration}=await searchParams;
  if(registration&&/^[0-9a-f-]{36}$/.test(registration))return <Activation key={registration} unit={registration}/>;
  return <Simulator petStart={app==="petopia"} child={typeof child==="string"?child:undefined} clean={restore==="cloud"} storageKey={"dinglehopper-v1:" + user.id} />;
}
