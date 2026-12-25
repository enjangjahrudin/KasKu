export type SaasPlanCode = "FREE" | "PRO" | "ENTERPRISE";

export interface PlanDefinition {
  code: SaasPlanCode;
  name: string;
  priceMonthlyLabel: string;
  maxInvoicesPerMonth: number | null; // null = unlimited
  maxMembers: number | null;
  features: {
    recurringInvoices: boolean;
    paymentGateway: boolean;
    apiAccess: boolean;
    multiCurrency: boolean;
    emeterai: boolean;
  };
  highlights: string[];
}

export const SAAS_PLANS: Record<SaasPlanCode, PlanDefinition> = {
  FREE: {
    code: "FREE",
    name: "Gratis (Starter)",
    priceMonthlyLabel: "Rp 0 / bln",
    maxInvoicesPerMonth: 30,
    maxMembers: 2,
    features: {
      recurringInvoices: false,
      paymentGateway: false,
      apiAccess: false,
      multiCurrency: false,
      emeterai: false,
    },
    highlights: [
      "Maks. 30 invoice / bulan",
      "Maks. 2 anggota tim",
      "Kas & Bank + Laporan Inti",
    ],
  },
  PRO: {
    code: "PRO",
    name: "Bisnis Pro",
    priceMonthlyLabel: "Rp 149.000 / bln",
    maxInvoicesPerMonth: null,
    maxMembers: 10,
    features: {
      recurringInvoices: true,
      paymentGateway: true,
      apiAccess: true,
      multiCurrency: false,
      emeterai: false,
    },
    highlights: [
      "Invoice tanpa batas",
      "Hingga 10 anggota tim RBAC",
      "Invoice Berulang & Payment Gateway",
      "Open API Key & Outbound Webhook",
    ],
  },
  ENTERPRISE: {
    code: "ENTERPRISE",
    name: "Enterprise",
    priceMonthlyLabel: "Rp 399.000 / bln",
    maxInvoicesPerMonth: null,
    maxMembers: null,
    features: {
      recurringInvoices: true,
      paymentGateway: true,
      apiAccess: true,
      multiCurrency: true,
      emeterai: true,
    },
    highlights: [
      "Semua fitur Bisnis Pro tanpa batas",
      "Anggota tim tanpa batas",
      "Multi-Currency & Kurs",
      "e-Meterai Elektronik Peruri-ready",
    ],
  },
};

export function isWithinPlanLimit(params: {
  appMode: "single_tenant" | "saas";
  planCode: string;
  resource: "invoicesPerMonth" | "members" | "apiAccess";
  currentCount?: number;
}): { allowed: boolean; reason?: string } {
  // Pada mode single_tenant (pemakaian internal / jual lepas), seluruh fitur terbuka penuh.
  if (params.appMode === "single_tenant") {
    return { allowed: true };
  }

  const plan =
    SAAS_PLANS[(params.planCode as SaasPlanCode) || "FREE"] ?? SAAS_PLANS.FREE;

  if (params.resource === "apiAccess") {
    return plan.features.apiAccess
      ? { allowed: true }
      : { allowed: false, reason: "Akses API & Webhook hanya tersedia di paket PRO / ENTERPRISE." };
  }

  if (params.resource === "invoicesPerMonth" && plan.maxInvoicesPerMonth !== null) {
    const count = params.currentCount ?? 0;
    if (count >= plan.maxInvoicesPerMonth) {
      return {
        allowed: false,
        reason: `Batas ${plan.maxInvoicesPerMonth} invoice/bulan pada paket ${plan.name} telah tercapai.`,
      };
    }
  }

  if (params.resource === "members" && plan.maxMembers !== null) {
    const count = params.currentCount ?? 0;
    if (count >= plan.maxMembers) {
      return {
        allowed: false,
        reason: `Batas ${plan.maxMembers} anggota pada paket ${plan.name} telah tercapai.`,
      };
    }
  }

  return { allowed: true };
}
