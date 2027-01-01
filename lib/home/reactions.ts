export type HomeReaction="like"|"heart";
export function togglePreviewReaction<T extends {reaction:HomeReaction|null;heartCount:number;likeCount:number}>(post:T,kind:HomeReaction):T {
 const next=post.reaction===kind?null:kind;
 return {...post,reaction:next,heartCount:Math.max(0,post.heartCount-Number(post.reaction==="heart")+Number(next==="heart")),likeCount:Math.max(0,post.likeCount-Number(post.reaction==="like")+Number(next==="like"))};
}

/** Keep reaction-count labels within the preallocated count slot. */
export function formatReactionCount(count:number):string {
 if(count<=0)return "";
 return count<1000?String(count):new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:0}).format(count);
}
