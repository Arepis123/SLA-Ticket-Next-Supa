/*
 * Attachment rules shared by the server (checking uploads) and the browser
 * (the file picker), so the two can never disagree.
 */

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * What may be attached, by extension: the MIME type to store, and what the
 * file's actual bytes must look like. Trusting the name alone would let a
 * renamed .exe through. "text" files have no signature, so they must NOT
 * look like any known binary format.
 */
export const ALLOWED_FILES: Record<string, { mime: string; contents: string[] | "text" }> = {
  jpg: { mime: "image/jpeg", contents: ["jpg"] },
  jpeg: { mime: "image/jpeg", contents: ["jpg"] },
  png: { mime: "image/png", contents: ["png"] },
  gif: { mime: "image/gif", contents: ["gif"] },
  webp: { mime: "image/webp", contents: ["webp"] },
  pdf: { mime: "application/pdf", contents: ["pdf"] },
  txt: { mime: "text/plain", contents: "text" },
  log: { mime: "text/plain", contents: "text" },
  csv: { mime: "text/csv", contents: "text" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", contents: ["xlsx"] },
  xls: { mime: "application/vnd.ms-excel", contents: ["xls", "cfb"] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", contents: ["docx"] },
  doc: { mime: "application/msword", contents: ["doc", "cfb"] },
  zip: { mime: "application/zip", contents: ["zip"] },
  mp4: { mime: "video/mp4", contents: ["mp4", "m4v"] },
  mov: { mime: "video/quicktime", contents: ["mov"] },
};

export const ACCEPTED_EXTENSIONS = Object.keys(ALLOWED_FILES);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
