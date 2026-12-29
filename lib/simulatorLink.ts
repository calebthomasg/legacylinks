import { createClient } from "@/utils/supabase/client";

export type LinkState = {
  state:"welcome"|"pair"|"pending"|"active"|"invalid";
  trail?:string; lost?:boolean; legacy?:boolean;
  ticket:string; serial:string; player:string|null; pin:string|null;
  expires:string|null; match:string|null;
};
export async function pairing(op:string,ticket?:string,code?:string,nickname?:string):Promise<LinkState>{
  const {data,error}=await createClient().rpc("sim_pair_v2",{
    op,ticket:ticket??null,code:code??null,nickname:nickname??null
  });
  if(error || !data?.state) throw Error("Pairing unavailable");
  return data;
}
