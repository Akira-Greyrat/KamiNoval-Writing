import * as React from "react";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

type ButtonVariant = "default" | "destructive" | "ghost" | "outline" | "secondary";
type ButtonSize = "default" | "icon" | "sm";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-[background-color,border-color,box-shadow,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-app-accent,#2f80ed)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";

const buttonVariantsMap: Record<ButtonVariant, string> = {
  default:
    "border-sky-400/70 bg-[var(--kv-app-accent,#2f80ed)] text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_28%),0_8px_18px_rgb(47_128_237_/_18%)] hover:bg-[color-mix(in_srgb,var(--kv-app-accent,#2f80ed)_86%,black)] hover:shadow-[inset_0_1px_0_rgb(255_255_255_/_34%),0_10px_22px_rgb(47_128_237_/_24%)]",
  destructive:
    "border-red-500/70 bg-red-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_24%),0_8px_18px_rgb(220_38_38_/_16%)] hover:bg-red-700",
  ghost:
    "border-transparent bg-transparent text-[var(--kv-app-muted,#61738d)] hover:bg-[rgb(255_253_246_/_78%)] hover:text-[var(--kv-app-accent-strong,#1f67c7)]",
  outline:
    "border-[var(--kv-app-border,#dce6f3)] bg-[rgb(255_255_255_/_72%)] text-[var(--kv-app-ink,#203554)] shadow-[inset_0_1px_0_rgb(255_255_255_/_92%),0_7px_17px_rgb(42_69_104_/_6%)] backdrop-blur-md hover:border-sky-200 hover:bg-[rgb(255_253_246_/_88%)]",
  secondary:
    "border-[var(--kv-app-border,#dce6f3)] bg-[var(--kv-app-surface-strong,#f5f9ff)] text-[var(--kv-app-ink,#203554)] shadow-[inset_0_1px_0_rgb(255_255_255_/_86%)] hover:bg-[rgb(255_253_246_/_82%)]",
};

const buttonSizes: Record<ButtonSize, string> = {
  default: "h-9 px-4 py-2",
  icon: "h-9 w-9",
  sm: "h-8 px-3",
};

export function buttonVariants({
  className,
  size = "default",
  variant = "default",
}: {
  className?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
} = {}) {
  return cn(buttonBase, buttonVariantsMap[variant], buttonSizes[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  size?: ButtonSize;
  variant?: ButtonVariant;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ asChild = false, className, size, variant, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";

    return (
      <Comp
        className={buttonVariants({ className, size, variant })}
        ref={ref}
        {...props}
      />
    );
  },
);

Button.displayName = "Button";
