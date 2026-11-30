import "server-only";
import sanitize from "sanitize-html";

/**
 * Cuts rich-text HTML down to what the work log editor can produce, like
 * HtmlSanitizer in the Laravel app. Anything else (scripts, event handlers,
 * javascript: links, styles other than text alignment) is removed.
 *
 * Used twice: before saving, and again before showing. The second pass is the
 * one that matters, because staff could also write to the table directly
 * through the Supabase API and skip this app's save code.
 */
export function cleanHtml(html: string): string {
  return sanitize(html, {
    allowedTags: ["p", "br", "h1", "h2", "h3", "strong", "em", "s", "u", "mark", "ul", "ol", "li", "blockquote", "a"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      "*": ["style"],
    },
    allowedStyles: {
      "*": { "text-align": [/^(left|center|right|justify)$/] },
    },
    allowedSchemes: ["http", "https", "mailto"],
    // Links open in a new tab and cannot reach back into this page.
    transformTags: {
      a: sanitize.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
    },
  });
}

/** The text inside some HTML, to check an entry is not just empty tags. */
export function htmlToText(html: string): string {
  return sanitize(html, { allowedTags: [], allowedAttributes: {} }).trim();
}
