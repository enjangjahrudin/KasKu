import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  BASE_COA_ACCOUNTS,
  BASE_TAX_SEEDS,
  BUSINESS_PRESETS,
  type BusinessTypeCode,
} from "@/shared/constants/presets";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import { dec, toMoneyString } from "../../lib/money";
import { postJournalEntry } from "../accounting/engine";

function slugifyBusinessName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "usaha"}-${suffix}`;
}

export interface CreateBusinessWithPresetInput {
  userId: string;
  name: string;
  businessType: BusinessTypeCode;
  phone?: string;
  email?: string;
  address?: string;
  brandColor?: string;
  openingCashName?: string;
  openingCashBalance?: string | number;
  openingBankName?: string;
  openingBankAccountNumber?: string;
  openingBankAccountHolder?: string;
  openingBankBalance?: string | number;
}

export async function createBusinessWithPreset(
  input: CreateBusinessWithPresetInput
) {
  const preset = BUSINESS_PRESETS[input.businessType];
  const slug = slugifyBusinessName(input.name);
  const today = new Date();
  const dateOnly = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  return prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: {
        name: input.name,
        slug,
        businessType: input.businessType,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        brandColor: input.brandColor || "#0F766E",
        currency: "IDR",
        timezone: "Asia/Jakarta",
        enabledModulesJson: preset.enabledModules as unknown as Prisma.InputJsonValue,
        settingsJson: {
          defaultPaymentTermsDays: 14,
          invoiceFooterNote: "Terima kasih atas kerja sama dan kepercayaan Anda.",
          invoiceNumberPattern: "INV/{YYYY}/{MM}/{SEQ:4}",
          quotationNumberPattern: "QTN/{YYYY}/{MM}/{SEQ:4}",
        } as Prisma.InputJsonValue,
      },
    });

    await tx.businessMember.create({
      data: {
        businessId: business.id,
        userId: input.userId,
        role: "OWNER",
        status: "ACTIVE",
      },
    });

    // Seed Chart of Accounts (Base + override & tambahan per preset)
    const accountSpecs = [
      ...BASE_COA_ACCOUNTS.map((acc) => ({
        ...acc,
        name: preset.accountOverrides[acc.code] ?? acc.name,
      })),
      ...preset.extraAccounts,
    ];

    const accountByCode = new Map<string, string>();
    const accountBySystemKey = new Map<string, string>();

    for (const spec of accountSpecs) {
      const created = await tx.account.create({
        data: {
          businessId: business.id,
          code: spec.code,
          name: spec.name,
          category: spec.category,
          subCategory: spec.subCategory ?? null,
          normalBalance: spec.normalBalance,
          isSystem: spec.isSystem ?? false,
          systemKey: spec.systemKey ?? null,
          isActive: true,
        },
      });
      accountByCode.set(spec.code, created.id);
      if (spec.systemKey) {
        accountBySystemKey.set(spec.systemKey, created.id);
      }
    }

    // Seed tarif pajak default + tambahan preset
    const taxSpecs = [...BASE_TAX_SEEDS, ...preset.extraTaxes];
    for (const tax of taxSpecs) {
      const salesAccountId = accountBySystemKey.get(tax.salesSystemKey);
      const purchaseAccountId = accountBySystemKey.get(tax.purchaseSystemKey);
      if (!salesAccountId || !purchaseAccountId) continue;

      await tx.taxRate.create({
        data: {
          businessId: business.id,
          name: tax.name,
          rate: tax.rate,
          taxType: tax.taxType,
          salesAccountId,
          purchaseAccountId,
          isDefault: tax.isDefault ?? false,
          isActive: true,
        },
      });
    }

    const equityOpeningAccountId = accountBySystemKey.get("EQUITY_OPENING")!;

    // Seed dompet Kas Tunai default
    const cashAccountId = accountByCode.get("1101")!;
    const cashOpeningDec = dec(input.openingCashBalance ?? 0);
    const cashWallet = await tx.financialAccount.create({
      data: {
        businessId: business.id,
        accountId: cashAccountId,
        walletType: "CASH",
        name: input.openingCashName?.trim() || "Kas Tunai",
        openingBalance: toMoneyString(cashOpeningDec),
        openingBalanceDate: cashOpeningDec.greaterThan(0) ? dateOnly : null,
        showOnInvoice: false,
        isActive: true,
      },
    });

    if (cashOpeningDec.greaterThan(0)) {
      await postJournalEntry(tx, {
        businessId: business.id,
        entryDate: dateOnly,
        referenceType: "OPENING_BALANCE",
        referenceId: cashWallet.id,
        memo: `Saldo awal ${cashWallet.name}`,
        createdBy: input.userId,
        lines: [
          {
            accountId: cashAccountId,
            debit: toMoneyString(cashOpeningDec),
            description: `Saldo awal ${cashWallet.name}`,
          },
          {
            accountId: equityOpeningAccountId,
            credit: toMoneyString(cashOpeningDec),
            description: `Ekuitas saldo awal ${cashWallet.name}`,
          },
        ],
      });
    }

    // Seed rekening Bank Operasional default
    const bankAccountId = accountByCode.get("1102")!;
    const bankOpeningDec = dec(input.openingBankBalance ?? 0);
    const hasBankInfo = Boolean(
      input.openingBankName?.trim() ||
        input.openingBankAccountNumber?.trim() ||
        bankOpeningDec.greaterThan(0)
    );
    const bankWalletName = input.openingBankName?.trim()
      ? `${input.openingBankName.trim()}`
      : "Bank Operasional";

    const bankWallet = await tx.financialAccount.create({
      data: {
        businessId: business.id,
        accountId: bankAccountId,
        walletType: "BANK",
        name: bankWalletName,
        bankName: input.openingBankName?.trim() || null,
        accountNumber: input.openingBankAccountNumber?.trim() || null,
        accountHolder: input.openingBankAccountHolder?.trim() || input.name,
        openingBalance: toMoneyString(bankOpeningDec),
        openingBalanceDate: bankOpeningDec.greaterThan(0) ? dateOnly : null,
        showOnInvoice: hasBankInfo,
        isActive: true,
      },
    });

    if (bankOpeningDec.greaterThan(0)) {
      await postJournalEntry(tx, {
        businessId: business.id,
        entryDate: dateOnly,
        referenceType: "OPENING_BALANCE",
        referenceId: bankWallet.id,
        memo: `Saldo awal ${bankWallet.name}`,
        createdBy: input.userId,
        lines: [
          {
            accountId: bankAccountId,
            debit: toMoneyString(bankOpeningDec),
            description: `Saldo awal ${bankWallet.name}`,
          },
          {
            accountId: equityOpeningAccountId,
            credit: toMoneyString(bankOpeningDec),
            description: `Ekuitas saldo awal ${bankWallet.name}`,
          },
        ],
      });
    }

    await writeAuditLog(tx, {
      businessId: business.id,
      userId: input.userId,
      action: "BUSINESS_CREATED",
      entityType: "Business",
      entityId: business.id,
      after: {
        name: business.name,
        businessType: business.businessType,
        slug: business.slug,
      },
    });

    return business;
  });
}
