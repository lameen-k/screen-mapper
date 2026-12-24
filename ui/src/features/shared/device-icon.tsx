import { Laptop, type LucideProps, Monitor, Smartphone, Tablet, Watch } from "lucide-react";
import type { Target } from "@/api/types";

const icons = { phone: Smartphone, foldable: Smartphone, tablet: Tablet, desktop: Laptop, watch: Watch, other: Monitor };

export function DeviceIcon({ target, ...props }: { target: Target } & Omit<LucideProps, "target">) {
  const Icon = icons[target.formFactor];
  return <Icon {...props} />;
}
