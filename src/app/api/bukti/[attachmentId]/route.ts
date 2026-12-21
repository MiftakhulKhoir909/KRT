import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth";

import { getDb } from "@/db";
import { cashTransactions, transactionAttachments } from "@/db/schema";
import { authOptions } from "@/features/auth/options";
import { hasPermission } from "@/features/auth/roles";
import { canPubliclyAccessAttachment } from "@/features/finance/logic";
import { downloadPrivateObject } from "@/features/finance/storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function notFound(): Response {
  return new Response("Bukti tidak ditemukan.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> },
): Promise<Response> {
  const { attachmentId } = await context.params;
  if (!UUID_PATTERN.test(attachmentId)) return notFound();

  const [attachment] = await getDb()
    .select({
      fileName: transactionAttachments.fileName,
      contentType: transactionAttachments.contentType,
      storageKey: transactionAttachments.storageKey,
      transactionIsPublic: cashTransactions.isPublic,
      transactionVoidedAt: cashTransactions.voidedAt,
    })
    .from(transactionAttachments)
    .innerJoin(
      cashTransactions,
      eq(transactionAttachments.transactionId, cashTransactions.id),
    )
    .where(eq(transactionAttachments.id, attachmentId))
    .limit(1);

  if (!attachment) return notFound();

  const publicAccess = canPubliclyAccessAttachment({
    isPublic: attachment.transactionIsPublic,
    voidedAt: attachment.transactionVoidedAt,
  });

  if (!publicAccess) {
    const session = await getServerSession(authOptions);
    const roles = session?.user?.roles ?? [];
    if (!session?.user?.id || !hasPermission(roles, "finance:view")) {
      return notFound();
    }
  }

  try {
    const object = await downloadPrivateObject(attachment.storageKey);
    if (!object) return notFound();

    const asciiName =
      attachment.fileName
        .replace(/[^\x20-\x7e]/g, "_")
        .replace(/["\\]/g, "_")
        .slice(0, 150) || "bukti";

    return new Response(Buffer.from(object.body), {
      status: 200,
      headers: {
        "Content-Type": object.contentType ?? attachment.contentType,
        "Content-Length": String(object.body.length),
        "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "Gagal membaca bukti transaksi:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    return new Response("Bukti sedang tidak dapat diakses.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
