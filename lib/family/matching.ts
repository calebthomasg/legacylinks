export type MatchPerson={id:string;first_name:string|null;last_name:string|null;display_name:string|null;linked_user_id:string|null;birth_date:string|null;death_date:string|null;is_living:boolean|null};
export type MatchTarget={id:string;first_name:string|null;last_name:string|null;birth_month?:number;birth_day?:number};
export type TreeRelation={person_id:string;related_person_id:string;relationship_type:string};
export type AlternateName={person_id:string;name:string};
export type Candidate={person:MatchPerson;score:number;reasons:string[];linked:boolean};
export function normalizeName(name:string|null|undefined){return (name??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/['’]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();}
export function displayName(person:Pick<MatchPerson,"first_name"|"last_name"|"display_name">){return person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Unnamed person";}
const full=(p:{first_name:string|null;last_name:string|null})=>normalizeName([p.first_name,p.last_name].filter(Boolean).join(" "));
const reverse:Record<string,string[]>={mother:["child","son","daughter"],father:["child","son","daughter"],parent:["child","son","daughter"],son:["parent","father","mother"],daughter:["parent","father","mother"],child:["parent","father","mother"],brother:["brother","sister","sibling"],sister:["brother","sister","sibling"],sibling:["brother","sister","sibling"],spouse:["spouse","husband","wife"],husband:["spouse","husband","wife"],wife:["spouse","husband","wife"],grandparent:["grandchild","grandson","granddaughter"],grandfather:["grandchild","grandson","granddaughter"],grandmother:["grandchild","grandson","granddaughter"],grandchild:["grandparent","grandfather","grandmother"],grandson:["grandparent","grandfather","grandmother"],granddaughter:["grandparent","grandfather","grandmother"],uncle:["nephew","niece"],aunt:["nephew","niece"],nephew:["uncle","aunt"],niece:["uncle","aunt"],cousin:["cousin"]};
function compatible(a:string,b:string){if(a===b)return true;return [["mother","father","parent"],["son","daughter","child"],["brother","sister","sibling"],["husband","wife","spouse"],["grandfather","grandmother","grandparent"],["grandson","granddaughter","grandchild"]].some(group=>group.includes(a)&&group.includes(b)&&(a===group[2]||b===group[2]));}
export function relationshipHintsForIncoming(type:string){return reverse[type]??[];}
function distance(a:string,b:string){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next;}return row[b.length];}
export function eligible(person:MatchPerson,targetId:string){return person.is_living!==false&&!person.death_date&&(!person.linked_user_id||person.linked_user_id===targetId);}
export function rankMatches(target:MatchTarget,people:MatchPerson[],aliases:AlternateName[],relations:TreeRelation[],selfId:string|null,expected:string[]):Candidate[]{
 const first=normalizeName(target.first_name),last=normalizeName(target.last_name),name=full(target);
 const alt=new Map<string,string[]>();for(const a of aliases)alt.set(a.person_id,[...(alt.get(a.person_id)??[]),normalizeName(a.name)]);
 const related=new Map<string,string[]>();for(const r of relations){if(r.person_id===selfId)related.set(r.related_person_id,[...(related.get(r.related_person_id)??[]),r.relationship_type]);if(r.related_person_id===selfId)related.set(r.person_id,[...(related.get(r.person_id)??[]),...(reverse[r.relationship_type]??[])]);}
 const results:Candidate[]=[];
 for(const person of people){
  if(person.id===selfId||!eligible(person,target.id))continue;
  if(person.linked_user_id===target.id){results.push({person,score:1000,reasons:["Already linked to this account"],linked:true});continue;}
  const pf=normalizeName(person.first_name),pl=normalizeName(person.last_name),names=[full(person),normalizeName(person.display_name),...(alt.get(person.id)??[])];
  const relationMatch=expected.some(e=>(related.get(person.id)??[]).some(r=>compatible(e,r)));
  let score=0;const reasons:string[]=[];
  if(first&&last&&name&&names.includes(name)){score+=80;reasons.push((full(person)===name||normalizeName(person.display_name)===name)?"Matching full name":"Matching alternate or maiden name");}
  else if(first&&last&&pl===last&&pf&&Math.min(first.length,pf.length)>=4&&distance(first,pf)<=1){score+=55;reasons.push("Similar first name and matching surname");}
  else if(first&&pf===first&&relationMatch){score+=35;reasons.push("Matching first name");}
  else if(first&&last&&pf===first&&pl&&Math.min(last.length,pl.length)>=4&&distance(last,pl)<=1){score+=50;reasons.push("Similar surname and matching first name");}
  if(!score)continue;
  if(relationMatch){score+=20;reasons.push("Relationship matches your tree");}
  if(target.birth_month&&target.birth_day&&person.birth_date){const match=Number(person.birth_date.slice(5,7))===target.birth_month&&Number(person.birth_date.slice(8,10))===target.birth_day;score+=match?25:-15;reasons.push(match?"Birthday matches":"Birthday differs — verify");}
  results.push({person,score,reasons,linked:false});
 }
 return results.sort((a,b)=>b.score-a.score||displayName(a.person).localeCompare(displayName(b.person))||a.person.id.localeCompare(b.person.id));
}
export function findDuplicates(people:MatchPerson[],aliases:AlternateName[]):{left:MatchPerson;right:MatchPerson;reason:string}[]{
 const groups=new Map<string,MatchPerson[]>(), seen=new Set<string>(), results:{left:MatchPerson;right:MatchPerson;reason:string}[]=[];
 const alt=new Map<string,string[]>();for(const a of aliases)alt.set(a.person_id,[...(alt.get(a.person_id)??[]),normalizeName(a.name)]);
 for(const p of people){const names=[full(p),normalizeName(p.display_name),...(alt.get(p.id)??[])].filter(n=>n.includes(" "));const keys=[...new Set(names.map(n=>"name:"+n))];if(p.linked_user_id)keys.unshift("account:"+p.linked_user_id);for(const k of keys){let group=groups.get(k);if(!group)groups.set(k,group=[]);for(const previous of group){
  if(previous.id===p.id||previous.linked_user_id&&p.linked_user_id&&previous.linked_user_id!==p.linked_user_id)continue;
  const pair=[p.id,previous.id].sort().join(":");if(seen.has(pair))continue;seen.add(pair);
  const sameAccount=!!p.linked_user_id&&p.linked_user_id===previous.linked_user_id;
  const sameDate=!!p.birth_date&&p.birth_date===previous.birth_date;
  results.push({left:previous,right:p,reason:sameAccount?"Same linked account":sameDate?"Same name and birth date":p.birth_date&&previous.birth_date?"Same name, different birth dates":"Same or alternate name"});
  if(results.length>=50)return results;
 }group.push(p);}}
 return results;
}
