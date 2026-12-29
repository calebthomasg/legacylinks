import {createClient} from "@/utils/supabase/client";
import {restore,type Pet} from "./model";

type Result = {status:"saved";pet:Pet} | {status:"empty"|"conflict"|"unlinked"};

export async function syncPet(owner:string,ticket:string,pet:Pet|null):Promise<Result>{
  const {data,error}=await createClient().rpc("dh_simulator_pet_sync",{
    expected_owner:owner,ticket,local_pet:pet
  });
  if(error)throw error;
  if(["unlinked","conflict","empty"].includes(data?.status))return {status:data.status};
  if(data?.status!=="saved")throw Error("Invalid cloud response");
  const restored=restore(JSON.stringify({found:false,pet:data.pet})).pet;
  if(!restored?.id)throw Error("Missing pet ID");
  return {status:"saved",pet:restored};
}

export function samePet(a:Pet|null,b:Pet|null){
  return a?.id===b?.id&&a?.cat===b?.cat&&a?.name===b?.name&&a?.fed===b?.fed;
}
