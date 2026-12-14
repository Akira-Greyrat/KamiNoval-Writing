"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { KamiNovalConfirmDialog } from "../../../kaminoval-confirm-dialog";

interface ConfirmDeleteCharacterButtonProps {
  children: ReactNode;
  className?: string;
  formAction: (formData: FormData) => void | Promise<void>;
}

export function ConfirmDeleteCharacterButton({
  children,
  className,
  formAction,
}: ConfirmDeleteCharacterButtonProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <button type="button" className={className} onClick={() => setConfirmOpen(true)}>
        {children}
      </button>
      <KamiNovalConfirmDialog
        open={confirmOpen}
        title="删除这个角色？"
        description="相关场景引用会被移除，角色会进入废纸篓，可在需要时恢复。"
        confirmLabel="移入废纸篓"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void formAction(new FormData());
        }}
      />
    </>
  );
}
