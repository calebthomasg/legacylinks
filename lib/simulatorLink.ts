import { createClient } from "@/utils/supabase/client";

export type LinkState = {
  state:"welcome"|"pair"|"pending"|"active"|"invalid";
  ticket:string; serial:string; player:string|null; pin:string|null;
  expires:string|null; match:string|null;
};
export async function pairing(op:string,ticket?:string,code?:string,nickname?:string):Promise<LinkState>{
  const {data,error}=await createClient().rpc("dh_simulator_pair",{
    op,ticket:ticket??null,code:code??null,nickname:nickname??null
  });
  if(error || !data?.state) throw Error("Pairing unavailable");
  return data;
}
