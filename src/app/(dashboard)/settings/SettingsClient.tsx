"use client";

import * as React from "react";
import { Copy, Plus, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  CurrencyRatesPanel,
  DeveloperApiPanel,
  PlanAndModePanel,
} from "@/components/settings/Phase3SettingsPanels";

interface BusinessSettings {
  name: string;
  businessType: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  npwp: string | null;
  brandColor: string;
  lockDate: string | null;
  invoiceFooterNote: string;
}

interface MemberItem {
  id: string;
  role: "OWNER" | "FINANCE" | "STAFF" | "VIEWER";
  status: "INVITED" | "ACTIVE" | "SUSPENDED";
  user: { fullName: string; email: string };
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  actorName: string;
}

export function SettingsClient({
  business: initialBiz,
  accounts,
  initialTaxes,
  initialCostCenters,
  initialMembers,
  auditLogs,
  paymentGatewayProvider,
  canManageMembers,
  appMode,
  planCode,
  isPlatformAdmin,
}: {
  business: BusinessSettings;
  accounts: Array<{ id: string; code: string; name: string; category: string; isSystem: boolean }>;
  initialTaxes: Array<{ id: string; name: string; rate: string; taxType: string }>;
  initialCostCenters: Array<{ id: string; code: string; name: string; type: string }>;
  initialMembers: MemberItem[];
  auditLogs: AuditRow[];
  paymentGatewayProvider: string;
  canManageMembers: boolean;
  appMode: string;
  planCode: string;
  isPlatformAdmin: boolean;
}) {
  const [tab, setTab] = React.useState<
    "PROFILE" | "MEMBERS" | "GATEWAY" | "CURRENCY" | "DEVELOPER" | "PLAN" | "TAX" | "PROJECT" | "COA" | "AUDIT"
  >("PROFILE");

  const [biz, setBiz] = React.useState({
    name: initialBiz.name,
    phone: initialBiz.phone || "",
    email: initialBiz.email || "",
    address: initialBiz.address || "",
    npwp: initialBiz.npwp || "",
    brandColor: initialBiz.brandColor || "#0F766E",
    lockDate: initialBiz.lockDate || "",
    invoiceFooterNote: initialBiz.invoiceFooterNote || "",
  });
  const [taxes, setTaxes] = React.useState(initialTaxes);
  const [costCenters, setCostCenters] = React.useState(initialCostCenters);
  const [members, setMembers] = React.useState(initialMembers);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [origin, setOrigin] = React.useState("");

  const [newTax, setNewTax] = React.useState({ name: "", rate: "", taxType: "ADDITIVE" });
  const [newCc, setNewCc] = React.useState({ code: "", name: "", type: "PROJECT" });
  const [newMember, setNewMember] = React.useState({
    fullName: "",
    email: "",
    role: "STAFF" as MemberItem["role"],
    password: "",
  });

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    const res = await fetch("/api/v1/businesses/current", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(biz),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menyimpan pengaturan.");
      return;
    }
    setMsg("Pengaturan bisnis berhasil disimpan.");
  };

  const handleAddTax = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/tax-rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newTax),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menambah pajak.");
      return;
    }
    setTaxes((prev) => [...prev, { ...json.data, rate: String(json.data.rate) }]);
    setNewTax({ name: "", rate: "", taxType: "ADDITIVE" });
  };

  const handleAddCostCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/cost-centers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newCc),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menambah proyek/cabang.");
      return;
    }
    setCostCenters((prev) => [...prev, json.data]);
    setNewCc({ code: "", name: "", type: "PROJECT" });
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const res = await fetch("/api/v1/businesses/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newMember),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menambahkan anggota.");
      return;
    }
    setMembers((prev) => [...prev, json.data]);
    setNewMember({ fullName: "", email: "", role: "STAFF", password: "" });
    setMsg("Anggota tim berhasil ditambahkan.");
  };

  const handleUpdateMemberRole = async (m: MemberItem, role: MemberItem["role"]) => {
    setError(null);
    const res = await fetch(`/api/v1/businesses/members/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, status: m.status }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal mengubah peran anggota.");
      return;
    }
    setMembers((prev) => prev.map((row) => (row.id === m.id ? json.data : row)));
  };

  const handleRemoveMember = async (m: MemberItem) => {
    if (!confirm(`Hapus akses ${m.user.fullName} dari bisnis ini?`)) return;
    setError(null);
    const res = await fetch(`/api/v1/businesses/members/${m.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menghapus anggota.");
      return;
    }
    setMembers((prev) => prev.filter((row) => row.id !== m.id));
  };

  const webhookUrl = `${origin || "https://domain-anda.com"}/api/v1/webhooks/payment-gateway/${paymentGatewayProvider.toLowerCase()}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Pengaturan Bisnis
        </h1>
        <p className="text-sm text-slate-500">
          Profil usaha, tim RBAC, payment gateway, tutup buku, pajak, CoA, &amp; audit log.
        </p>
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {[
          ["PROFILE", "Profil & Tutup Buku"],
          ["MEMBERS", "Tim & RBAC"],
          ["GATEWAY", "Payment Gateway"],
          ["CURRENCY", "Kurs"],
          ["DEVELOPER", "API & Webhook"],
          ["PLAN", "Paket & Mode"],
          ["TAX", "Tarif Pajak"],
          ["PROJECT", "Proyek / Cabang"],
          ["COA", "CoA"],
          ["AUDIT", "Log Audit"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k as typeof tab);
              setMsg(null);
              setError(null);
            }}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === k
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tab === "PROFILE" && (
        <Card className="p-5 sm:p-6">
          <form onSubmit={handleSaveProfile} className="max-w-2xl space-y-4">
            <Input
              label="Nama Usaha *"
              value={biz.name}
              onChange={(e) => setBiz({ ...biz, name: e.target.value })}
              required
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="No. WhatsApp Usaha"
                value={biz.phone}
                onChange={(e) => setBiz({ ...biz, phone: e.target.value })}
              />
              <Input
                label="Email Usaha"
                type="email"
                value={biz.email}
                onChange={(e) => setBiz({ ...biz, email: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="NPWP (Opsional)"
                value={biz.npwp}
                onChange={(e) => setBiz({ ...biz, npwp: e.target.value })}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Warna Merek Invoice
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={biz.brandColor}
                    onChange={(e) => setBiz({ ...biz, brandColor: e.target.value })}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300"
                  />
                  <input
                    value={biz.brandColor}
                    onChange={(e) => setBiz({ ...biz, brandColor: e.target.value })}
                    className="h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Alamat</label>
              <textarea
                rows={2}
                value={biz.address}
                onChange={(e) => setBiz({ ...biz, address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Footer Default Invoice
              </label>
              <textarea
                rows={2}
                value={biz.invoiceFooterNote}
                onChange={(e) => setBiz({ ...biz, invoiceFooterNote: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <Input
              label="Tanggal Tutup Buku (Lock Date)"
              type="date"
              value={biz.lockDate}
              onChange={(e) => setBiz({ ...biz, lockDate: e.target.value })}
              hint="Transaksi pada atau sebelum tanggal ini dikunci dan tidak dapat diposting/void."
            />
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan Pengaturan"}
            </Button>
          </form>
        </Card>
      )}

      {tab === "MEMBERS" && (
        <Card className="p-5 space-y-5">
          <div className="divide-y divide-slate-100">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{m.user.fullName}</p>
                  <p className="truncate text-xs text-slate-500">{m.user.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  {canManageMembers ? (
                    <>
                      <select
                        value={m.role}
                        onChange={(e) =>
                          handleUpdateMemberRole(m, e.target.value as MemberItem["role"])
                        }
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"
                      >
                        <option value="OWNER">OWNER</option>
                        <option value="FINANCE">FINANCE</option>
                        <option value="STAFF">STAFF</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                      <Button variant="ghost" size="icon" onClick={() => handleRemoveMember(m)}>
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="info">{m.role}</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canManageMembers && (
            <form
              onSubmit={handleAddMember}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
            >
              <Input
                label="Nama Lengkap *"
                value={newMember.fullName}
                onChange={(e) => setNewMember({ ...newMember, fullName: e.target.value })}
                required
              />
              <Input
                label="Email *"
                type="email"
                value={newMember.email}
                onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                required
              />
              <Input
                label="Password Awal"
                type="password"
                placeholder="Min 8 karakter"
                value={newMember.password}
                onChange={(e) => setNewMember({ ...newMember, password: e.target.value })}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Peran</label>
                <select
                  value={newMember.role}
                  onChange={(e) =>
                    setNewMember({ ...newMember, role: e.target.value as MemberItem["role"] })
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="FINANCE">FINANCE</option>
                  <option value="STAFF">STAFF</option>
                  <option value="VIEWER">VIEWER</option>
                  <option value="OWNER">OWNER</option>
                </select>
              </div>
              <Button type="submit">
                <Plus className="h-4 w-4" />
                Tambah Tim
              </Button>
            </form>
          )}
        </Card>
      )}

      {tab === "GATEWAY" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Integrasi Payment Gateway
              </h2>
              <p className="text-xs text-slate-500">
                Mendukung pembayaran online otomatis (QRIS, VA, E-Wallet, Kartu Kredit) pada halaman invoice publik.
              </p>
            </div>
            <Badge variant={paymentGatewayProvider === "MOCK" ? "warning" : "success"}>
              {paymentGatewayProvider}
            </Badge>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-xs space-y-2">
            <p className="font-semibold text-slate-700">Endpoint Webhook</p>
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800">
                {webhookUrl}
              </code>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => navigator.clipboard.writeText(webhookUrl)}
              >
                <Copy className="h-3.5 w-3.5" />
                Salin
              </Button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5">
            <p className="font-semibold text-slate-900">Cara Beralih ke Produksi (Xendit / Midtrans):</p>
            <p>1. Set <code className="bg-slate-100 px-1">PAYMENT_GATEWAY_PROVIDER=xendit</code> atau <code className="bg-slate-100 px-1">midtrans</code> di file <code className="bg-slate-100 px-1">.env</code>.</p>
            <p>2. Isi API Key (<code className="bg-slate-100 px-1">XENDIT_SECRET_KEY</code> + <code className="bg-slate-100 px-1">XENDIT_WEBHOOK_TOKEN</code> atau <code className="bg-slate-100 px-1">MIDTRANS_SERVER_KEY</code>).</p>
            <p>3. Daftarkan URL webhook di atas ke dashboard provider Anda untuk rekonsiliasi otomatis.</p>
          </div>
        </Card>
      )}

      {tab === "TAX" && (
        <Card className="p-5 space-y-5">
          <div className="divide-y divide-slate-100">
            {taxes.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{t.name}</p>
                  <p className="text-xs text-slate-500">
                    Tarif: {Number(t.rate)}% · {t.taxType === "WITHHOLDING" ? "Pemotongan (PPh)" : "Penambahan (PPN/PB1)"}
                  </p>
                </div>
                <Badge variant={t.taxType === "WITHHOLDING" ? "warning" : "info"}>
                  {t.taxType}
                </Badge>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddTax} className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:items-end">
            <Input
              label="Nama Pajak"
              placeholder="Contoh: PPN 12%"
              value={newTax.name}
              onChange={(e) => setNewTax({ ...newTax, name: e.target.value })}
              required
            />
            <Input
              label="Tarif (%)"
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              value={newTax.rate}
              onChange={(e) => setNewTax({ ...newTax, rate: e.target.value })}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Jenis</label>
              <select
                value={newTax.taxType}
                onChange={(e) => setNewTax({ ...newTax, taxType: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ADDITIVE">Penambahan (PPN/PB1)</option>
                <option value="WITHHOLDING">Pemotongan (PPh)</option>
              </select>
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </form>
        </Card>
      )}

      {tab === "PROJECT" && (
        <Card className="p-5 space-y-5">
          {costCenters.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada proyek atau cabang.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {costCenters.map((cc) => (
                <div key={cc.id} className="flex items-center justify-between py-3 text-sm">
                  <p className="font-semibold text-slate-900">
                    {cc.code} — {cc.name}
                  </p>
                  <Badge variant="neutral">{cc.type}</Badge>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={handleAddCostCenter} className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:items-end">
            <Input
              label="Kode"
              placeholder="PRJ-01"
              value={newCc.code}
              onChange={(e) => setNewCc({ ...newCc, code: e.target.value })}
              required
            />
            <Input
              label="Nama Proyek / Cabang"
              placeholder="Renovasi Kantor"
              value={newCc.name}
              onChange={(e) => setNewCc({ ...newCc, name: e.target.value })}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Tipe</label>
              <select
                value={newCc.type}
                onChange={(e) => setNewCc({ ...newCc, type: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="PROJECT">Proyek</option>
                <option value="BRANCH">Cabang</option>
                <option value="DEPARTMENT">Departemen</option>
              </select>
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </form>
        </Card>
      )}

      {tab === "COA" && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100 text-sm">
            {accounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <span className="mr-3 font-mono text-xs font-bold text-teal-700">{acc.code}</span>
                  <span className="font-medium text-slate-900">{acc.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{acc.category}</Badge>
                  {acc.isSystem && <Badge variant="info">Sistem</Badge>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "CURRENCY" && <CurrencyRatesPanel />}
      {tab === "DEVELOPER" && <DeveloperApiPanel />}
      {tab === "PLAN" && (
        <PlanAndModePanel
          appMode={appMode}
          planCode={planCode}
          isPlatformAdmin={isPlatformAdmin}
        />
      )}
      {tab === "AUDIT" && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100 text-xs">
            {auditLogs.length === 0 ? (
              <p className="p-8 text-center text-slate-400">Belum ada aktivitas audit tercatat.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <Badge variant="neutral">{log.action}</Badge>
                    <span className="ml-2 font-medium text-slate-800">{log.entityType}</span>
                    <span className="ml-2 text-slate-500">oleh {log.actorName}</span>
                  </div>
                  <span className="text-slate-400">{log.createdAt}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
