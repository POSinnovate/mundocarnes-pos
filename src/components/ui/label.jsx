import { DynamicIcon } from "lucide-react/dynamic"

export const toKebabCase = (str) =>
  str
    .replace(/([a-z])([A-Z0-9])/g, '$1-$2')
    .replace(/([0-9])([A-Z])/g, '$1-$2')   
    .toLowerCase();

export function Label({
    icon,
    label
}) {
    return (
        <label className="flex items-center gap-1.5 text-xs font-semibold">
            {icon && <DynamicIcon name={toKebabCase(icon)} size={14} />}
            {label}
        </label>
    )
}