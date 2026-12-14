"use client";

import { useState } from "react";

interface ImageUploadButtonProps {
  className?: string;
  entityId?: string;
  formId: string;
  label: string;
  projectId?: string;
  scope?: "characters" | "locations" | "worldbuilding";
  title: string;
}

export function ImageUploadButton({
  className,
  entityId,
  formId,
  label,
  projectId,
  scope,
  title,
}: ImageUploadButtonProps) {
  const [isUploading, setIsUploading] = useState(false);

  return (
    <label
      className={className ?? "kv-character-stage__upload-button"}
      title={isUploading ? "正在保存图片..." : title}
      aria-busy={isUploading}
    >
      <input
        form={formId}
        name="image"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        disabled={isUploading}
        onChange={async (event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];

          if (!file) {
            return;
          }

          const form = input.form ?? document.getElementById(formId);

          if (!(form instanceof HTMLFormElement)) {
            return;
          }

          const host = window.kamiDesktop;

          if (host && projectId && entityId && scope) {
            try {
              setIsUploading(true);
              const result = await host.saveProjectImageAsset({
                entityId,
                file,
                projectId,
                scope,
              });
              setDesktopImagePath(form, result.publicPath);
              input.value = "";
              form.requestSubmit();
              return;
            } catch (error) {
              console.warn("Failed to save image through KamiNoval desktop bridge, falling back to form upload.", error);
            } finally {
              setIsUploading(false);
            }
          }

          form.requestSubmit();
        }}
      />
      <span>{isUploading ? "保存中" : label}</span>
    </label>
  );
}

function setDesktopImagePath(form: HTMLFormElement, imagePath: string) {
  const existing = form.querySelector<HTMLInputElement>('input[name="desktopImagePath"]');

  if (existing) {
    existing.value = imagePath;
    return;
  }

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "desktopImagePath";
  input.value = imagePath;
  form.appendChild(input);
}
