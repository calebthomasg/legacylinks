export type RecordHistory={complete:boolean;relationships:number;milestones:number;memories:number;documents:number;photos:number;chats:number;memorials:number;aliases:number;hasNotes:boolean;hasBirthday:boolean};
export type ReviewRecord={id:string;created_at:string};
export function historyLabels(h:RecordHistory):string[]{
 const labels:string[]=[];
 for(const [count,singular,plural] of [[h.relationships,"relationship","relationships"],[h.milestones,"milestone","milestones"],[h.memories,"tagged memory","tagged memories"],[h.documents,"document","documents"],[h.photos,"photo","photos"],[h.chats,"chat association","chat associations"],[h.memorials,"memorial","memorials"],[h.aliases,"alternate name","alternate names"]] as const)if(count>0)labels.push(count+" "+(count===1?singular:plural));
 if(h.hasNotes)labels.push("Biographical notes");if(h.hasBirthday)labels.push("Birthday recorded");return labels;
}
// Prefer a record that preserves more existing associations; only break equal histories by age.
export function recommendRecord(records:ReviewRecord[],history:Record<string,RecordHistory>):{id:string;reason:string}|null{
 if(records.length<2||records.some(p=>!history[p.id]?.complete))return null;
 const sum=(h:RecordHistory)=>h.relationships+h.milestones+h.memories+h.documents+h.photos+h.chats+h.memorials+h.aliases+Number(h.hasNotes)+Number(h.hasBirthday);
 const sorted=records.slice().sort((a,b)=>sum(history[b.id])-sum(history[a.id])||a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));
 const best=sorted[0],second=sorted[1],hb=history[best.id],hs=history[second.id];
 if(sum(hb)>sum(hs))return {id:best.id,reason:hb.chats>hs.chats?"Has more existing history, including a chat association.":"Has more existing family history or associations."};
 return {id:best.id,reason:"This is the earlier record with an equal amount of recorded history. Review both before choosing."};
}
