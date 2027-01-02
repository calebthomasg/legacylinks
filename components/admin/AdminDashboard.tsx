"use client";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import SitewideNoticeManager from "@/components/admin/SitewideNoticeManager";
import AdminNotifications from "@/components/admin/AdminNotifications";
import TreasureBoxAdminActions from "@/components/admin/TreasureBoxAdminActions";
import { TRAVELING_TOKEN_ADMIN_ENABLED } from "@/utils/featureFlags";
type AdminRow = {
  user_id: string;
  email: string | null;
  role: "super_admin" | "admin" | "fulfillment";
  created_at: string;
};
type Provisioned = {
  id: string;
  code: string;
  activation_pin: string;
  nfc_path: string;
  kind: "box" | "token";
};
type Item = {
  item_type: string;
  item_id: string;
  status: string;
  owner_full_name: string | null;
  owner_id: string | null;
  nfc_public_token: string;
  nfc_path: string;
  provisioned_at: string | null;
  claimed_at: string | null;
  item_environment: "production" | "testing";
};
type Props = { initialAdmins: AdminRow[]; isSuperAdmin: boolean };
const TEST_NFC_BASE_URL = (
  process.env.NEXT_PUBLIC_NFC_TEST_BASE_URL ??
  "https://legacylinks-git-feature-treasure-23d764-calebthomasgs-projects.vercel.app"
).replace(/\/$/, "");
const PRODUCTION_NFC_BASE_URL = (
  process.env.NEXT_PUBLIC_NFC_PRODUCTION_BASE_URL ??
  "https://www.legacylinks.io"
).replace(/\/$/, "");
function nfcUrl(path: string, environment: "production" | "testing") {
  const base =
    environment === "testing" ? TEST_NFC_BASE_URL : PRODUCTION_NFC_BASE_URL;
  return base ? `${base}${path}` : null;
}
export default function AdminDashboard({ initialAdmins, isSuperAdmin }: Props) {
  const supabase = useMemo(() => createClient(), []),
    [admins, setAdmins] = useState(initialAdmins),
    [items, setItems] = useState<Item[]>([]),
    [search, setSearch] = useState(""),
    [typeFilter, setTypeFilter] = useState("All"),
    [statusFilter, setStatusFilter] = useState("All"),
    [email, setEmail] = useState(""),
    [role, setRole] = useState<"admin" | "fulfillment">("admin"),
    [adminBusy, setAdminBusy] = useState(false),
    [adminError, setAdminError] = useState<string | null>(null),
    [busy, setBusy] = useState<"box" | "token" | null>(null),
    [error, setError] = useState<string | null>(null),
    [provisioned, setProvisioned] = useState<Provisioned | null>(null);
  async function refreshAdmins() {
    const { data } = await supabase.rpc("list_legacy_link_admins");
    if (data) setAdmins(data as AdminRow[]);
  }
  async function refreshItems() {
    const { data } = await supabase.rpc("list_admin_physical_items");
    if (data) setItems(data as Item[]);
  }
  useEffect(() => {
    let active = true;
    void supabase.rpc("list_admin_physical_items").then(({ data }) => {
      if (active && data) setItems(data as Item[]);
    });
    return () => {
      active = false;
    };
  }, [supabase]);
  async function addAdmin(e: FormEvent) {
    e.preventDefault();
    setAdminBusy(true);
    const { error } = await supabase.rpc("grant_legacy_link_admin", {
      p_email: email.trim(),
      p_role: role,
    });
    setAdminBusy(false);
    if (error) {
      setAdminError(error.message);
      return;
    }
    setEmail("");
    await refreshAdmins();
  }
  async function removeAdmin(id: string) {
    if (!confirm("Remove this admin's access?")) return;
    const { error } = await supabase.rpc("revoke_legacy_link_admin", {
      p_user_id: id,
    });
    if (error) {
      setAdminError(error.message);
      return;
    }
    await refreshAdmins();
  }
  async function provision(kind: "box" | "token") {
    setError(null);
    setProvisioned(null);
    setBusy(kind);
    const rpc =
      kind === "box"
        ? "admin_provision_physical_treasure_box"
        : "admin_provision_traveling_token";
    const { data, error: e } = await supabase.rpc(rpc, {});
    setBusy(null);
    if (e) {
      setError(e.message);
      return;
    }
    const r = Array.isArray(data) ? data[0] : data;
    if (!r) return;
    setProvisioned(
      kind === "box"
        ? {
            id: r.physical_box_id,
            code: r.box_id,
            activation_pin: r.activation_pin,
            nfc_path: r.nfc_path,
            kind,
          }
        : {
            id: r.traveling_token_id,
            code: r.token_code,
            activation_pin: r.activation_pin,
            nfc_path: r.nfc_path,
            kind,
          },
    );
    await refreshItems();
  }
  const url = provisioned ? nfcUrl(provisioned.nfc_path, "production") : null;
  const types = ["All", ...Array.from(new Set(items.map((i) => i.item_type)))],
    statuses = ["All", ...Array.from(new Set(items.map((i) => i.status)))];
  const filtered = items.filter((i) => {
    const q = search.trim().toLowerCase(),
      date = i.provisioned_at
        ? new Date(i.provisioned_at).toLocaleDateString()
        : "";
    return (
      (typeFilter === "All" || i.item_type === typeFilter) &&
      (statusFilter === "All" || i.status === statusFilter) &&
      (!q ||
        [i.item_id, i.owner_full_name ?? "", date, i.item_type, i.status].some(
          (v) => v.toLowerCase().includes(q),
        ))
    );
  });
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-8 lg:py-10">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-teal">
        LegacyLink Admin
      </p>
      <h1 className="mt-2 text-3xl font-bold">Operations</h1>
      <Link href="/admin/analytics" className="button-secondary mt-5 mr-3 mb-3">Homepage analytics</Link>
      <p className="mt-2 text-sm text-night-sky/60">
        Internal fulfillment, physical-item provisioning, and administrative
        access.
      </p>
      <Link className="button-primary mt-5 mb-3" href="/admin/dinglehopper/simulator">
        Open Dinglehopper simulator →
      </Link>
      <AdminNotifications />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <ProvisionCard
          eyebrow="Treasure Box fulfillment"
          title="Prepare a physical box"
          description="Generate the Box ID, one-time activation PIN, and permanent NFC URL together."
          button="Prepare New Treasure Box"
          loading={busy === "box"}
          onClick={() => provision("box")}
        />
        {TRAVELING_TOKEN_ADMIN_ENABLED && (
          <ProvisionCard
            eyebrow="Traveling Token fulfillment"
            title="Prepare a traveling token"
            description="Generate the Token ID, one-time activation PIN, and permanent NFC URL for the NFC tag embedded in the token."
            button="Prepare New Traveling Token"
            loading={busy === "token"}
            onClick={() => provision("token")}
          />
        )}
      </div>
      {error && (
        <p className="mt-4 rounded-2xl bg-coral/10 p-4 text-sm font-semibold">
          {error}
        </p>
      )}
      {provisioned && (
        <section className="mt-6 rounded-3xl border-2 border-teal/30 bg-teal/5 p-5">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-teal">
            Provisioning complete
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Datum
              label={provisioned.kind === "box" ? "Box ID" : "Token ID"}
              value={provisioned.code}
            />
            <Datum label="Activation PIN" value={provisioned.activation_pin} />
            <Datum
              label="Permanent NFC URL"
              value={url ?? "Production NFC domain not configured"}
            />
          </div>
        </section>
      )}
      <SitewideNoticeManager />
      <section className="mt-6 rounded-3xl border border-night-sky/10 bg-white p-5 shadow-sm lg:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-teal">
              Physical inventory
            </p>
            <h2 className="mt-1 text-xl font-bold">Fulfilled physical items</h2>
            <p className="mt-2 text-sm text-night-sky/55">
              Search and review the current status of provisioned LegacyLink
              items.
            </p>
          </div>
          <p className="text-xs font-semibold text-night-sky/40">
            {filtered.length} of {items.length} items
          </p>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_190px_190px]">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, owner, date…"
            className="rounded-2xl border border-night-sky/15 px-4 py-3 text-sm"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-2xl border border-night-sky/15 bg-white px-4 py-3 text-sm"
          >
            {types.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl border border-night-sky/15 bg-white px-4 py-3 text-sm"
          >
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="mt-5 overflow-x-auto rounded-2xl border border-night-sky/10">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-sand text-xs uppercase tracking-[.08em] text-night-sky/50">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Provisioned</th>
                <th className="px-4 py-3">NFC URL</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-night-sky/10">
              {filtered.map((i) => (
                <tr key={`${i.item_type}-${i.item_id}`}>
                  <td className="px-4 py-3 font-semibold">{i.item_type}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono font-bold">{i.item_id}</span>
                    {i.item_environment === "testing" && (
                      <span className="ml-2 rounded-full bg-coral/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-coral">
                        Test box
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-sand px-2.5 py-1 text-xs font-bold">
                      {i.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {i.owner_full_name || (
                      <span className="text-night-sky/35">Unclaimed</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {i.provisioned_at
                      ? new Date(i.provisioned_at).toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-2">
                      {i.item_environment === "testing" &&
                        (nfcUrl(i.nfc_path, "testing") ? (
                          <a
                            href={
                              nfcUrl(i.nfc_path, "testing") ?? undefined
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-teal"
                          >
                            Open preview URL ↗
                          </a>
                        ) : (
                          <span className="text-xs font-semibold text-coral">
                            Preview domain not configured
                          </span>
                        ))}
                      {nfcUrl(i.nfc_path, "production") ? (
                        <a
                          href={
                            nfcUrl(i.nfc_path, "production") ?? undefined
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-teal"
                        >
                          Open production URL ↗
                        </a>
                      ) : (
                        <span className="text-xs font-semibold text-coral">
                          Production domain not configured
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {i.item_type === "Treasure Box" ? (
                      <TreasureBoxAdminActions
                        itemId={i.item_id}
                        status={i.status}
                        isSuperAdmin={isSuperAdmin}
                        onChanged={refreshItems}
                      />
                    ) : (
                      <span className="text-night-sky/25">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-night-sky/45"
                  >
                    No physical items match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-6 rounded-3xl border border-night-sky/10 bg-white p-5 lg:p-6">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-teal">
          Access
        </p>
        <h2 className="mt-1 text-xl font-bold">Admin management</h2>
        {adminError && (
          <p className="mt-4 rounded-2xl bg-coral/10 p-4 text-sm font-semibold">
            {adminError}
          </p>
        )}
        {isSuperAdmin && (
          <form
            onSubmit={addAdmin}
            className="mt-5 grid gap-2 rounded-2xl bg-sand p-4 sm:grid-cols-[1fr_160px_auto]"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="LegacyLink account email"
              className="rounded-2xl border bg-white px-4 py-3 text-sm"
            />
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as "admin" | "fulfillment")
              }
              className="rounded-2xl border bg-white px-4 py-3 text-sm"
            >
              <option value="admin">Admin</option>
              <option value="fulfillment">Fulfillment</option>
            </select>
            <button
              disabled={adminBusy}
              className="rounded-2xl bg-teal px-4 py-3 text-sm font-bold text-white"
            >
              Add Admin
            </button>
          </form>
        )}
        <div className="mt-5 divide-y rounded-2xl border">
          {admins.map((a) => (
            <div key={a.user_id} className="flex justify-between px-4 py-3">
              <div>
                <p className="text-sm font-bold">
                  {a.email || "LegacyLink user"}
                </p>
                <p className="text-xs uppercase text-night-sky/40">
                  {a.role.replace("_", " ")}
                </p>
              </div>
              {isSuperAdmin && a.role !== "super_admin" && (
                <button
                  onClick={() => removeAdmin(a.user_id)}
                  className="text-xs font-bold text-coral"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
function ProvisionCard({
  eyebrow,
  title,
  description,
  button,
  loading,
  onClick,
}: {
  eyebrow: string;
  title: string;
  description: string;
  button: string;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <section className="rounded-3xl border border-night-sky/10 bg-white p-5 shadow-sm lg:p-6">
      <p className="text-xs font-bold uppercase tracking-[.14em] text-teal">
        {eyebrow}
      </p>
      <h2 className="mt-1 text-xl font-bold">{title}</h2>
      <p className="mt-3 text-sm leading-6 text-night-sky/60">{description}</p>
      <button
        onClick={onClick}
        disabled={loading}
        className="button-primary mt-5 w-full"
      >
        {loading ? "Preparing…" : button}
      </button>
    </section>
  );
}
function Datum({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold text-night-sky/45">{label}</p>
      <p className="mt-1 break-all font-mono text-base font-bold">{value}</p>
    </div>
  );
}
