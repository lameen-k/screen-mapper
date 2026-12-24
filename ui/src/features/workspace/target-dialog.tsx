import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { FormFactor, Platform, Target } from "@/api/types";
import { Input } from "@/components/ui/input";
import { formFactors, platforms } from "@/lib/labels";
import { Field, FormDialog } from "../shared/form-dialog";
import { OptionSelect } from "../shared/option-select";
import { useWorkspace } from "./workspace-context";

const usualSizes: Record<FormFactor, [number, number]> = {
  phone: [393, 852],
  foldable: [673, 841],
  tablet: [820, 1180],
  desktop: [1440, 900],
  watch: [198, 242],
  other: [800, 600],
};

/** Adds a target, or edits the one given. */
export function TargetDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const { project, setTarget } = useWorkspace();
  const [name, setName] = useState(target?.name ?? "");
  const [platform, setPlatform] = useState<Platform>(target?.platform ?? "ios");
  const [formFactor, setFormFactor] = useState<FormFactor>(target?.formFactor ?? "phone");
  const [width, setWidth] = useState(String(target?.width ?? usualSizes.phone[0]));
  const [height, setHeight] = useState(String(target?.height ?? usualSizes.phone[1]));
  const valid = name.trim() !== "" && Number(width) > 0 && Number(height) > 0;

  const save = useChange(() => {
    const input = { name: name.trim(), platform, formFactor, width: Number(width), height: Number(height) };
    return target ? api.updateTarget(target.id, input) : api.createTarget(project, input);
  });
  const chooseFormFactor = (next: FormFactor) => {
    setFormFactor(next);
    setWidth(String(usualSizes[next][0]));
    setHeight(String(usualSizes[next][1]));
  };
  const submit = async () => {
    const saved = await save.mutateAsync(undefined);
    if (!target) setTarget(saved);
  };

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={target ? "Edit target" : "Add a target"}
      description="A device the app runs on. The flow is shared; each target has its own screenshots."
      submit={target ? "Save" : "Add target"}
      disabled={!valid || save.isPending}
      onSubmit={submit}
    >
      <Field label="Name">
        {(id) => <Input id={id} autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Android tablet" />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Platform">{(id) => <OptionSelect id={id} value={platform} onChange={setPlatform} options={platforms} />}</Field>
        <Field label="Device">{(id) => <OptionSelect id={id} value={formFactor} onChange={chooseFormFactor} options={formFactors} />}</Field>
        <Field label="Width in points">
          {(id) => <Input id={id} type="number" min={1} value={width} onChange={(event) => setWidth(event.target.value)} />}
        </Field>
        <Field label="Height in points">
          {(id) => <Input id={id} type="number" min={1} value={height} onChange={(event) => setHeight(event.target.value)} />}
        </Field>
      </div>
    </FormDialog>
  );
}
