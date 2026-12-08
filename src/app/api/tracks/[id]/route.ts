import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { tracks } from "@/db/schema";
import { isAuthorized } from "@/lib/api-auth";
import { r2, R2_BUCKET } from "@/lib/r2";

function isMissingR2Object(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;

  const candidate = error as {
    name?: unknown;
    Code?: unknown;
    code?: unknown;
    message?: unknown;
    statusCode?: unknown;
    $metadata?: { httpStatusCode?: unknown };
    $response?: { statusCode?: unknown };
  };

  const statusCodes = [
    candidate.$metadata?.httpStatusCode,
    candidate.$response?.statusCode,
    candidate.statusCode,
  ];
  const errorCodes = [candidate.name, candidate.Code, candidate.code];

  return (
    statusCodes.some((status) => status === 404 || status === "404") ||
    errorCodes.some((code) =>
      typeof code === "string" &&
      ["NoSuchKey", "NoSuchObject", "NotFound", "10007"].includes(code)
    ) ||
    (typeof candidate.message === "string" &&
      /(?:no such key|specified (?:object )?key does not exist)/i.test(candidate.message))
  );
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAuthorized(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const [track] = await db
      .select({ id: tracks.id, r2Key: tracks.r2Key })
      .from(tracks)
      .where(eq(tracks.id, id))
      .limit(1);

    if (!track) {
      return Response.json({ error: "Track not found" }, { status: 404 });
    }

    try {
      await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: track.r2Key }));
    } catch (error) {
      if (!isMissingR2Object(error)) throw error;
    }

    await db.delete(tracks).where(eq(tracks.id, id));

    return Response.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/tracks/[id] error:", error);
    return Response.json({ error: "Failed to delete track" }, { status: 500 });
  }
}