import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { createBusinessWithPreset } from "../src/server/modules/businesses/service";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_OWNER_EMAIL || "admin@kasku.local")
    .trim()
    .toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD || "Admin123!";
  const fullName = process.env.SEED_OWNER_NAME || "Admin Kasku";

  const passwordHash = await bcrypt.hash(password, 12);

  const owner = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      fullName,
      isPlatformAdmin: true,
      isActive: true,
    },
  });

  const existingMembership = await prisma.businessMember.findFirst({
    where: { userId: owner.id },
  });

  if (!existingMembership) {
    const business = await createBusinessWithPreset({
      userId: owner.id,
      name: "Usaha Saya",
      businessType: "SERVICE",
      email,
      openingCashName: "Kas Tunai",
      openingCashBalance: "0.00",
    });
    console.log(`Seeded default business: ${business.name} (${business.slug})`);
  } else {
    console.log(`Owner ${owner.email} already has a business workspace.`);
  }

  console.log(`Seed complete. Owner login: ${owner.email}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
