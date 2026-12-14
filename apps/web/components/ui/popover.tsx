import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverClose = PopoverPrimitive.Close;
const PopoverAnchor = PopoverPrimitive.Anchor;
const PopoverPortal = PopoverPrimitive.Portal;

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ align = "center", className, sideOffset = 4, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      align={align}
      className={cn(
        "z-50 rounded-lg border border-[var(--kv-app-border,#d7e2f1)] bg-[var(--kv-app-surface,#fff)] text-[var(--kv-app-ink,#203554)] shadow-lg outline-none",
        className,
      )}
      ref={ref}
      sideOffset={sideOffset}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export {
  Popover as Root,
  Popover,
  PopoverAnchor as Anchor,
  PopoverAnchor,
  PopoverClose as Close,
  PopoverClose,
  PopoverContent as Content,
  PopoverContent,
  PopoverPortal as Portal,
  PopoverPortal,
  PopoverTrigger as Trigger,
  PopoverTrigger,
};
