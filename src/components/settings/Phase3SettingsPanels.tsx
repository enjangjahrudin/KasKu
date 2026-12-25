"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Copy, KeyRound, Plus, Send, ShieldCheck, Trash2, Webhook } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { SAAS_PLANS } from "@/shared/constants/plans";
import { SUPPORTED_CURRENCIES } from "@/shared/schemas/phase3";

export function CurrencyRatesPanel() {
  const [rates, setRates] = React.useState<Array<{ id: string; fromCurrency: string; toCurrency: string; rate: string; effectiveDate: string }>>([]);
  const [form, setForm] = React.useState({
    fromCurrency: "USD",
    toCurrency: "IDR",
    rate: "",
    effectiveDate: new Date().toISOString().slice(0, 10),
  });
  const [msg, setMsg] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const json = await (await fetch("/api/v1/currency-rates")).json();
    if (json.ok) {
      setRates(
        json.data.map((r: Record<string, unknown>) => ({
          id: String(r.id),
          fromCurrency: String(r.fromCurrency),
          toCurrency: String(r.toCurrency),
          rate: String(r.rate),
          effectiveDate: String(r.effectiveDate).slice(0, 10),
        }))
      );
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/currency-rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setMsg(json.error?.message || "Gagal menyimpan kurs.");
      return;
    }
    setForm((p) => ({ ...p, rate: "" }));
    setMsg("Kurs mata uang berhasil disimpan.");
    await load();
  };

  return (
    <Card className="p-5 space-y-5">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Kurs Multi-Currency</h2>
        <p className="text-xs text-slate-500">
          Nilai tukar ke IDR yang digunakan otomatis saat membuat invoice mata uang asing.
        </p>
      </div>
      {msg && <div className="rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-800">{msg}</div>}
      <div className="divide-y divide-slate-100 text-sm">
        {rates.length === 0 ? (
          <p className="py-4 text-xs text-slate-400">Belum ada kurs tercatat.</p>
        ) : (
          rates.map((r) => (
            <div key={r.id} className="flex items-center justify-between py-2.5">
              <div>
                <span className="font-bold text-slate-900">
                  1 {r.fromCurrency} = {Number(r.rate).toLocaleString("id-ID")} {r.toCurrency}
                </span>
                <p className="text-xs text-slate-400">Efektif: {r.effectiveDate}</p>
              </div>
              <Badge variant="info">{r.fromCurrency}</Badge>
            </div>
          ))
        )}
      </div>
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:items-end">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">Dari</label>
          <select
            value={form.fromCurrency}
            onChange={(e) => setForm({ ...form, fromCurrency: e.target.value })}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            {SUPPORTED_CURRENCIES.filter((c) => c !== "IDR").map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <Input
          label="Kurs ke IDR *"
          type="number"
          min="1"
          step="any"
          placeholder="Contoh: 16200"
          value={form.rate}
          onChange={(e) => setForm({ ...form, rate: e.target.value })}
          required
        />
        <Input
          label="Tanggal Efektif"
          type="date"
          value={form.effectiveDate}
          onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
          required
        />
        <Button type="submit">
          <Plus className="h-4 w-4" /> Simpan Kurs
        </Button>
      </form>
    </Card>
  );
}

export function DeveloperApiPanel() {
  const [keys, setKeys] = React.useState<Array<{ id: string; name: string; keyPrefix: string; isActive: boolean; lastUsedAt: string | null }>>([]);
  const [hooks, setHooks] = React.useState<Array<{ id: string; url: string; eventsJson: string[]; lastStatusCode: number | null }>>([]);
  const [newKeyName, setNewKeyName] = React.useState("");
  const [revealedKey, setRevealedKey] = React.useState<string | null>(null);
  const [hookUrl, setHookUrl] = React.useState("");
  const [msg, setMsg] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const load = React.useCallback(async () => {
    const [kRes, hRes] = await Promise.all([
      fetch("/api/v1/developer/api-keys"),
      fetch("/api/v1/developer/webhooks"),
    ]);
    const kJson = await kRes.json();
    const hJson = await hRes.json();
    if (kJson.ok) setKeys(kJson.data);
    if (hJson.ok) setHooks(hJson.data);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/developer/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setMsg(json.error?.message || "Gagal membuat API key.");
      return;
    }
    setRevealedKey(json.data.rawKey);
    setNewKeyName("");
    await load();
  };

  const handleRevokeKey = async (id: string) => {
    if (!confirm("Cabut API Key ini? Integrasi yang memakainya akan berhenti.")) return;
    await fetch(`/api/v1/developer/api-keys/${id}`, { method: "DELETE" });
    await load();
  };

  const handleCreateHook = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/developer/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: hookUrl, events: ["invoice.issued", "*"] }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setMsg(json.error?.message || "Gagal menambah webhook.");
      return;
    }
    setHookUrl("");
    await load();
  };

  const handleTestHook = async (id: string) => {
    const res = await fetch(`/api/v1/developer/webhooks/${id}/test`, { method: "POST" });
    const json = await res.json();
    setMsg(
      json.ok && json.data?.ok
        ? `Webhook ping berhasil (HTTP ${json.data.statusCode}).`
        : `Webhook ping gagal (HTTP ${json.data?.statusCode ?? 0}).`
    );
    await load();
  };

  return (
    <div className="space-y-5">
      {msg && <div className="rounded-xl bg-teal-50 px-4 py-2.5 text-xs text-teal-800">{msg}</div>}

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4.5 w-4.5 text-teal-700" />
          <h2 className="text-sm font-bold text-slate-900">Open API Keys (X-API-Key)</h2>
        </div>

        {revealedKey && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs space-y-2">
            <p className="font-bold text-amber-900">
              Simpan API Key ini sekarang (hanya ditampilkan satu kali!):
            </p>
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <code className="min-w-0 flex-1 truncate rounded border border-amber-200 bg-white px-2.5 py-1.5 font-mono text-slate-900">
                {revealedKey}
              </code>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(revealedKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Disalin" : "Salin"}
              </Button>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 text-xs">
          {keys.length === 0 ? (
            <p className="py-3 text-slate-400">Belum ada API key.</p>
          ) : (
            keys.map((k) => (
              <div key={k.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-slate-900">{k.name}</span>
                  <span className="ml-2 break-all font-mono text-slate-400">{k.keyPrefix}...</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={k.isActive ? "success" : "danger"}>{k.isActive ? "Aktif" : "Dicabut"}</Badge>
                  {k.isActive && (
                    <Button variant="ghost" size="icon" onClick={() => handleRevokeKey(k.id)}>
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleCreateKey} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
          <div className="flex-1 min-w-[200px]">
            <Input
              label="Nama Integrasi"
              placeholder="Contoh: POS Kasir / Toko Online"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              required
            />
          </div>
          <Button type="submit">
            <Plus className="h-4 w-4" /> Buat API Key
          </Button>
        </form>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Webhook className="h-4.5 w-4.5 text-teal-700" />
          <h2 className="text-sm font-bold text-slate-900">Outbound Webhooks</h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {hooks.length === 0 ? (
            <p className="py-3 text-slate-400">Belum ada webhook endpoint.</p>
          ) : (
            hooks.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono font-semibold text-slate-900">{h.url}</p>
                  {h.lastStatusCode !== null && (
                    <p className="text-slate-400">Status terakhir: HTTP {h.lastStatusCode}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => handleTestHook(h.id)}>
                    <Send className="h-3.5 w-3.5" /> Test
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={async () => {
                      await fetch(`/api/v1/developer/webhooks/${h.id}`, { method: "DELETE" });
                      await load();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleCreateHook} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
          <div className="flex-1 min-w-[240px]">
            <Input
              label="URL Endpoint Webhook"
              type="url"
              placeholder="https://example.com/webhooks/kasku"
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              required
            />
          </div>
          <Button type="submit">
            <Plus className="h-4 w-4" /> Tambah Webhook
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function PlanAndModePanel({
  appMode,
  planCode,
  isPlatformAdmin,
}: {
  appMode: string;
  planCode: string;
  isPlatformAdmin: boolean;
}) {
  return (
    <div className="space-y-5">
      <Card className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">
            Mode Instalasi: <span className="text-teal-700">{appMode}</span> · Paket: <span className="text-teal-700">{planCode}</span>
          </p>
          <p className="text-xs text-slate-500">
            {appMode === "single_tenant"
              ? "Seluruh fitur & kuota terbuka penuh pada mode single-tenant / lisensi mandiri."
              : "Kuota aktif sesuai paket langganan SaaS tenant."}
          </p>
        </div>
        {isPlatformAdmin && (
          <Link href="/admin">
            <Button size="sm">
              <ShieldCheck className="h-4 w-4" /> Konsol Super-Admin
            </Button>
          </Link>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {Object.values(SAAS_PLANS).map((p) => {
          const active = p.code === planCode;
          return (
            <Card key={p.code} className={`p-5 space-y-3 ${active ? "border-teal-600 ring-1 ring-teal-600/30" : ""}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                {active && <Badge variant="success">Aktif</Badge>}
              </div>
              <p className="text-xl font-extrabold text-teal-800">{p.priceMonthlyLabel}</p>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {p.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-teal-600" />
                    {h}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
