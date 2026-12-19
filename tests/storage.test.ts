import { describe, expect, it } from "vitest";
import { detectFileType } from "@/lib/uploads";

function bytes(...values: number[]): Uint8Array {
  const out = new Uint8Array(16);
  values.forEach((value, index) => {
    out[index] = value;
  });
  return out;
}

describe("upload type detection", () => {
  it("detects a PDF by magic bytes", () => {
    expect(detectFileType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37))).toEqual({
      mime: "application/pdf",
      ext: "pdf",
    });
  });

  it("detects PNG and JPEG images", () => {
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.mime).toBe("image/png");
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0))?.mime).toBe("image/jpeg");
  });

  it("rejects an executable disguised with an image extension", () => {
    // MZ header: a Windows executable renamed to .pdf.
    expect(detectFileType(bytes(0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0))).toBeNull();
  });

  it("rejects HTML, SVG and ZIP archives", () => {
    expect(detectFileType(bytes(0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0, 0))).toBeNull();
    expect(detectFileType(bytes(0x3c, 0x73, 0x76, 0x67, 0, 0, 0, 0))).toBeNull();
    expect(detectFileType(bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0))).toBeNull();
  });

  it("rejects a truncated file", () => {
    expect(detectFileType(new Uint8Array([0x25, 0x50]))).toBeNull();
  });
});
