"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  HardHat,
  Package,
  Store,
  Utensils,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";
import {
  BUSINESS_PRESET_LIST,
  type BusinessPreset,
  type BusinessTypeCode,
} from "@/shared/constants/presets";

const ICON_MAP: Record<BusinessPreset["icon"], React.ElementType> = {
  Briefcase,
  Package,
  Utensils,
  HardHat,
  Store,
};

export function OnboardingWizard({ userName }: { userName: string }) {
  const router = useRouter();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Step 1
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [address, setAddress] = React.useState("");

  // Step 2
  const [businessType, setBusinessType] =
    React.useState<BusinessTypeCode>("SERVICE");

  // Step 3
  const [openingCashName, setOpeningCashName] = React.useState("Kas Tunai");
  const [openingCashBalance, setOpeningCashBalance] = React.useState("");
  const [openingBankName, setOpeningBankName] = React.useState("");
  const [openingBankAccountNumber, setOpeningBankAccountNumber] =
    React.useState("");
  const [openingBankBalance, setOpeningBankBalance] = React.useState("");

  const handleNext = () => {
    setError(null);
    if (step === 1 && name.trim().length < 2) {
      setError("Nama usaha wajib diisi minimal 2 karakter.");
      return;
    }
    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : 3));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessType,
          phone,
          email,
          address,
          openingCashName,
          openingCashBalance,
          openingBankName,
          openingBankAccountNumber,
          openingBankBalance,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal menyiapkan workspace bisnis.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Siapkan Usaha Anda
              </h1>
              <p className="text-xs text-slate-500">
                Halo, {userName}. Selesai dalam kurang dari 1 menit.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
            Langkah {step} / 3
          </span>
        </div>

        {/* Progress bar */}
        <div className="mb-6 grid grid-cols-3 gap-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                i <= step ? "bg-teal-700" : "bg-slate-200"
              )}
            />
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* STEP 1: Profil Bisnis */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Profil Dasar Usaha
                </h2>
                <p className="text-sm text-slate-500">
                  Informasi ini akan tampil otomatis pada dokumen invoice Anda.
                </p>
              </div>
              <Input
                label="Nama Usaha / Brand *"
                placeholder="Contoh: Studio Kreatif Nusantara"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="No. WhatsApp / Telepon"
                  placeholder="0812xxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <Input
                  label="Email Usaha (Opsional)"
                  type="email"
                  placeholder="finance@usahaanda.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Alamat (Opsional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Jl. Contoh No. 12, Jakarta"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Pilih Jenis Usaha */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Pilih Jenis Usaha
                </h2>
                <p className="text-sm text-slate-500">
                  Sistem otomatis menyesuaikan daftar akun (CoA), pajak, dan modul aktif.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {BUSINESS_PRESET_LIST.map((preset) => {
                  const Icon = ICON_MAP[preset.icon];
                  const selected = businessType === preset.code;
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => setBusinessType(preset.code)}
                      className={cn(
                        "relative flex flex-col rounded-2xl border p-4 text-left transition-all cursor-pointer",
                        selected
                          ? "border-teal-700 bg-teal-50/50 ring-2 ring-teal-700/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      )}
                    >
                      {selected && (
                        <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-teal-700 text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <div
                        className={cn(
                          "mb-3 flex h-10 w-10 items-center justify-center rounded-xl",
                          selected
                            ? "bg-teal-700 text-white"
                            : "bg-slate-100 text-slate-600"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {preset.label}
                      </p>
                      <p className="text-xs font-medium text-slate-500">
                        {preset.subtitle}
                      </p>
                      <p className="mt-2 text-xs text-slate-600">
                        {preset.description}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {preset.highlights.map((h) => (
                          <span
                            key={h}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: Saldo Awal Kas & Bank */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Akun Kas &amp; Bank Pertama (Opsional)
                </h2>
                <p className="text-sm text-slate-500">
                  Boleh dikosongkan dan diubah nanti. Saldo awal otomatis tercatat ke jurnal Ekuitas Saldo Awal.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Kas Tunai
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Nama Kas"
                    value={openingCashName}
                    onChange={(e) => setOpeningCashName(e.target.value)}
                  />
                  <Input
                    label="Saldo Awal (Rp)"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={openingCashBalance}
                    onChange={(e) => setOpeningCashBalance(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Rekening Bank Utama
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Nama Bank"
                    placeholder="Contoh: BCA / Mandiri / BRI"
                    value={openingBankName}
                    onChange={(e) => setOpeningBankName(e.target.value)}
                  />
                  <Input
                    label="No. Rekening"
                    placeholder="Opsional (tampil di invoice)"
                    value={openingBankAccountNumber}
                    onChange={(e) =>
                      setOpeningBankAccountNumber(e.target.value)
                    }
                  />
                </div>
                <Input
                  label="Saldo Awal Bank (Rp)"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={openingBankBalance}
                  onChange={(e) => setOpeningBankBalance(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            {step > 1 ? (
              <Button
                variant="outline"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                disabled={loading}
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </Button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <Button onClick={handleNext}>
                Lanjutkan
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="submit" size="lg" disabled={loading}>
                {loading ? "Menyiapkan..." : "Selesai & Masuk Dashboard"}
                {!loading && <Check className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
