"use client";

import * as React from "react";
import { CreditCard } from "lucide-react";

export function PayOnlineButton({
  publicToken,
  brandColor,
}: {
  publicToken: string;
  brandColor: string;
}) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handlePay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/invoices/${publicToken}/pay`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.data?.checkoutUrl) {
        setError(json.error?.message || "Gagal membuka halaman pembayaran online.");
        return;
      }
      window.location.href = json.data.checkoutUrl;
    } catch {
      setError("Koneksi gagal. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handlePay}
        disabled={loading}
        style={{ backgroundColor: brandColor }}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
      >
        <CreditCard className="h-4.5 w-4.5" />
        {loading
          ? "Menyiapkan Halaman Pembayaran..."
          : "Bayar Online (QRIS / VA / E-Wallet / CC)"}
      </button>
      {error && <p className="text-center text-xs text-rose-600">{error}</p>}
    </div>
  );
}
