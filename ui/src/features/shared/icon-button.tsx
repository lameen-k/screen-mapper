import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props extends ComponentProps<typeof Button> {
  label: string;
  /** Shown after the label, such as a keyboard shortcut. */
  hint?: ReactNode;
  /** Shown in place of the hint. */
  title?: string;
}

/** Button with only an icon. The label is both its name for screen readers and its tooltip. */
export function IconButton({ label, hint, title, variant = "ghost", size = "icon-sm", ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button aria-label={label} variant={variant} size={size} {...props} />
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {(title ?? hint) && <span className="ml-1.5 opacity-60">{title ?? hint}</span>}
      </TooltipContent>
    </Tooltip>
  );
}
