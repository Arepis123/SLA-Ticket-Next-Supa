"use client";

import type { ComponentProps } from "react";

/**
 * A GET form for list filters that re-submits as soon as a dropdown changes,
 * like Flux's wire:model.live selects. Without JavaScript it is still a plain
 * form with a submit button, so filtering keeps working.
 */
export function FilterForm(props: ComponentProps<"form">) {
  return (
    <form
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) {
          event.currentTarget.requestSubmit();
        }
      }}
      {...props}
    />
  );
}
