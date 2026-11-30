import { ExternalLink } from "lucide-react";
import { formatBytes } from "@/lib/attachment-rules";

export type Attachment = {
  id: number;
  display_name: string;
  mime_type: string;
  size: number;
};

/** A message's files as <flux:file-item> cards: a thumbnail for images, the extension otherwise. */
export function AttachmentList({ reference, attachments }: { reference: string; attachments: Attachment[] }) {
  if (!attachments.length) {
    return null;
  }

  const url = (attachment: Attachment) => `/tickets/${reference}/files/${attachment.id}/${attachment.display_name}`;

  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <a
            href={url(attachment)}
            target="_blank"
            rel="noopener"
            className="group flex items-center gap-3 rounded-lg border bg-card p-2 pr-3 text-sm transition-colors hover:bg-muted/50"
          >
            {attachment.mime_type.startsWith("image/") ? (
              // A plain <img>: the file comes from our own route with the
              // user's cookies, which next/image's optimiser would not send.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url(attachment)} alt="" className="size-10 shrink-0 rounded-md object-cover" loading="lazy" />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-[10px] text-muted-foreground uppercase">
                {attachment.display_name.split(".").pop()}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{attachment.display_name}</span>
              <span className="text-xs text-muted-foreground">{formatBytes(attachment.size)}</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}
