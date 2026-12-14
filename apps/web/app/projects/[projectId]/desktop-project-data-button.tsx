"use client";

import { useEffect, useState } from "react";

interface DesktopProjectDataButtonProps {
  className?: string;
  projectId: string;
}

export function DesktopProjectDataButton({
  className,
  projectId,
}: DesktopProjectDataButtonProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    setIsDesktop(Boolean(window.kamiDesktop));
  }, []);

  if (!isDesktop) {
    return null;
  }

  return (
    <button
      type="button"
      className={className}
      disabled={isOpening}
      onClick={async () => {
        const host = window.kamiDesktop;

        if (!host) {
          return;
        }

        try {
          setIsOpening(true);
          await host.openProjectDataDir(projectId);
        } finally {
          setIsOpening(false);
        }
      }}
    >
      {isOpening ? "打开中" : "项目目录"}
    </button>
  );
}
