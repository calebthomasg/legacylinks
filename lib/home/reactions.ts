export type HomeReaction="like"|"heart";
export function togglePreviewReaction<T extends {reaction:HomeReaction|null;heartCount:number;likeCount:number}>(post:T,kind:HomeReaction):T {
 const next=post.reaction===kind?null:kind;
 return {...post,reaction:next,heartCount:Math.max(0,post.heartCount-Number(post.reaction==="heart")+Number(next==="heart")),likeCount:Math.max(0,post.likeCount-Number(post.reaction==="like")+Number(next==="like"))};
}
