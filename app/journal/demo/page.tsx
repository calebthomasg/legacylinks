import {notFound} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Journal from "../Journal";

export default function JournalDemo(){
 if(process.env.VERCEL_ENV!=="preview")notFound();
 const people=["Mom","Miles","Alex"].map(first_name=>({
  id:first_name.toLowerCase(),first_name,last_name:null,display_name:null,aliases:[],profilePhotoUrl:null
 }));
 return <AppShell active="journal"><Journal userId="demo" entries={[]} people={people}/></AppShell>;
}
