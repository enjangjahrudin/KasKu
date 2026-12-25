"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldAlert, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface RegisterFormProps {
  appName: string;
  signupEnabled: boolean;
}

export function RegisterForm({ appName, signupEnabled }: RegisterFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, phone, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal membuat akun.");
        return;
      }
      router.push("/onboarding");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Buat Akun {appName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Mulai atur invoice, kas, dan laporan keuangan bisnis Anda.
          </p>
        </div>

        {!signupEnabled ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Registrasi Publik Dinonaktifkan
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Instalasi ini berjalan pada mode <strong>single-tenant</strong>.
              Silakan masuk menggunakan akun yang dibuat administrator atau
              aktifkan <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">ALLOW_PUBLIC_SIGNUP=true</code>.
            </p>
            <Link href="/login" className="mt-5 block">
              <Button variant="outline" className="w-full">
                Kembali ke Halaman Masuk
              </Button>
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <Input
              label="Nama Lengkap"
              placeholder="Contoh: Budi Santoso"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <Input
              label="Email"
              type="email"
              placeholder="nama@usahaanda.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="No. WhatsApp (Opsional)"
              type="tel"
              placeholder="0812xxxxxxxx"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              placeholder="Minimal 8 karakter"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Membuat akun..." : "Daftar & Lanjutkan"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>

            <p className="pt-2 text-center text-sm text-slate-500">
              Sudah punya akun?{" "}
              <Link
                href="/login"
                className="font-semibold text-teal-700 hover:underline"
              >
                Masuk
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
