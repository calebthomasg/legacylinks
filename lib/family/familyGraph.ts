export type FamilyEdge={id:string;person_id:string;related_person_id:string;relationship_type:string;nickname:string|null};
const groups:Record<string,string>={father:"parent",mother:"parent",parent:"parent",son:"child",daughter:"child",child:"child",brother:"sibling",sister:"sibling",sibling:"sibling",husband:"spouse",wife:"spouse",spouse:"spouse",grandfather:"grandparent",grandmother:"grandparent",grandparent:"grandparent",grandson:"grandchild",granddaughter:"grandchild",grandchild:"grandchild",aunt:"aunt_or_uncle",uncle:"aunt_or_uncle",aunt_or_uncle:"aunt_or_uncle",niece:"niece_or_nephew",nephew:"niece_or_nephew",niece_or_nephew:"niece_or_nephew",cousin:"cousin",other:"other_family",other_family:"other_family"};
const inverse:Record<string,string>={parent:"child",child:"parent",sibling:"sibling",spouse:"spouse",grandparent:"grandchild",grandchild:"grandparent",aunt_or_uncle:"niece_or_nephew",niece_or_nephew:"aunt_or_uncle",cousin:"cousin",other_family:"other_family"};
export const relationshipGroup=(type:string)=>groups[type]??type;
const key=(e:FamilyEdge)=>e.person_id+"|"+e.related_person_id+"|"+relationshipGroup(e.relationship_type);
const specificity=(e:FamilyEdge)=>Number(e.relationship_type!==relationshipGroup(e.relationship_type))*4+Number(!!e.nickname)*2+Number(!e.id.startsWith("confirmed:"));
/** A display-only reciprocal graph; never invent shared parenthood or collapse people by name. */
export function normalizeFamilyEdges(raw:FamilyEdge[]):FamilyEdge[]{
 const edges=new Map<string,FamilyEdge>();
 for(const e of raw){if(e.person_id===e.related_person_id)continue;const k=key(e),old=edges.get(k);if(!old||specificity(e)>specificity(old))edges.set(k,e);}
 for(const e of [...edges.values()]){
  const group=inverse[relationshipGroup(e.relationship_type)];if(!group)continue;
  const reverse={id:"inverse:"+e.id,person_id:e.related_person_id,related_person_id:e.person_id,relationship_type:group,nickname:null};
  const competing=[...edges.values()].some(x=>x.person_id===reverse.person_id&&x.related_person_id===reverse.related_person_id&&relationshipGroup(x.relationship_type)!==group);
  if(!competing&&!edges.has(key(reverse)))edges.set(key(reverse),reverse);
 }
 return [...edges.values()];
}
export function canAddChild(parentId:string,childId:string,edges:FamilyEdge[]):boolean{
 if(parentId===childId)return false;
 const visited=new Set<string>();const pending=[childId];while(pending.length){const id=pending.pop()!;if(id===parentId)return false;if(visited.has(id))continue;visited.add(id);for(const e of edges)if(e.person_id===id&&relationshipGroup(e.relationship_type)==="child")pending.push(e.related_person_id);}
 return true;
}
export function childCandidates(parentId:string,edges:FamilyEdge[]):string[]{
 const children=new Set(edges.filter(e=>e.person_id===parentId&&relationshipGroup(e.relationship_type)==="child").map(e=>e.related_person_id));
 const proposed=new Set(edges.filter(e=>children.has(e.person_id)&&relationshipGroup(e.relationship_type)==="sibling"&&e.related_person_id!==parentId&&!children.has(e.related_person_id)).map(e=>e.related_person_id));
 // Don't propose a person already related to this parent in another role.
 for(const e of edges)if(e.person_id===parentId&&relationshipGroup(e.relationship_type)!=="child")proposed.delete(e.related_person_id);
 return [...proposed].filter(id=>canAddChild(parentId,id,edges));
}
export function sharedSiblingEdges(personId:string,edges:FamilyEdge[]):FamilyEdge[]{
 const parents=new Set(edges.filter(e=>e.person_id===personId&&relationshipGroup(e.relationship_type)==="parent").map(e=>e.related_person_id));
 const direct=new Set(edges.filter(e=>e.person_id===personId&&relationshipGroup(e.relationship_type)==="sibling").map(e=>e.related_person_id));
 const results:FamilyEdge[]=[];for(const e of edges){if(!parents.has(e.person_id)||relationshipGroup(e.relationship_type)!=="child"||e.related_person_id===personId||direct.has(e.related_person_id))continue;direct.add(e.related_person_id);results.push({id:"shared-parent:"+e.id,person_id:personId,related_person_id:e.related_person_id,relationship_type:"sibling",nickname:null});}return results;
}
