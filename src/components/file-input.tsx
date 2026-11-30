"use client";

import { useRef, useState } from "react";
import { CloudUpload, File as FileIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ACCEPTED_EXTENSIONS, formatBytes, MAX_FILE_BYTES, MAX_FILES } from "@/lib/attachment-rules";

/**
 * A drop zone like <flux:file-upload.dropzone>, backed by a real
 * <input type="file" multiple> stretched over it, so clicking and dropping
 * both go straight to the browser's own file input and the files submit with
 * the form. Picked files are listed below and can be removed one by one.
 *
 * It warns about too many or too large files straight away. The server checks
 * everything again (including what the files really contain); this is only a
 * convenience.
 */
export function FileInput({
  name = "files",
  label = "Screenshots or files",
  heading = "Drop files here or click to browse",
  error,
}: {
  name?: string;
  label?: string | null;
  heading?: string;
  error?: string[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);

  const tooMany = picked.length > MAX_FILES;
  const tooLarge = picked.some((file) => file.size > MAX_FILE_BYTES);

  // An <input type="file"> cannot drop one file from its list, so build a new
  // list without it and hand that to the input.
  const remove = (index: number) => {
    const remaining = new DataTransfer();
    picked.forEach((file, i) => i !== index && remaining.items.add(file));
    if (input.current) input.current.files = remaining.files;
    setPicked(Array.from(remaining.files));
  };

  return (
    <div className="flex flex-col gap-3 text-sm">
      {label && (
        <span className="flex items-center gap-2 font-medium">
          {label}
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">Optional</span>
        </span>
      )}

      <div
        className={cn(
          "relative flex items-center gap-3 rounded-lg border border-dashed px-4 py-3 transition-colors hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          dragging && "border-ring bg-muted/50",
          error && "border-destructive",
        )}
      >
        <CloudUpload className="size-5 shrink-0 text-muted-foreground" />
        <div>
          <div className="font-medium">{heading}</div>
          <div className="text-muted-foreground">
            Up to {MAX_FILES} files, max 10 MB each. Images, PDF, text, CSV, Office documents, ZIP or video.
          </div>
        </div>
        <input
          ref={input}
          type="file"
          name={name}
          multiple
          accept={ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(",")}
          onChange={(event) => setPicked(Array.from(event.target.files ?? []))}
          onDragEnter={() => setDragging(true)}
          onDragLeave={() => setDragging(false)}
          onDrop={() => setDragging(false)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label={label ?? heading}
        />
      </div>

      {picked.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {picked.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${index}`}
              className={cn(
                "flex items-center gap-3 rounded-lg border bg-card px-3 py-2",
                file.size > MAX_FILE_BYTES && "border-destructive text-destructive",
              )}
            >
              <FileIcon className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{file.name}</div>
                <div className="text-xs text-muted-foreground">{formatBytes(file.size)}</div>
              </div>
              <Button type="button" variant="ghost" size="icon-xs" onClick={() => remove(index)} aria-label={`Remove ${file.name}`}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {tooMany && <span className="text-destructive">Pick at most {MAX_FILES} files.</span>}
      {tooLarge && <span className="text-destructive">Files over 10 MB will be refused.</span>}
      {error && <span className="text-destructive">{error[0]}</span>}
    </div>
  );
}
