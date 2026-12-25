"use client";

import * as React from "react";
import { Building2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  planCode: string;
  createdAt: string;
  ownerEmail: string;
  invoiceCount: number;
  memberCount: number;
}

export function AdminTenantsClient({
  initialTenants,
  appMode,
}: {
  initialTenants: TenantRow[];
  appMode: string;
}) {
  const [tenants, setTenants] = React.useState(initialTenants);
  const [msg, setMsg] = React.useState<string | null>(null);

  const handlePlanChange = async (tenantId: string, planCode: string) => {
    setMsg(null);
    const res = await fetch(`/api/v1/admin/tenants/${tenantId}/plan`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planCode }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setMsg(json.error?.message || "Gagal memperbarui paket tenant.");
      return;
    }
    setTenants((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, planCode } : t))
    );
    setMsg(`Paket berhasil diperbarui menjadi ${planCode}.`);
  };

  const totalInvoices = tenants.reduce((s, t) => s + t.invoiceCount, 0);
  const paidTenants = tenants.filter((t) => t.planCode !== "FREE").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            <ShieldCheck className="h-6 w-6 text-teal-700" />
            Konsol Super-Admin Platform
          </h1>
          <p className="text-sm text-slate-500">
            Kelola seluruh workspace bisnis / tenant dan paket langganan SaaS.
          </p>
        </div>
        <Badge variant="info">Mode: {appMode}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Tenant / Usaha</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{tenants.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Tenant Paket Berbayar</p>
            <p className="mt-2 text-2xl font-bold text-teal-700">{paidTenants}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Invoice Platform</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{totalInvoices}</p>
          </CardContent>
        </Card>
      </div>

      {msg && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
          {msg}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Bisnis</th>
                <th className="px-4 py-3 whitespace-nowrap">Owner</th>
                <th className="px-4 py-3 whitespace-nowrap">Preset</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Invoice</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Tim</th>
                <th className="px-5 py-3 text-right whitespace-nowrap">Paket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tenants.map((t) => (
                <tr key={t.id}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-teal-600" />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{t.name}</p>
                        <p className="truncate text-slate-400">{t.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{t.ownerEmail}</td>
                  <td className="px-4 py-3 whitespace-nowrap"><Badge variant="neutral">{t.businessType}</Badge></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums font-semibold">{t.invoiceCount}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{t.memberCount}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <select
                      value={t.planCode}
                      onChange={(e) => handlePlanChange(t.id, e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"
                    >
                      <option value="FREE">FREE</option>
                      <option value="PRO">PRO</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
