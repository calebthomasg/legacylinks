import FamilyProfileSharing from "@/components/profile/FamilyProfileSharing";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import TrailheadMeasurementSettings from "@/components/trailhead/TrailheadMeasurementSettings";
import ProfileForm from "@/components/profile/ProfileForm";
import LogoutButton from "@/components/auth/LogoutButton";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

export default async function ProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/profile");
  }

  const [profileHref, {data:isAdmin}] = await Promise.all([getProfileNavHref(user.id),supabase.rpc("is_legacy_link_admin")]);

  const [{data:profile},{data:sharing,error:sharingError}]=await Promise.all([supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single(),supabase.from("family_profile_sharing").select("share_birth_year,share_birthplace,share_hometown").eq("user_id",user.id).maybeSingle()]);

  return (
    <AppShell
      active={null}
      userName={profile?.first_name ?? "LegacyLink"}
      userEmail={user.email}
      profileHref={profileHref}
      isAdmin={Boolean(isAdmin)}
    >
      <section className="mx-auto max-w-3xl px-6 py-10">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-night-sky/60">
            Settings
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-night-sky">
            Account settings
          </h1>
          <nav aria-label="Account sections" className="mt-5 flex gap-6 border-b border-night-sky/10 text-sm font-bold"><Link className="pb-3" href={profileHref}>Profile</Link><span className="border-b-2 border-forest pb-3 text-forest" aria-current="page">Account</span><Link className="pb-3" href="/profile/devices">Devices</Link></nav>
        </div>

        <div className="mt-10 rounded-2xl border border-night-sky/10 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-night-sky">
            Account details
          </h2>

          <dl className="mt-6 space-y-4 text-sm">
            <div>
              <dt className="font-medium text-night-sky/60">Email</dt>
              <dd className="mt-1 text-night-sky">{user.email}</dd>
            </div>

            <div>
              <dt className="font-medium text-night-sky/60">User ID</dt>
              <dd className="mt-1 break-all text-night-sky">{user.id}</dd>
            </div>
          </dl>

          <div className="mt-8" id="measurement-units">
            <TrailheadMeasurementSettings />
          </div>

          <div className="mt-8 border-t border-night-sky/10 pt-6">
            <h3 className="text-lg font-semibold text-night-sky">
              Edit your name
            </h3>

            <ProfileForm
              userId={user.id}
              initialFirstName={profile?.first_name ?? ""}
              initialLastName={profile?.last_name ?? ""}
            />
          </div>
        </div>
        <FamilyProfileSharing userId={user.id} initial={sharing??{share_birth_year:false,share_birthplace:false,share_hometown:false}} available={!sharingError}/>
        <div className="mt-6 rounded-xl bg-white p-6">
          <h2 className="text-xl font-semibold">Account and family</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/family" className="home-link">Manage family →</Link>
            <Link href="/family/connect" className="home-link">Find family →</Link>
            {isAdmin&&<Link href="/admin" className="home-link">Admin →</Link>}
          </div>
          <div className="mt-4 border-t border-night-sky/10 pt-4"><LogoutButton/></div>
        </div>
      </section>
    </AppShell>
  );
}
