import { ImageOff } from "lucide-react";
import type { ScreenState, Shot } from "@/api/types";
import { cn } from "@/lib/utils";
import { shotUrl } from "@/logic/shots";

interface Props {
  states: ScreenState[];
  current: string;
  shotOf: (state: string) => Shot | undefined;
  onSelect: (state: string) => void;
  className?: string;
}

/** What happens inside a screen, as small screenshots to pick from. */
export function StateList({ states, current, shotOf, onSelect, className }: Props) {
  return (
    <div role="group" aria-label="States" className={cn("grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-1", className)}>
      {states.map(({ key, title, trigger }) => {
        const shot = shotOf(key);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={key === current}
            title={trigger ? `${title}: ${trigger}` : title}
            onClick={() => onSelect(key)}
            className="group min-w-0 rounded-md p-1 text-[11px] text-muted-foreground hover:bg-accent aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-foreground"
          >
            <span className="mb-1 grid aspect-[3/4] place-items-center overflow-hidden rounded border bg-muted group-aria-pressed:ring-2 group-aria-pressed:ring-primary">
              {shot ? (
                <img src={shotUrl(shot, "thumb")} alt="" draggable={false} loading="lazy" className="size-full object-cover object-top" />
              ) : (
                <ImageOff className="size-3.5" strokeWidth={1.5} aria-label="No screenshot" />
              )}
            </span>
            <span className="block truncate">{title}</span>
          </button>
        );
      })}
    </div>
  );
}
