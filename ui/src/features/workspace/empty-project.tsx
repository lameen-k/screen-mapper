import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConnectInstructions } from "../connect/connect-agent";
import { AddScreenDialog } from "./add-screen-dialog";

export function EmptyProject() {
  const [adding, setAdding] = useState(false);
  return (
    <div className="grid h-full place-items-center overflow-y-auto p-6">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6">
        <h1 className="text-base font-semibold">No screens yet</h1>
        <p className="mt-1 mb-5 text-muted-foreground">
          Let a coding agent map the app from its code, or add the screens yourself.
        </p>
        <ConnectInstructions />
        <Button variant="outline" size="sm" className="mt-5" onClick={() => setAdding(true)}>
          <Plus /> Add a screen by hand
        </Button>
      </div>
      <AddScreenDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
