"use client";

import { useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * A submit button that disables itself while its form's Server Action runs,
 * so a double-click cannot save twice. useFormStatus reads the state of the
 * <form> it sits in.
 */
export function SubmitButton({
  pendingText = "Saving…",
  children,
  ...props
}: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" data-icon="inline-start" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/**
 * A submit button that asks first, in a dialog (Flux's confirm modal). The
 * button only opens the dialog; "Confirm" there submits the button's form.
 */
export function ConfirmButton({
  title = "Are you sure?",
  message,
  confirmText,
  pendingText = "…",
  children,
  variant = "destructive",
  ...props
}: ComponentProps<typeof Button> & { title?: string; message: string; confirmText?: ReactNode; pendingText?: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const { pending } = useFormStatus();

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button ref={trigger} type="button" variant={variant} disabled={pending} {...props}>
          {pending ? pendingText : children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* The dialog is rendered outside the form, so submit it by reference. */}
          <AlertDialogAction variant="destructive" onClick={() => trigger.current?.form?.requestSubmit()}>
            {confirmText ?? children}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
