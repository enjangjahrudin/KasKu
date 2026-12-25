"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  Camera,
  ChevronDown,
  FileText,
  Home,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/utils";

export interface ShellBusinessItem {
  id: string;
  name: string;
  businessType: string;
  brandColor: string;
  role: string;
}

interface AppShellProps {
  appName: string;
  user: { fullName: string; email: string; isPlatformAdmin?: boolean };
  activeBusiness: ShellBusinessItem;
  businesses: ShellBusinessItem[];
  children: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const BASE_NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [{ href: "/dashboard", label: "Dashboard", icon: Home }],
  },
  {
    label: "Penjualan & Stok",
    items: [
      { href: "/invoices", label: "Invoice & Tagihan", icon: FileText },
      { href: "/deliveries", label: "Surat Jalan", icon: Truck },
      { href: "/purchases", label: "Pembelian (PO)", icon: ShoppingCart },
      { href: "/inventory", label: "Inventori & Stok", icon: Boxes },
    ],
  },
  {
    label: "Keuangan & Akuntansi",
    items: [
      { href: "/cashbook", label: "Kas & Bank", icon: Wallet },
      { href: "/expenses", label: "Biaya & Utang", icon: Receipt },
      { href: "/journals", label: "Jurnal Umum", icon: BookOpen },
      { href: "/reports", label: "Laporan Keuangan", icon: BarChart3 },
    ],
  },
  {
    label: "Master & Sistem",
    items: [
      { href: "/contacts", label: "Kontak", icon: Users },
      { href: "/products", label: "Produk & Jasa", icon: Package },
      { href: "/settings", label: "Pengaturan", icon: Settings },
    ],
  },
];

const QUICK_ACTIONS = [
  {
    href: "/invoices/new",
    label: "Buat Invoice",
    desc: "Tagih klien & kirim link WhatsApp",
    icon: FileText,
    color: "bg-teal-50 text-teal-700",
  },
  {
    href: "/expenses?action=new",
    label: "Catat Biaya / Struk",
    desc: "Unggah foto nota & catat beban",
    icon: Camera,
    color: "bg-rose-50 text-rose-700",
  },
  {
    href: "/cashbook?action=in",
    label: "Kas Masuk",
    desc: "Catat pemasukan langsung ke kas",
    icon: TrendingUp,
    color: "bg-emerald-50 text-emerald-700",
  },
  {
    href: "/cashbook?action=transfer",
    label: "Transfer Rekening",
    desc: "Pindah dana antar kas & bank",
    icon: ArrowLeftRight,
    color: "bg-sky-50 text-sky-700",
  },
];

export function AppShell({
  appName,
  user,
  activeBusiness,
  businesses,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [switcherOpen, setSwitcherOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);

  const navGroups = React.useMemo<NavGroup[]>(() => {
    if (!user.isPlatformAdmin) return BASE_NAV_GROUPS;
    return BASE_NAV_GROUPS.map((group) =>
      group.label === "Master & Sistem"
        ? {
            ...group,
            items: [
              ...group.items,
              { href: "/admin", label: "Admin Platform", icon: ShieldCheck },
            ],
          }
        : group
    );
  }, [user.isPlatformAdmin]);

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSwitchBusiness = async (businessId: string) => {
    setSwitcherOpen(false);
    if (businessId === activeBusiness.id) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/v1/businesses/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const renderNavGroups = (onNavigate?: () => void) => (
    <div className="space-y-1">
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 first:pt-0">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-teal-50 font-semibold text-teal-800"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4.5 w-4.5 shrink-0",
                      active ? "text-teal-700" : "text-slate-400"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const renderUserFooter = () => (
    <div className="border-t border-slate-100 p-3">
      <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
          {user.fullName.slice(0, 1).toUpperCase() || "U"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-900">
            {user.fullName}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {activeBusiness.role}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
      >
        <LogOut className="h-4 w-4" />
        Keluar
      </button>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-bold tracking-tight text-slate-900">
              {appName}
            </p>
            <p className="text-[11px] font-medium text-slate-400">
              Keuangan Bisnis
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {renderNavGroups()}
        </nav>

        {renderUserFooter()}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <button
            type="button"
            aria-label="Tutup menu"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-base font-bold tracking-tight text-slate-900">
                    {appName}
                  </p>
                  <p className="text-[11px] font-medium text-slate-400">
                    Keuangan Bisnis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
              {renderNavGroups(() => setMobileMenuOpen(false))}
            </nav>

            <div className="pb-safe">{renderUserFooter()}</div>
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="lg:pl-64">
        {/* Top Bar (Desktop & Mobile) */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>

            {/* Business Switcher */}
            <div className="relative min-w-0 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setSwitcherOpen((v) => !v)}
                disabled={switching}
                className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left transition-colors hover:bg-slate-100 sm:w-auto cursor-pointer"
              >
                <Building2 className="h-4 w-4 shrink-0 text-teal-700" />
                <div className="min-w-0 flex-1 leading-tight sm:max-w-[220px]">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {activeBusiness.name}
                  </p>
                  <p className="truncate text-[10px] font-medium text-slate-500">
                    Preset: {activeBusiness.businessType}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              {switcherOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Tutup daftar bisnis"
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setSwitcherOpen(false)}
                  />
                  <div className="absolute left-0 top-12 z-20 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Pilih Workspace Bisnis
                    </p>
                    {businesses.map((biz) => (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => handleSwitchBusiness(biz.id)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                          biz.id === activeBusiness.id
                            ? "bg-teal-50 font-semibold text-teal-800"
                            : "text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        <span className="min-w-0 truncate">{biz.name}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {biz.businessType}
                        </span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-100" />
                    <Link
                      href="/onboarding"
                      onClick={() => setSwitcherOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah Usaha Baru
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              className="hidden items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 cursor-pointer sm:inline-flex"
            >
              <Plus className="h-4 w-4" />
              Transaksi Cepat
            </button>
            <Link
              href="/settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Pengaturan"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-7">
          {children}
        </main>
      </div>

      {/* Mobile PWA Bottom Navigation Bar (5 slots with center + FAB) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur lg:hidden">
        <div className="grid h-16 grid-cols-5 items-center">
          <Link
            href="/dashboard"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold",
              isActive("/dashboard") ? "text-teal-700" : "text-slate-500"
            )}
          >
            <Home className="h-5 w-5" />
            Beranda
          </Link>

          <Link
            href="/invoices"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold",
              isActive("/invoices") ? "text-teal-700" : "text-slate-500"
            )}
          >
            <FileText className="h-5 w-5" />
            Invoice
          </Link>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-label="Transaksi cepat"
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-white shadow-lg ring-4 ring-white transition-transform active:scale-95 cursor-pointer"
            >
              <Plus className="h-7 w-7" />
            </button>
          </div>

          <Link
            href="/cashbook"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold",
              isActive("/cashbook") ? "text-teal-700" : "text-slate-500"
            )}
          >
            <Wallet className="h-5 w-5" />
            Kas
          </Link>

          <Link
            href="/reports"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold",
              isActive("/reports") ? "text-teal-700" : "text-slate-500"
            )}
          >
            <BarChart3 className="h-5 w-5" />
            Laporan
          </Link>
        </div>
      </nav>

      {/* Quick Action Sheet */}
      <Sheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Transaksi Cepat"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                onClick={() => setQuickOpen(false)}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3.5 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
              >
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                    action.color
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {action.label}
                  </p>
                  <p className="text-xs text-slate-500">{action.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
