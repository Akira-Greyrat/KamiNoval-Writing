"use client";

import { useId } from "react";
import { createPortal } from "react-dom";

interface KamiNovalConfirmDialogProps {
  confirmLabel?: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
  title: string;
  tone?: "danger" | "primary";
}

/**
 * Shared in-app confirmation surface. Keeping destructive confirmations in the
 * renderer avoids browser or operating-system dialogs breaking the product's
 * visual language.
 */
export function KamiNovalConfirmDialog({
  confirmLabel = "确认",
  description,
  onCancel,
  onConfirm,
  open,
  title,
  tone = "danger",
}: KamiNovalConfirmDialogProps) {
  const titleId = useId();

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="kv-desktop-dialog-backdrop"
      role="presentation"
    >
      <section
        className="kv-desktop-dialog"
        aria-labelledby={titleId}
        aria-modal="true"
        role="dialog"
      >
        <div className="kv-desktop-dialog__compact-head">
          <span className="kv-desktop-dialog__compact-icon" aria-hidden="true">
            {tone === "danger" ? "!" : "✦"}
          </span>
          <div>
            <span>{tone === "danger" ? "需要确认" : "操作确认"}</span>
            <h2 id={titleId}>{title}</h2>
            <p>{description}</p>
          </div>
          <button
            type="button"
            className="kv-desktop-dialog__close"
            onClick={onCancel}
            aria-label="取消"
          >
            ×
          </button>
        </div>
        <div className="kv-desktop-dialog__footer">
          <button type="button" className="kv-desktop-dialog__secondary" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className={
              tone === "danger"
                ? "kv-desktop-dialog__danger"
                : "kv-desktop-dialog__primary"
            }
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
