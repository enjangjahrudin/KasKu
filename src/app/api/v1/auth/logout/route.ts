import { clearAuthCookies } from "@/server/lib/auth";
import { okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function POST() {
  await clearAuthCookies();
  return okResponse({ loggedOut: true });
}
