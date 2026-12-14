"use client";

import type { MouseEvent } from "react";

// Keep the browser fallback on the actual static file. `/tutorials/.../` is
// not a Next route, while the bundled tutorial is a standalone public HTML
// deck.
const TUTORIAL_PATH = "/tutorials/novel-writing-guide/index.html";

export function TutorialExternalLink() {
  async function openTutorial(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();

    if (window.kamiDesktop?.openTutorial) {
      await window.kamiDesktop.openTutorial();
      return;
    }

    const tutorialUrl = new URL(TUTORIAL_PATH, window.location.origin).toString();
    window.open(tutorialUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <a
      className="kv-project-tutorial-trigger"
      href={TUTORIAL_PATH}
      rel="noreferrer"
      onClick={(event) => void openTutorial(event)}
    >
      <span aria-hidden="true">✦</span>
      <span>新手教程</span>
    </a>
  );
}
