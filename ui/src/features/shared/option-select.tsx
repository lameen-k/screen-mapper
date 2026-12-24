import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props<Value extends string> {
  id?: string;
  label?: string;
  value: Value;
  options: Record<Value, string>;
  onChange: (value: Value) => void;
}

/** Choice from a fixed list, given as value and text. */
export function OptionSelect<Value extends string>({ id, label, value, options, onChange }: Props<Value>) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Value)}>
      <SelectTrigger id={id} size="sm" className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries<string>(options).map(([key, text]) => (
          <SelectItem key={key} value={key}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
