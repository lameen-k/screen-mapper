import type { ReactNode } from "react";
import { isDemo } from "./is-demo";

/** For controls that change something: `<Button {...appOnly}>`. The demo shows them, but they cannot be used there. */
export const appOnly = isDemo ? { disabled: true, title: "Only in the app", "data-app-only": "" } : {};

/** Fields that stay readable in the demo, but cannot be changed there. */
export function EditableInApp({ children }: { children: ReactNode }) {
  if (!isDemo) return children;
  return (
    <fieldset disabled className="min-w-0 [&_:disabled]:cursor-default [&_:disabled]:opacity-100">
      <p className="px-4 pt-4 text-xs text-muted-foreground">Only to read in this demo. In the app you can edit all of it.</p>
      {children}
    </fieldset>
  );
}
