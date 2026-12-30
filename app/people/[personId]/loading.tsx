export default function LoadingProfile(){
 return <main className="min-h-screen bg-sand px-6 py-10" aria-busy="true" aria-label="Loading profile"><div className="mx-auto max-w-7xl"><div className="rounded-2xl bg-white overflow-hidden"><div className="h-44 bg-sky/15"/><div className="p-6"><div className="h-8 w-48 rounded bg-night-sky/10"/><p className="mt-4 text-sm">Loading profile…</p></div></div><div className="mt-6 grid gap-6 md:grid-cols-2">{[1,2,3,4].map(x=><div key={x} className="h-40 rounded-2xl bg-white"/>)}</div></div></main>;
}
