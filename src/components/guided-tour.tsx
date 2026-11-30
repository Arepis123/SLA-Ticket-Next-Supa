"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { completeTour } from "@/app/(app)/tour-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type TourName = "dashboard" | "tickets" | "report-bug";

export type TourStep = {
  title: string;
  body: string;
  /** data-tour name(s) to highlight; the first one on screen wins. None: the card sits in the middle. */
  target?: string | string[];
  side?: "bottom" | "top" | "right" | "left";
};

type Box = { top: number; left: number; width: number; height: number };

const MARGIN = 16;
const PAD = 6;

/** The first element named in the step that is actually on screen (not hidden, not a closed phone sidebar). */
function targetOf(step: TourStep): HTMLElement | null {
  const names = step.target === undefined ? [] : [step.target].flat();
  for (const name of names) {
    const element = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    const rect = element?.getBoundingClientRect();
    if (element && rect && rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth) {
      return element;
    }
  }
  return null;
}

/**
 * A guided tour over the current page, like the Laravel <x-tour>: each step
 * darkens the page, highlights one element and explains it in a card beside
 * it. Finishing or skipping records the tour so it is not offered again;
 * "?tour=1" (from the User Manual) replays it.
 */
export function GuidedTour({ tour, steps, onEnd }: { tour: TourName; steps: TourStep[]; onEnd?: () => void }) {
  const [open, setOpen] = useState(true);
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<Box | null>(null);
  const [card, setCard] = useState({ top: 0, left: 0 });
  const [ready, setReady] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const step = steps[index];
  const last = index === steps.length - 1;

  const place = useCallback(() => {
    const element = targetOf(step);
    const box = cardRef.current;
    if (!box) return;

    const { offsetWidth: width, offsetHeight: height } = box;
    const { innerWidth: vw, innerHeight: vh } = window;
    const clamp = (value: number, room: number) => Math.max(MARGIN, Math.min(value, room - MARGIN));

    if (!element) {
      setSpot(null);
      setCard({ top: (vh - height) / 2, left: (vw - width) / 2 });
      return;
    }

    const rect = element.getBoundingClientRect();
    const gap = PAD + 12;
    setSpot({ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 });

    // Beside a tall element, line up with the middle of the part on screen.
    const middle = (Math.max(rect.top, 0) + Math.min(rect.bottom, vh) - height) / 2;
    const sides = {
      bottom: { top: rect.bottom + gap, left: rect.left, fits: rect.bottom + gap + height <= vh - MARGIN },
      top: { top: rect.top - gap - height, left: rect.left, fits: rect.top - gap - height >= MARGIN },
      right: { top: middle, left: rect.right + gap, fits: rect.right + gap + width <= vw - MARGIN },
      left: { top: middle, left: rect.left - gap - width, fits: rect.left - gap - width >= MARGIN },
    };
    // Where nothing fits, stay on the side the step asked for and overlap only as far as the screen forces.
    const preferred = step.side ?? "bottom";
    const side = [preferred, "bottom", "top", "right"].map((name) => sides[name as keyof typeof sides]).find((option) => option.fits) ?? sides[preferred];

    setCard({ top: clamp(side.top, vh - height), left: clamp(side.left, vw - width) });
  }, [step]);

  // Each step: bring its element into view, then position the highlight and
  // card on the next frame. The card stays hidden until it is first placed,
  // so it never flies in from the corner; later steps animate.
  useLayoutEffect(() => {
    if (!open) return;
    targetOf(step)?.scrollIntoView({ block: "center", behavior: "smooth" });
    nextRef.current?.focus();
    let second = 0;
    const first = requestAnimationFrame(() => {
      place();
      second = requestAnimationFrame(() => setReady(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [open, step, place]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  const finish = useCallback(() => {
    setOpen(false);
    void completeTour(tour);
    onEnd?.();

    // Drop ?tour=1 so a reload does not replay it.
    if (searchParams.has("tour")) {
      const params = new URLSearchParams(searchParams);
      params.delete("tour");
      router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
    }
  }, [tour, onEnd, searchParams, pathname, router]);

  const next = useCallback(() => (last ? finish() : setIndex((value) => value + 1)), [last, finish]);
  const back = useCallback(() => setIndex((value) => Math.max(0, value - 1)), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      else if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, next, back]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
      {/* Catches clicks so the page cannot be used mid-tour, and darkens it when nothing is highlighted. */}
      <div className={cn("absolute inset-0 transition-colors", spot ? "bg-transparent" : "bg-black/60")} />
      {/* The highlight: a clear box whose huge shadow darkens the rest of the screen. */}
      {spot && (
        <div
          className={cn("pointer-events-none absolute rounded-lg shadow-[0_0_0_9999px_rgb(0_0_0/0.6)] ring-2 ring-white/80", ready && "transition-all duration-300")}
          style={spot}
        />
      )}
      <div ref={cardRef} className={cn("absolute w-[min(22rem,calc(100vw-2rem))]", ready ? "transition-all duration-300" : "invisible")} style={card}>
        <Card className="shadow-xl">
          <CardContent className="flex flex-col gap-3">
            <div className="flex gap-1" aria-hidden>
              {steps.map((_, i) => (
                <span key={i} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/30")} />
              ))}
            </div>
            <div>
              <h2 id="tour-title" className="text-base font-semibold">
                {step.title}
              </h2>
              <p id="tour-body" className="mt-1 text-sm text-muted-foreground">
                {step.body}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!last && (
                // type="button" everywhere: the tour can sit inside a form (Report a Bug), where a plain button would submit it.
                <Button type="button" size="sm" variant="ghost" onClick={finish}>
                  Skip tour
                </Button>
              )}
              <span className="flex-1" />
              {index > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={back}>
                  Back
                </Button>
              )}
              <Button type="button" size="sm" ref={nextRef} onClick={next}>
                {last ? "Finish" : "Next"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
