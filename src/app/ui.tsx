import type { ComponentProps } from "react";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60";

const styles = {
  /** Save, create and other main actions. */
  primary: "bg-brand text-white not-disabled:hover:bg-brand-hover",
  /** Cancel, exit and other ways out. */
  outline: "border border-link text-link not-disabled:hover:bg-link/10",
  neutral: "border border-line bg-surface text-ink not-disabled:hover:bg-ink/5",
};

export function Button({
  look = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { look?: keyof typeof styles }) {
  return <button type="button" {...props} className={`${base} ${styles[look]} ${className}`} />;
}

export function TextField({ label, id, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        {...props}
        className="min-h-11 rounded-lg border border-line bg-surface px-3 text-base text-ink"
      />
    </div>
  );
}
