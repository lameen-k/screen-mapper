import { type ComponentProps, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Draft {
  value: string;
  onSave: (value: string) => void;
}

/**
 * Text that is saved when you leave the field. What you are typing is kept
 * when the value changes elsewhere in the meantime.
 */
function useDraft({ value, onSave }: Draft) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: () => {
      if (draft !== null && draft !== value) onSave(draft);
      setDraft(null);
    },
    cancel: () => setDraft(null),
  };
}

export function DraftInput({ value, onSave, required, ...props }: Draft & Omit<ComponentProps<typeof Input>, "value">) {
  const { cancel, ...draft } = useDraft({ value, onSave: (next) => (required && !next.trim() ? undefined : onSave(next.trim())) });
  return (
    <Input
      {...props}
      {...draft}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key !== "Escape") return;
        event.stopPropagation();
        cancel();
      }}
    />
  );
}

export function DraftTextarea({ value, onSave, ...props }: Draft & Omit<ComponentProps<typeof Textarea>, "value">) {
  const { cancel, ...draft } = useDraft({ value, onSave });
  return (
    <Textarea
      {...props}
      {...draft}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        cancel();
      }}
    />
  );
}
