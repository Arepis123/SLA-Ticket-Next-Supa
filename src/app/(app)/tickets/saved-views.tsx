"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Bookmark, BookmarkPlus, X } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { emptyFormState } from "@/lib/forms";
import { activeFilters, sameFilters, ticketsHref, type ViewFilters } from "@/lib/ticket-filters";
import { cn } from "@/lib/utils";
import { deleteView, saveView } from "./actions";

export type SavedView = { id: number; name: string; filters: ViewFilters };

/**
 * Saved views above the ticket list: one click back to a set of filters, plus
 * "Save view" once the list is filtered and no saved view matches it yet.
 */
export function SavedViews({ views, current, summary }: { views: SavedView[]; current: ViewFilters; summary: string[] }) {
  const [state, formAction] = useActionState(saveView, emptyFormState);
  const [saving, setSaving] = useState(false);

  const filtered = Object.keys(activeFilters(current)).length > 0;
  const matching = views.find((view) => sameFilters(view.filters, current));
  // Close the form again once a save worked (savedAt changes on every success).
  const [savedAt, setSavedAt] = useState(state.savedAt);
  if (state.savedAt !== savedAt) {
    setSavedAt(state.savedAt);
    setSaving(false);
  }

  if (!views.length && !filtered) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {views.map((view) => (
          <span
            key={view.id}
            className={cn(
              "inline-flex h-7 items-center rounded-full border pl-3 text-sm",
              view === matching ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted",
            )}
          >
            <Link href={ticketsHref(view.filters)} className="flex items-center gap-1.5" aria-current={view === matching ? "page" : undefined}>
              <Bookmark className="size-3.5" />
              {view.name}
            </Link>
            <form action={deleteView.bind(null, view.id)}>
              <button type="submit" className="ml-1 flex size-7 items-center justify-center rounded-full opacity-60 hover:opacity-100" aria-label={`Delete view ${view.name}`}>
                <X className="size-3.5" />
              </button>
            </form>
          </span>
        ))}

        {filtered && !matching && !saving && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setSaving(true)}>
            <BookmarkPlus data-icon="inline-start" /> Save view
          </Button>
        )}
        {state.success && !saving && <span className="text-sm text-green-700 dark:text-green-400">{state.success}</span>}
      </div>

      {saving && (
        <form action={formAction} className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 sm:max-w-xl">
          <p className="text-sm text-muted-foreground">Saves: {summary.join(" · ")}</p>
          <input type="hidden" name="filters" value={JSON.stringify(activeFilters(current))} />
          <div className="flex flex-wrap items-start gap-2">
            <Input
              name="name"
              maxLength={60}
              required
              autoFocus
              defaultValue={state.values.name}
              placeholder="Name, e.g. Critical and unassigned"
              aria-label="View name"
              aria-invalid={Boolean(state.errors.name)}
              className="min-w-0 flex-1 bg-background"
            />
            <SubmitButton size="sm" pendingText="Saving…">
              Save
            </SubmitButton>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSaving(false)}>
              Cancel
            </Button>
          </div>
          {(state.errors.name ?? (state.message ? [state.message] : undefined))?.map((error) => (
            <span key={error} role="alert" className="text-sm text-destructive">
              {error}
            </span>
          ))}
        </form>
      )}
    </div>
  );
}
