import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { detectFileType, MAX_UPLOAD_BYTES } from "@/lib/uploads";

export { detectFileType };

function uploadRoot(): string {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
}

export async function savePrivateFile(input: {
  scope: "certificates" | "recordings";
  ownerId: string;
  bytes: Uint8Array;
}): Promise<{ storagePath: string; checksum: string; mimeType: string }> {
  if (input.bytes.byteLength === 0) throw new Error("File is empty");
  if (input.bytes.byteLength > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 10 MB limit");

  const detected = detectFileType(input.bytes);
  if (!detected) throw new Error("Only PDF, PNG or JPEG files are accepted");

  const relative = path.posix.join(input.scope, input.ownerId, `${randomUUID()}.${detected.ext}`);
  const absolute = path.resolve(uploadRoot(), relative);
  if (!absolute.startsWith(uploadRoot())) throw new Error("Invalid storage path");

  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, input.bytes, { mode: 0o600 });

  return {
    storagePath: relative,
    checksum: createHash("sha256").update(input.bytes).digest("hex"),
    mimeType: detected.mime,
  };
}

export async function readPrivateFile(relative: string): Promise<Uint8Array> {
  const absolute = path.resolve(uploadRoot(), relative);
  if (!absolute.startsWith(uploadRoot())) throw new Error("Invalid storage path");
  return readFile(absolute);
}

export async function deletePrivateFile(relative: string): Promise<void> {
  const absolute = path.resolve(uploadRoot(), relative);
  if (!absolute.startsWith(uploadRoot())) return;
  await unlink(absolute).catch(() => undefined);
}
