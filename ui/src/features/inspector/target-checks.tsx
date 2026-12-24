import { Checkbox } from "@/components/ui/checkbox";
import { useWorkspace } from "../workspace/workspace-context";

interface Props {
  label: string;
  checked: string[];
  onChange: (targetIds: string[]) => void;
}

/** One checkbox per target. */
export function TargetChecks({ label, checked, onChange }: Props) {
  const { map } = useWorkspace();
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="grid gap-1.5">
        {map.targets.map((target) => (
          <label key={target.id} className="flex items-center gap-2">
            <Checkbox
              checked={checked.includes(target.id)}
              onCheckedChange={(on) => onChange(on ? [...checked, target.id] : checked.filter((id) => id !== target.id))}
            />
            {target.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
