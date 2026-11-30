import "server-only";
import { fileTypeFromBuffer } from "file-type";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALLOWED_FILES, MAX_FILE_BYTES, MAX_FILES } from "@/lib/attachment-rules";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

type CheckedFile = { file: File; extension: string; mime: string };

/** The files picked in a form's <input type="file" name={field} multiple>. */
export function filesFrom(formData: FormData, field = "files"): File[] {
  // An empty file input still submits one nameless, empty "file".
  return formData.getAll(field).filter((value): value is File => value instanceof File && value.size > 0);
}

/**
 * Checks count, size and type. Returns the files ready to store, or the
 * message to show, like Laravel's 'max:5' and 'mimes:...' rules.
 */
export async function checkFiles(files: File[]): Promise<{ files: CheckedFile[] } | { error: string }> {
  if (files.length > MAX_FILES) {
    return { error: `Attach at most ${MAX_FILES} files at a time.` };
  }

  const checked: CheckedFile[] = [];

  for (const file of files) {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const rule = ALLOWED_FILES[extension];

    if (!rule) {
      return { error: `${file.name}: this type of file is not allowed.` };
    }
    if (file.size > MAX_FILE_BYTES) {
      return { error: `${file.name} is larger than 10 MB.` };
    }

    // 4 KB is plenty for every signature we check.
    const detected = await fileTypeFromBuffer(new Uint8Array(await file.slice(0, 4100).arrayBuffer()));
    const matches = rule.contents === "text" ? detected === undefined : detected !== undefined && rule.contents.includes(detected.ext);

    if (!matches) {
      return { error: `${file.name} does not look like a real .${extension} file.` };
    }

    checked.push({ file, extension, mime: rule.mime });
  }

  return { files: checked };
}

/**
 * Uploads checked files to Storage and records them. Runs as the logged-in
 * user, so the storage and ticket_attachments policies decide whether they
 * may attach here. Returns how many failed.
 */
export async function storeFiles(
  supabase: SupabaseClient<Database>,
  target: { ticketId: number; commentId?: number; workLogId?: number },
  files: CheckedFile[],
): Promise<number> {
  let failed = 0;

  for (const { file, extension, mime } of files) {
    // A random name in the bucket; the friendly name lives in the database.
    const path = `tickets/${target.ticketId}/${crypto.randomUUID()}.${extension}`;

    // Re-wrapped with the type decided above: given a File, Supabase sends the
    // type the browser guessed (often empty, or text/x-log for a .log), and
    // ignores the contentType option.
    const body = new Blob([await file.arrayBuffer()], { type: mime });
    const upload = await supabase.storage.from("attachments").upload(path, body, { contentType: mime });

    if (upload.error) {
      failed++;
      continue;
    }

    const { error } = await supabase.from("ticket_attachments").insert({
      ticket_id: target.ticketId,
      comment_id: target.commentId ?? null,
      work_log_id: target.workLogId ?? null,
      path,
      extension,
      mime_type: mime,
      size: file.size,
    } as Database["public"]["Tables"]["ticket_attachments"]["Insert"]);

    if (error) {
      // Do not leave a file behind that nothing points to. Users have no
      // delete rights in Storage, so the cleanup uses the secret key.
      await createAdminClient().storage.from("attachments").remove([path]);
      failed++;
    }
  }

  return failed;
}
