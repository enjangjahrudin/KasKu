import { notFound } from "next/navigation";
import { prisma } from "@/server/db";
import { MockCheckoutClient } from "./MockCheckoutClient";

export const dynamic = "force-dynamic";

export default async function MockCheckoutPage({
  params,
}: {
  params: Promise<{ externalId: string }>;
}) {
  const { externalId } = await params;

  const gwTx = await prisma.paymentGatewayTransaction.findUnique({
    where: {
      provider_externalId: {
        provider: "MOCK",
        externalId,
      },
    },
    include: {
      invoice: { select: { invoiceNo: true, publicToken: true } },
      business: { select: { name: true } },
    },
  });

  if (!gwTx) notFound();

  return (
    <MockCheckoutClient
      externalId={gwTx.externalId}
      invoiceNo={gwTx.invoice.invoiceNo}
      businessName={gwTx.business.name}
      amount={gwTx.amount.toString()}
      returnUrl={`/p/inv/${gwTx.invoice.publicToken}`}
      alreadyPaid={gwTx.status === "PAID"}
    />
  );
}
