import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import type { Screen, ScreenInput } from "@/api/types";
import { Switch } from "@/components/ui/switch";
import { fieldLabel, screenKinds, screenLevels } from "@/lib/labels";
import { DraftInput, DraftTextarea } from "../shared/draft-field";
import { Field } from "../shared/form-dialog";
import { OptionSelect } from "../shared/option-select";
import { ScreenPicker } from "../shared/screen-picker";
import { useWorkspace } from "../workspace/workspace-context";
import { TargetChecks } from "./target-checks";

interface Props {
  screen: Screen;
  onSave: (input: ScreenInput) => void;
}

export function DetailsSection({ screen, onSave }: Props) {
  const { map } = useWorkspace();
  const locked = (field: string, label: string): ReactNode =>
    screen.lockedFields.includes(field) ? (
      <>
        {label} <Lock className="size-3" aria-label="Edited by a person, so syncs leave it alone" />
      </>
    ) : (
      label
    );
  const groups = { none: "No group", ...Object.fromEntries(map.groups.map((group) => [group.id, group.name])) };

  return (
    <>
      <section aria-label="Details" className="grid gap-3.5 p-4">
        <Field label={locked("description", "Description")}>
          {(id) => (
            <DraftTextarea id={id} rows={2} value={screen.description} placeholder="What is this screen for?" onSave={(description) => onSave({ description })} />
          )}
        </Field>
        <Field label="Notes">
          {(id) => (
            <DraftTextarea id={id} rows={2} value={screen.notes} placeholder="Only people write here. Syncs never change it." onSave={(notes) => onSave({ notes })} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={locked("groupId", "Group")}>
            {(id) => (
              <OptionSelect
                id={id}
                value={screen.groupId ?? "none"}
                options={groups}
                onChange={(groupId) => onSave({ groupId: groupId === "none" ? "" : groupId })}
              />
            )}
          </Field>
          <Field label={locked("kind", "Kind")}>
            {(id) => <OptionSelect id={id} value={screen.kind} options={screenKinds} onChange={(kind) => onSave({ kind })} />}
          </Field>
        </div>
        <Field label={locked("level", "In the simplified flow")}>
          {(id) => <OptionSelect id={id} value={screen.level} options={screenLevels} onChange={(level) => onSave({ level })} />}
        </Field>
        <Field label={locked("parentId", "Parent in the site map")}>
          {() => (
            <ScreenPicker
              label="Parent in the site map"
              value={screen.parentId}
              none="No parent"
              exclude={(other) => other.id === screen.id}
              onChange={(parentId) => onSave({ parentId })}
            />
          )}
        </Field>
        <Field label={locked("route", "Route")}>
          {(id) => (
            <DraftInput id={id} value={screen.route} placeholder="/settings/profile" onSave={(route) => onSave({ route })} className="h-8 font-mono text-xs md:text-xs" />
          )}
        </Field>
        <label className="flex items-center justify-between">
          <span className="flex items-center gap-1.5">{locked("isEntry", "First screen people see")}</span>
          <Switch checked={screen.isEntry} onCheckedChange={(isEntry) => onSave({ isEntry })} />
        </label>
        {map.targets.length > 1 && (
          <TargetChecks
            label="Exists on"
            checked={map.targets.map((target) => target.id).filter((id) => !screen.hiddenTargetIds.includes(id))}
            onChange={(ids) => onSave({ hiddenTargetIds: map.targets.map((target) => target.id).filter((id) => !ids.includes(id)) })}
          />
        )}
      </section>
      {(screen.sourceFiles.length > 0 || screen.lockedFields.length > 0) && (
        <section aria-label="Source" className="grid gap-3 p-4 text-xs">
          {screen.sourceFiles.length > 0 && (
            <div>
              <h3 className="mb-1 font-medium text-muted-foreground">Source files</h3>
              <ul className="font-mono text-[11px] break-all select-text">
                {screen.sourceFiles.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
            </div>
          )}
          {screen.lockedFields.length > 0 && (
            <p className="flex gap-1.5 text-muted-foreground">
              <Lock className="mt-0.5 size-3 shrink-0" />
              Edited by a person, so syncs leave it alone: {screen.lockedFields.map(fieldLabel).join(", ")}.
            </p>
          )}
        </section>
      )}
    </>
  );
}
