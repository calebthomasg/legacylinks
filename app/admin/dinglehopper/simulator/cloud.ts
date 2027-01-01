import {createClient} from "@/utils/supabase/client";
import {restore,type Pet} from "./model";

type Result = {found:boolean} & ({status:"saved";stale:boolean;pet:Pet} | {status:"restricted"|"empty"|"conflict"|"unlinked"});

export async function syncPet(owner:string,ticket:string,trail:string,discovered:boolean,pet:Pet|null):Promise<Result>{
  const {data,error}=await createClient().rpc("sim_save_v3",{
    expected_owner:owner,ticket,trail,discovered,local_pet:pet
  });
  if(error)throw error;
  if(["restricted","unlinked","conflict","empty"].includes(data?.status))return {status:data.status,found:data.found===true};
  if(data?.status!=="saved")throw Error("Invalid cloud response");
  const restored=restore(JSON.stringify({found:false,pet:data.pet})).pet;
  if(!restored?.id)throw Error("Missing pet ID");
  return {status:"saved",stale:data.stale===true,pet:restored,found:data.found===true};
}

export function samePet(a:Pet|null,b:Pet|null){
  return a?.id===b?.id&&a?.cat===b?.cat&&a?.name===b?.name&&a?.fed===b?.fed&&a?.revision===b?.revision&&a?.look?.join()===b?.look?.join()&&a?.traits?.join()===b?.traits?.join();
}
