/**
 * Pure file-identity rules, kept free of Node/`server-only` imports so they can
 * be unit tested directly. Storage adapters consume these.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const SIGNATURES: Array<{ mime: string; ext: string; test: (bytes: Uint8Array) => boolean }> = [
  {
    mime: "application/pdf",
    ext: "pdf",
    test: (bytes) => bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46,
  },
  {
    mime: "image/png",
    ext: "png",
    test: (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47,
  },
  {
    mime: "image/jpeg",
    ext: "jpg",
    test: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
];

/**
 * Identity comes from the bytes, not the client-supplied name or MIME type, so a
 * renamed executable cannot masquerade as a certificate PDF.
 */
export function detectFileType(bytes: Uint8Array): { mime: string; ext: string } | null {
  for (const signature of SIGNATURES) {
    if (bytes.length >= 8 && signature.test(bytes)) {
      return { mime: signature.mime, ext: signature.ext };
    }
  }
  return null;
}
