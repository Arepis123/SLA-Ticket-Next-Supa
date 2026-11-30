import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

/** A search box with a magnifying glass, like <flux:input icon="magnifying-glass">. */
export function SearchInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput type="search" {...props} />
    </InputGroup>
  );
}
