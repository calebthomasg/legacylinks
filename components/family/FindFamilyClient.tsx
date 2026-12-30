"use client";

import { useMemo, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {reciprocalOptions,reciprocalDefault} from "@/lib/family/reciprocal";
import {RELATIONSHIP_TYPES,getRelationshipLabel} from "@/utils/relationshipTypes";
import {rankMatches,findDuplicates,eligible,type MatchPerson,type AlternateName,type TreeRelation,type MatchTarget} from "@/lib/family/matching";
import { createClient } from "@/utils/supabase/client";

type ExistingPerson = MatchPerson;

type ProfileSearchResult = {
  id: string;
  first_name: string | null;
  last_name: string | null;
};

type IncomingRequest = {
  id: string;
  requester_user_id: string;
  requester_first_name: string | null;
  requester_last_name: string | null;
  relationship_type: string;
  nickname: string | null;
  message: string | null;
  created_at: string;
};

type Props = {
  currentUserId: string;
  currentUserPersonId: string | null;
  existingPeople: ExistingPerson[];
  incomingRequests: IncomingRequest[];
  alternateNames: AlternateName[];
  relationships: TreeRelation[];
  connectionRequests: {requester_user_id:string;recipient_user_id:string;status:string}[];
  connectedBirthdays: {account_id:string;display_name:string;birth_month:number;birth_day:number}[];
};

const relationshipOptions=RELATIONSHIP_TYPES.filter(option=>option.value);

function getDisplayName(profile: ProfileSearchResult) {
  return (
    `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() ||
    "Unnamed user"
  );
}

function getPersonDisplayName(person: ExistingPerson) {
  return (
    person.display_name ||
    `${person.first_name ?? ""} ${person.last_name ?? ""}`.trim() ||
    "Unnamed person"
  );
}

function getRequesterName(request: IncomingRequest) {
  return (
    `${request.requester_first_name ?? ""} ${
      request.requester_last_name ?? ""
    }`.trim() || "Someone"
  );
}

function formatRelationship(value: string) {
  const match = relationshipOptions.find((option) => option.value === value);
  return match?.label ?? getRelationshipLabel(value);
}

export default function FindFamilyClient({
  currentUserId,
  currentUserPersonId,
  existingPeople,
  incomingRequests, alternateNames, relationships, connectionRequests, connectedBirthdays,
}: Props) {
  const supabase = createClient();
  const router=useRouter();
  const searchVersion=useRef(0);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProfileSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [selectedProfile, setSelectedProfile] =
    useState<ProfileSearchResult | null>(null);

  const [relationshipType, setRelationshipType] = useState("");
  const [nickname, setNickname] = useState("");
  const [existingRelatedPersonId, setExistingRelatedPersonId] = useState("");
  const [message, setMessage] = useState("");

  const [requests, setRequests] = useState<IncomingRequest[]>(incomingRequests);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);

  const [incomingChoices,setIncomingChoices]=useState<Record<string,string>>({});
  const [incomingRelationships,setIncomingRelationships]=useState<Record<string,string>>({});
  const [linkedUpdates,setLinkedUpdates]=useState<Record<string,string>>({});
  const [sentIds,setSentIds]=useState<string[]>([]);
  const effectivePeople=useMemo(()=>existingPeople.map(p=>linkedUpdates[p.id]?{...p,linked_user_id:linkedUpdates[p.id]}:p),[existingPeople,linkedUpdates]);
  const duplicates=useMemo(()=>findDuplicates(effectivePeople,alternateNames),[effectivePeople,alternateNames]);
  const connectedSuggestions=useMemo(()=>connectedBirthdays.flatMap(member=>{
    const name=member.display_name.trim().split(/\s+/);
    const linked=effectivePeople.find(person=>person.linked_user_id===member.account_id);
    const target={id:member.account_id,first_name:linked?.first_name||name[0]||null,last_name:linked?.last_name||name.slice(1).join(" ")||null,birth_month:member.birth_month,birth_day:member.birth_day};
    const matches=rankMatches(target,effectivePeople,alternateNames,relationships,currentUserPersonId,[]).filter(m=>!m.linked);
    return matches.length?[{member,matches:matches.slice(0,3)}]:[];
  }),[connectedBirthdays,effectivePeople,alternateNames,relationships,currentUserPersonId]);
  const connectedStatus=selectedProfile?connectionRequests.find(r=>r.requester_user_id===selectedProfile.id||r.recipient_user_id===selectedProfile.id)?.status:null;
  const outgoingCandidates=useMemo(()=>selectedProfile?rankMatches(selectedProfile,effectivePeople,alternateNames,relationships,currentUserPersonId,relationshipType?[relationshipType]:[]):[],[selectedProfile,effectivePeople,alternateNames,relationships,currentUserPersonId,relationshipType]);
  const availableExistingPeople=selectedProfile?effectivePeople.filter(p=>p.id!==currentUserPersonId&&eligible(p,selectedProfile.id)):[];
  const alreadyLinked=outgoingCandidates.filter(p=>p.linked);
  const blocked=!!connectedStatus||!!selectedProfile&&sentIds.includes(selectedProfile.id);

  function matchingPicker(target:MatchTarget, expected:string[], value:string, onChange:(value:string)=>void, incoming=false){
    const matches=rankMatches(target,effectivePeople,alternateNames,relationships,currentUserPersonId,expected);
    const options=effectivePeople.filter(p=>p.id!==currentUserPersonId&&eligible(p,target.id));
    const linked=matches.filter(m=>m.linked);
    const candidates=linked.length?linked:matches;
    const ids=new Set(candidates.map(m=>m.person.id));
    return <div className="space-y-2">
      {candidates.length>0&&<div className="rounded-xl border border-night-sky/15 bg-white p-3">
        <p className="font-semibold text-sm text-night-sky">{linked.length?"Already linked in your tree":"Possible matches in your tree"}</p>
        <p className="mt-1 text-xs text-night-sky/70">Review the evidence and choose the correct person. No records will be combined automatically.</p>
        <div className="mt-3 space-y-2">{candidates.slice(0,5).map(m=><label key={m.person.id} className="flex cursor-pointer gap-2 rounded-lg border border-night-sky/15 p-2.5 text-sm">
          <input className="mt-1 accent-night-sky" type="radio" name={incoming?"incoming-"+target.id:"outgoing-match"} checked={value===m.person.id} onChange={()=>onChange(m.person.id)}/>
          <span><span className="block font-semibold">{getPersonDisplayName(m.person)}</span><span className="block text-xs text-night-sky/70">{m.reasons.join(" · ")}</span>{m.person.birth_date&&<span className="block text-xs text-night-sky/65">Your tree: born {m.person.birth_date}</span>}</span>
        </label>)}</div>
      </div>}
      <label className="block text-sm font-medium text-night-sky">Choose a tree record
        <select value={value} onChange={e=>onChange(e.target.value)} className="mt-2 w-full rounded-xl border border-night-sky/20 bg-white px-3 py-3 text-sm text-night-sky">
          <option value="">Select an option</option>
          {!linked.length&&<option value="new">{incoming?"Create a new linked family member":"Create a new person when accepted"}</option>}
          {incoming&&<option value="later">Connect now, review my tree later</option>}
          {candidates.map(m=><option key={m.person.id} value={m.person.id}>{getPersonDisplayName(m.person)} — {m.linked?"already linked":"possible match"}</option>)}
          {!linked.length&&options.filter(p=>!ids.has(p.id)).map(p=><option key={p.id} value={p.id}>{getPersonDisplayName(p)}</option>)}
        </select>
      </label>
      <p className="text-xs leading-5 text-night-sky/65">Linking keeps your existing photos, milestones, journal tags and memories attached to the same record.</p>
    </div>;
  }

  async function handleSearch(value: string) {
    const version=++searchVersion.current;
    setQuery(value);
    setSelectedProfile(null);
    setExistingRelatedPersonId("");
    setStatusMessage("");

    const trimmedValue = value.trim();

    if (trimmedValue.length < 2) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    const { data, error } = await supabase.rpc("search_profiles", {
      search_text: trimmedValue,
    });

    if(version!==searchVersion.current)return;
    if (error) {
      console.error(error);
      setStatusMessage("Something went wrong while searching.");
      setResults([]);
      setIsSearching(false);
      return;
    }

    setResults(data ?? []);
    setIsSearching(false);
  }

  async function sendConnectionRequest() {
    if (!selectedProfile) {
      setStatusMessage("Choose a person to connect with first.");
      return;
    }

    if (!currentUserPersonId) {
      setStatusMessage(
        "Your account does not have a person profile yet. Go to your family page and make sure your own profile exists in the tree."
      );
      return;
    }

    if(blocked){setStatusMessage("This account already has a family connection or pending request.");return;}
    if(!relationshipType||!existingRelatedPersonId){setStatusMessage("Choose the relationship and confirm which tree record to use.");return;}
    if(existingRelatedPersonId==="new"&&alreadyLinked.length){setStatusMessage("This account is already linked to an existing person.");return;}
    if(existingRelatedPersonId!=="new"&&!availableExistingPeople.some(p=>p.id===existingRelatedPersonId)){setStatusMessage("Please select an available living person in your tree.");return;}
    setIsSending(true);
    setStatusMessage("");

    const { error } = await supabase.from("family_connection_requests").insert({
      requester_user_id: currentUserId,
      recipient_user_id: selectedProfile.id,
      requester_person_id: currentUserPersonId,
      existing_related_person_id: existingRelatedPersonId === "new" ? null : existingRelatedPersonId,
      relationship_type: relationshipType,
      nickname: nickname.trim() || null,
      message: message.trim() || null,
      status: "pending",
    });

    if (error) {
      console.error(error);
      setStatusMessage("Something went wrong while sending the request.");
      setIsSending(false);
      return;
    }

    setSentIds(ids=>[...ids,selectedProfile.id]);
    setStatusMessage("Family connection request sent.");
    setSelectedProfile(null);
    setRelationshipType("");
    setNickname("");
    setExistingRelatedPersonId("");
    setMessage("");
    setQuery("");
    setResults([]);
    setIsSending(false);
  }

  async function acceptRequest(requestId: string) {
    const request=requests.find(r=>r.id===requestId);
    const choice=incomingChoices[requestId];
    if(!request||!choice){setStatusMessage("Please choose a tree record or connect without linking first.");return;}
    setActiveRequestId(requestId);
    setStatusMessage("");

    const { error } = await supabase.rpc("accept_family_connection_bidirectional", {
      request_id:requestId,
      recipient_match_id:choice==="new"||choice==="later"?null:choice,
      create_recipient:choice==="new",
      recipient_relationship:choice==="later"?null:(incomingRelationships[requestId]??reciprocalDefault(request.relationship_type))
    });

    if (error) {
      console.error(error);
      setStatusMessage("Unable to accept. The selected record may have changed or this account may already be connected. Refresh and review the match.");
      setActiveRequestId(null);
      return;
    }

    setRequests((currentRequests) =>
      currentRequests.filter((request) => request.id !== requestId)
    );
    if(choice!=="new"&&choice!=="later")setLinkedUpdates(old=>({...old,[choice]:request.requester_user_id}));
    setStatusMessage(choice==="later"?"Family connection accepted. You can link your tree later.":"Family connection accepted. Both trees now have the confirmed relationship.");
    router.refresh();
    setActiveRequestId(null);
  }

  async function declineRequest(requestId: string) {
    setActiveRequestId(requestId);
    setStatusMessage("");

    const { error } = await supabase.rpc("decline_family_connection_request", {
      request_id: requestId,
    });

    if (error) {
      console.error(error);
      setStatusMessage("Something went wrong while declining the request.");
      setActiveRequestId(null);
      return;
    }

    setRequests((currentRequests) =>
      currentRequests.filter((request) => request.id !== requestId)
    );
    setStatusMessage("Family connection request declined.");
    setActiveRequestId(null);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-2xl border border-night-sky/10 bg-white p-5 shadow-sm">
        <label
          htmlFor="family-search"
          className="text-sm font-semibold text-night-sky"
        >
          Search for a LegacyLink user
        </label>

        <div className="relative mt-2">
          <input
            id="family-search"
            value={query}
            onChange={(event) => handleSearch(event.target.value)}
            placeholder="Search by first or last name"
            className="w-full rounded-xl border border-night-sky/20 px-4 py-3 text-sm text-night-sky placeholder:text-night-sky/40 outline-none focus:border-night-sky"
          />

          {(results.length > 0 || isSearching) && (
            <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-night-sky/10 bg-white shadow-lg">
              {isSearching ? (
                <div className="px-4 py-3 text-sm text-night-sky/60">
                  Searching...
                </div>
              ) : (
                results.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => {
                      ++searchVersion.current;
                      setSelectedProfile(profile);
                      setExistingRelatedPersonId("");
                      setRelationshipType("");
                      setResults([]);
                      setQuery(getDisplayName(profile));
                      setStatusMessage("");
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sand"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sand text-sm font-semibold text-night-sky/75">
                      {profile.first_name?.[0]}
                      {profile.last_name?.[0]}
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-night-sky">
                        {getDisplayName(profile)}
                      </p>
                      <p className="text-xs text-night-sky/60">
                        LegacyLink account
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {query.trim().length >= 2 &&
          !isSearching &&
          results.length === 0 &&
          !selectedProfile && (
            <p className="mt-3 text-sm text-night-sky/60">
              No matching profiles found.
            </p>
          )}

        {selectedProfile && (
          <div className="mt-6 rounded-2xl border border-night-sky/10 bg-sand p-4">
            <p className="text-sm font-semibold text-night-sky">
              Add {getDisplayName(selectedProfile)} as family
            </p>

            <div className="mt-4 grid gap-4">
              <div>
                <label className="text-sm font-medium text-night-sky/75">
                  How is this person related to you?
                </label>
                <select
                  value={relationshipType}
                  onChange={(event) => {setRelationshipType(event.target.value);setExistingRelatedPersonId("");}}
                  className="mt-2 w-full rounded-xl border border-night-sky/20 bg-white px-4 py-3 text-sm text-night-sky outline-none focus:border-night-sky"
                >
                  <option value="">Select relationship</option>
                  {relationshipOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-night-sky/75">
                  Personal nickname, optional
                </label>
                <input
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Mom, Dad, Nana, Uncle Mike..."
                  className="mt-2 w-full rounded-xl border border-night-sky/20 px-4 py-3 text-sm text-night-sky placeholder:text-night-sky/40 outline-none focus:border-night-sky"
                />
              </div>

              {blocked?<p className="rounded-lg bg-white p-3 text-sm text-night-sky">{connectedStatus==="accepted"?"You are already connected to this account.":"A connection request is already pending."}</p>:matchingPicker(selectedProfile,relationshipType?[relationshipType]:[],existingRelatedPersonId,setExistingRelatedPersonId)}
              <div>
                <label className="text-sm font-medium text-night-sky/75">
                  Message, optional
                </label>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Hey, I’m trying to connect our family tree on LegacyLink."
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-night-sky/20 px-4 py-3 text-sm leading-6 text-night-sky placeholder:text-night-sky/40 outline-none focus:border-night-sky"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={sendConnectionRequest}
                  disabled={isSending||blocked||!relationshipType||!existingRelatedPersonId}
                  className="button-primary"
                >
                  {isSending ? "Sending..." : "Send family request"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedProfile(null);
                    setRelationshipType("");
                    setNickname("");
                    setExistingRelatedPersonId("");
                    setMessage("");
                    setStatusMessage("");
                    setQuery("");
                    setResults([]);
                  }}
                  className="button-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {statusMessage && (
          <p className="mt-4 rounded-xl bg-sand px-4 py-3 text-sm text-night-sky/75">
            {statusMessage}
          </p>
        )}
      </section>

      <aside className="space-y-5">
        <section className="rounded-2xl border border-night-sky/10 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-night-sky">
            Incoming requests
          </h2>

          {statusMessage&&<p role="status" className="mt-2 text-sm text-night-sky/70">{statusMessage}</p>}
          {requests.length === 0 ? (
            <p className="mt-2 text-sm leading-6 text-night-sky/70">
              You do not have any pending family requests.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {requests.map((request) => (
                <div
                  key={request.id}
                  className="rounded-xl border border-night-sky/10 bg-sand p-4"
                >
                  <p className="text-sm font-semibold text-night-sky">
                    {getRequesterName(request)}
                  </p>

                  <p className="mt-1 text-xs leading-5 text-night-sky/70">
                    Wants to connect with you as their{" "}
                    <span className="font-semibold">
                      {formatRelationship(request.relationship_type)}
                    </span>
                    {request.nickname ? ` (${request.nickname})` : ""}.
                  </p>

                  {request.message && (
                    <p className="mt-3 rounded-lg bg-white p-3 text-xs leading-5 text-night-sky/70">
                      {request.message}
                    </p>
                  )}

                  <div className="mt-4">{matchingPicker({id:request.requester_user_id,first_name:request.requester_first_name,last_name:request.requester_last_name},reciprocalOptions(request.relationship_type),incomingChoices[request.id]??"",value=>setIncomingChoices(old=>({...old,[request.id]:value})),true)}</div>
                  {incomingChoices[request.id]&&incomingChoices[request.id]!=="later"&&<label className="mt-3 block text-sm font-medium text-night-sky">How is {getRequesterName(request)} related to you?
                    <select className="mt-2 w-full rounded-xl border border-night-sky/20 bg-white px-3 py-3 text-sm" value={incomingRelationships[request.id]??reciprocalDefault(request.relationship_type)} onChange={e=>setIncomingRelationships(old=>({...old,[request.id]:e.target.value}))}>{reciprocalOptions(request.relationship_type).map(type=><option key={type} value={type}>{formatRelationship(type)}</option>)}</select>
                    <span className="mt-2 block text-xs text-night-sky/65">This adds the confirmed relationship to both trees without moving or merging existing people.</span>
                  </label>}
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => acceptRequest(request.id)}
                      disabled={activeRequestId !== null||!incomingChoices[request.id]}
                      className="button-primary px-3 py-2 text-xs"
                    >
                      {activeRequestId === request.id ? "Working..." : "Accept"}
                    </button>

                    <button
                      type="button"
                      onClick={() => declineRequest(request.id)}
                      disabled={activeRequestId !== null}
                      className="button-secondary px-3 py-2 text-xs"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {connectedSuggestions.length>0&&<section className="rounded-xl border border-night-sky/10 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-night-sky">Connected family to review</h2>
          <p className="mt-2 text-sm text-night-sky/70">These connected accounts may match existing unlinked people. Review their records; reconciliation will be available in a later update.</p>
          <div className="mt-3 space-y-3">{connectedSuggestions.map(({member,matches})=><div key={member.account_id} className="rounded-lg border border-night-sky/10 p-3 text-sm">
            <p className="font-semibold">{member.display_name}</p>{matches.map(match=><div key={match.person.id} className="mt-2"><Link className="underline" href={"/people/"+match.person.id}>{getPersonDisplayName(match.person)}</Link><p className="text-xs text-night-sky/65">{match.reasons.join(" · ")}</p></div>)}
          </div>)}</div>
        </section>}
        <section className="rounded-xl border border-night-sky/10 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-night-sky">Possible duplicates</h2>
          {duplicates.length===0?<p className="mt-2 text-sm text-night-sky/70">No matching names or account links found in your existing records.</p>:<>
          <p className="mt-2 text-sm text-night-sky/70">Review these records before merging. Nothing has been changed.</p>
          <div className="mt-3 space-y-3">{duplicates.map(({left,right,reason})=><div key={left.id+right.id} className="rounded-lg border border-night-sky/10 p-3 text-sm">
            <p className="font-semibold">{reason}</p><Link className="block underline mt-1" href={"/people/"+left.id}>{getPersonDisplayName(left)}{left.birth_date?" · "+left.birth_date:""}</Link><Link className="block underline mt-1" href={"/people/"+right.id}>{getPersonDisplayName(right)}{right.birth_date?" · "+right.birth_date:""}</Link>
          </div>)}</div>{duplicates.length===50&&<p className="mt-2 text-xs text-night-sky/70">Showing the first 50 possible pairs.</p>}</>}
        </section>
      </aside>
    </div>
  );
}
