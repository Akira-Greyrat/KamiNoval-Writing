import type { ElementType, ReactNode } from "react";

export type WorkbenchMotionKind = "section" | "panel" | "card";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function getWorkbenchEnterClassNames(kind: WorkbenchMotionKind = "section") {
  void kind;
  return "";
}

export function getWorkbenchHoverClassNames(kind: "panel" | "card" = "panel") {
  if (kind === "card") {
    return "kv-hover-raise";
  }

  return "kv-hover-lift";
}

export function WorkbenchMotion<TTag extends ElementType = "div">({
  as,
  children,
  className,
  kind = "section",
}: {
  as?: TTag;
  children: ReactNode;
  className?: string;
  kind?: WorkbenchMotionKind;
}) {
  const Component = (as ?? "div") as ElementType;

  return (
    <Component className={joinClassNames(getWorkbenchEnterClassNames(kind), className)}>
      {children}
    </Component>
  );
}
