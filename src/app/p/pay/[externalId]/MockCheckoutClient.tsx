"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const METHODS = [
  { id: "QRIS", label: "QRIS", desc: "BCA, GoPay, OVO, Dana, ShopeePay", icon: QrCode },
  { id: "VIRTUAL_ACCOUNT_BCA", label: "Virtual Account BCA", desc: "Verifikasi otomatis 24 jam", icon: Building2 },
  { id: "VIRTUAL_ACCOUNT_MANDIRI", label: "Virtual Account Mandiri", desc: "Verifikasi otomatis 24 jam", icon: Building2 },
  { id: "EWALLET_OVO", label: "E-Wallet (OVO / GoPay)", desc: "Bayar instan dari aplikasi", icon: Smartphone },
  { id: "CREDIT_CARD", label: "Kartu Kredit", desc: "Visa / Mastercard", icon: CreditCard },
];

export function MockCheckoutClient({
  externalId,
  invoiceNo,
  businessName,
  amount,
  returnUrl,
  alreadyPaid,
}: {
  externalId: string;
  invoiceNo: string;
  businessName: string;
  amount: string;
  returnUrl: string;
  alreadyPaid: boolean;
}) {
  const router = useRouter();
  const [method, setMethod] = React.useState("QRIS");
  const [loading, setLoading] = React.useState(false);
  const [paid, setPaid] = React.useState(alreadyPaid);
  const [error, setError] = React.useState<string | null>(null);

  const handleSimulatePay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/mock-pay/${externalId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod: method }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal memproses pembayaran.");
        return;
      }
      setPaid(true);
      setTimeout(() => {
        router.push(returnUrl);
        router.refresh();
      }, 1200);
    } catch {
      setError("Koneksi terputus.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
        <div className="bg-teal-700 p-6 text-white">
          <div className="flex items-center justify-between text-xs text-teal-100">
            <span>SANDBOX CHECKOUT</span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Kasku Pay
            </span>
          </div>
          <p className="mt-2 text-sm font-semibold">{businessName}</p>
          <p className="text-xs text-teal-100">{invoiceNo}</p>
          <p className="mt-4 text-3xl font-bold tabular-nums">
            {formatCurrency(amount)}
          </p>
        </div>

        <div className="p-6 space-y-5">
          {paid ? (
            <div className="space-y-3 py-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Pembayaran Berhasil!
              </h2>
              <p className="text-xs text-slate-500">
                Status invoice otomatis berubah menjadi <strong>LUNAS</strong> dan
                jurnal pembukuan telah tercatat. Mengalihkan kembali...
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Pilih Metode Pembayaran
                </p>
                {METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? "border-teal-700 bg-teal-50/50 ring-1 ring-teal-700/30"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          active ? "text-teal-700" : "text-slate-400"
                        }`}
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {m.label}
                        </p>
                        <p className="text-xs text-slate-500">{m.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleSimulatePay}
                disabled={loading}
                className="w-full rounded-xl bg-teal-700 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {loading ? "Memproses..." : `Bayar Sekarang (Simulasi ${method.split("_")[0]})`}
              </button>

              <p className="text-center text-[11px] text-slate-400">
                Mode simulasi aktif (`PAYMENT_GATEWAY_PROVIDER=mock`). Tidak ada
                dana sungguhan yang didebit.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
