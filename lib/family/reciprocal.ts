export const reciprocalTypes:Record<string,string[]> = {
 father:["child","son","daughter"],mother:["child","son","daughter"],parent:["child","son","daughter"],
 son:["parent","father","mother"],daughter:["parent","father","mother"],child:["parent","father","mother"],
 brother:["sibling","brother","sister"],sister:["sibling","brother","sister"],sibling:["sibling","brother","sister"],
 husband:["spouse","husband","wife"],wife:["spouse","husband","wife"],spouse:["spouse","husband","wife"],
 grandfather:["grandchild","grandson","granddaughter"],grandmother:["grandchild","grandson","granddaughter"],grandparent:["grandchild","grandson","granddaughter"],
 grandson:["grandparent","grandfather","grandmother"],granddaughter:["grandparent","grandfather","grandmother"],grandchild:["grandparent","grandfather","grandmother"],
 uncle:["niece_or_nephew","niece","nephew"],aunt:["niece_or_nephew","niece","nephew"],aunt_or_uncle:["niece_or_nephew","niece","nephew"],
 nephew:["aunt_or_uncle","aunt","uncle"],niece:["aunt_or_uncle","aunt","uncle"],niece_or_nephew:["aunt_or_uncle","aunt","uncle"],
 cousin:["cousin"],other:["other_family"],other_family:["other_family"]
};
export function reciprocalOptions(type:string){return reciprocalTypes[type]??["other_family"];}
export function reciprocalDefault(type:string){return reciprocalOptions(type)[0];}
