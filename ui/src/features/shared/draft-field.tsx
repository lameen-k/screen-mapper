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
  // Safari has one undo list for the whole page: Cmd+Z in one field goes on to change fields that were
  // left long ago. A new element after each edit keeps such old steps away from saved text.
  const [edits, setEdits] = useState(0);
  return {
    edits,
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: () => {
      if (draft === null) return;
      if (draft !== value) onSave(draft);
      setDraft(null);
      setEdits(edits + 1);
    },
    cancel: () => setDraft(null),
  };
}

export function DraftInput({ value, onSave, required, autoFocus, ...props }: Draft & Omit<ComponentProps<typeof Input>, "value">) {
  const { cancel, edits, ...draft } = useDraft({ value, onSave: (next) => (required && !next.trim() ? undefined : onSave(next.trim())) });
  return (
    <Input
      {...props}
      {...draft}
      key={edits}
      autoFocus={autoFocus && edits === 0}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key !== "Escape") return;
        event.stopPropagation();
        cancel();
      }}
    />
  );
}

export function DraftTextarea({ value, onSave, autoFocus, ...props }: Draft & Omit<ComponentProps<typeof Textarea>, "value">) {
  const { cancel, edits, ...draft } = useDraft({ value, onSave });
  return (
    <Textarea
      {...props}
      {...draft}
      key={edits}
      autoFocus={autoFocus && edits === 0}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        cancel();
      }}
    />
  );
}
