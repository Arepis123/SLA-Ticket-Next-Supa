import { CircleCheck, CirclePause, CircleX, Clock, Flag, TriangleAlert, type LucideIcon } from "lucide-react";
import { ColorBadge } from "@/components/app-ui";
import { isSlaState, SLA_COLORS, SLA_LABELS, type SlaState } from "@/lib/sla";
import { PRIORITY_COLORS, PRIORITY_LABELS, STATUS_COLORS, STATUS_LABELS, type TicketPriority, type TicketStatus } from "@/lib/tickets";

/** Same icons as SlaState::icon() in the Laravel app. */
const SLA_ICONS: Record<SlaState, LucideIcon> = {
  on_track: Clock,
  at_risk: TriangleAlert,
  breached: CircleX,
  paused: CirclePause,
  met: CircleCheck,
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <ColorBadge color={STATUS_COLORS[status]}>{STATUS_LABELS[status]}</ColorBadge>;
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <ColorBadge color={PRIORITY_COLORS[priority]} icon={Flag}>
      {PRIORITY_LABELS[priority]}
    </ColorBadge>
  );
}

/** The SLA state from the database's sla_state computed field. */
export function SlaBadge({ state, prefix }: { state: string | null; prefix?: string }) {
  if (!isSlaState(state)) {
    return null;
  }

  return (
    <ColorBadge color={SLA_COLORS[state]} icon={SLA_ICONS[state]}>
      {prefix}
      {SLA_LABELS[state]}
    </ColorBadge>
  );
}
