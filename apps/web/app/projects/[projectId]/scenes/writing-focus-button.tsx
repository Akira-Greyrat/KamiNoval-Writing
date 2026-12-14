"use client";

const WRITING_FOCUS_TOGGLE_EVENT = "kv-writing-focus:toggle";

export function WritingFocusButton() {
  return (
    <button
      type="button"
      className="kv-kun-topbar-pill kv-kun-topbar-pill--focus"
      onClick={() => {
        const root = document.documentElement;
        root.classList.toggle("kv-writing-focus-active");
        window.dispatchEvent(new CustomEvent(WRITING_FOCUS_TOGGLE_EVENT));
      }}
    >
      Focus
    </button>
  );
}
