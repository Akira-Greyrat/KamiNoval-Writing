"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CheckCircledIcon,
  ChevronDownIcon,
  ChatBubbleIcon,
  CopyIcon,
  CursorArrowIcon,
  EnterFullScreenIcon,
  MagnifyingGlassIcon,
  Pencil1Icon,
  ReloadIcon,
  ResetIcon,
} from "@radix-ui/react-icons";

import type { WritingSelectionAiAction } from "../lib/writing-revision-guidance";

type EditableTarget = HTMLInputElement | HTMLTextAreaElement | HTMLElement;
type WritingEditorAiAction = WritingSelectionAiAction | "quality-check";

interface ContextMenuState {
  editable: EditableTarget | null;
  hasCopyableText: boolean;
  hasWritingEditor: boolean;
  hasWritingSelection: boolean;
  x: number;
  y: number;
}

function getEditableTarget(target: HTMLElement): EditableTarget | null {
  if (target instanceof HTMLTextAreaElement) return target.disabled || target.readOnly ? null : target;

  if (target instanceof HTMLInputElement) {
    const blockedTypes = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);
    return target.disabled || target.readOnly || blockedTypes.has(target.type) ? null : target;
  }

  const editable = target.closest<HTMLElement>("[contenteditable='true']");
  return editable?.isContentEditable ? editable : null;
}

function selectedText(target: EditableTarget | null) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    return target.value.slice(start, end);
  }

  return window.getSelection()?.toString() ?? "";
}

function dispatchInput(target: HTMLInputElement | HTMLTextAreaElement) {
  target.dispatchEvent(new Event("input", { bubbles: true }));
}

function replaceSelection(target: EditableTarget, text: string) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? start;
    const nextValue = `${target.value.slice(0, start)}${text}${target.value.slice(end)}`;
    const descriptor = Object.getOwnPropertyDescriptor(
      target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
      "value",
    );

    descriptor?.set?.call(target, nextValue);
    const caret = start + text.length;
    target.setSelectionRange(caret, caret);
    dispatchInput(target);
    return;
  }

  target.focus();
  document.execCommand("insertText", false, text);
}

export function ContextMenuGuard() {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [expandWritingActions, setExpandWritingActions] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const openMenu = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const targetElement = target instanceof HTMLElement ? target : target.parentElement;
      if (!targetElement) return;

      // Resource/sidebar entries retain their item-specific actions.
      if (
        event.defaultPrevented ||
        target.closest("[data-kv-context-menu-trigger='true'], [data-kv-native-context-menu='true'], .kv-workspace-context-menu")
      ) return;

      event.preventDefault();
      const editable = getEditableTarget(targetElement);
      const hasCopyableText = Boolean(selectedText(editable) || window.getSelection()?.toString());
      const hasWritingEditor = Boolean(
        editable instanceof HTMLElement &&
          editable.closest(".kv-writing-editor-surface"),
      );
      const hasWritingSelection = Boolean(hasWritingEditor && selectedText(editable).trim());
      setMenu({
        editable,
        hasCopyableText,
        hasWritingEditor,
        hasWritingSelection,
        x: Math.max(12, Math.min(event.clientX, window.innerWidth - (hasWritingEditor ? 520 : 220))),
        y: Math.max(12, Math.min(event.clientY, window.innerHeight - (hasWritingEditor ? 206 : 176))),
      });
      setExpandWritingActions(false);
    };

    window.addEventListener("contextmenu", openMenu);
    return () => window.removeEventListener("contextmenu", openMenu);
  }, []);

  useEffect(() => {
    if (!menu) return;

    const close = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };

    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);

  async function copy() {
    if (!menu) return;
    const text = selectedText(menu.editable) || window.getSelection()?.toString() || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } finally {
      setMenu(null);
    }
  }

  async function cut() {
    if (!menu?.editable) return;
    const text = selectedText(menu.editable);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      replaceSelection(menu.editable, "");
    } finally {
      setMenu(null);
    }
  }

  async function paste() {
    if (!menu?.editable) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text) replaceSelection(menu.editable, text);
    } finally {
      setMenu(null);
    }
  }

  function selectAll() {
    if (!menu?.editable) return;
    if (menu.editable instanceof HTMLInputElement || menu.editable instanceof HTMLTextAreaElement) {
      menu.editable.focus();
      menu.editable.select();
    } else {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(menu.editable);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    setMenu(null);
  }

  function runWritingEditorAction(action: WritingEditorAiAction) {
    window.dispatchEvent(
      new CustomEvent("kv-writing-selection-ai", {
        detail: { action },
      }),
    );
    setMenu(null);
  }

  if (!menu || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      aria-label={menu.hasWritingEditor ? "正文编辑操作" : "页面操作"}
      className={`kv-app-context-menu${menu.hasWritingEditor ? " kv-app-context-menu--writing-selection" : " kv-app-context-menu--standard"}`}
      role="menu"
      style={{ left: menu.x, top: menu.y }}
    >
      {menu.editable ? (
        <>
          {menu.hasWritingEditor ? (
            <>
              <div className="kv-app-context-menu__writing-actions" role="group" aria-label="AI 正文操作">
                {menu.hasWritingSelection ? (
                  <>
                    <button role="menuitem" type="button" onClick={() => runWritingEditorAction("polish")}>
                      <Pencil1Icon aria-hidden="true" />
                      润色
                    </button>
                    <div className="kv-app-context-menu__expand-control">
                      <button
                        aria-expanded={expandWritingActions}
                        aria-haspopup="menu"
                        className="kv-app-context-menu__submenu-trigger"
                        role="menuitem"
                        type="button"
                        onClick={() => setExpandWritingActions((value) => !value)}
                      >
                        <EnterFullScreenIcon aria-hidden="true" />
                        扩写
                        <ChevronDownIcon aria-hidden="true" className="kv-app-context-menu__chevron" />
                      </button>
                      {expandWritingActions ? (
                        <div className="kv-app-context-menu__submenu" role="menu" aria-label="扩写方式">
                          <button className="kv-app-context-menu__submenu-item" role="menuitem" type="button" onClick={() => runWritingEditorAction("expand-detail")}>
                            <MagnifyingGlassIcon aria-hidden="true" />
                            细节扩写
                          </button>
                          <button className="kv-app-context-menu__submenu-item" role="menuitem" type="button" onClick={() => runWritingEditorAction("expand-psychology")}>
                            <ChatBubbleIcon aria-hidden="true" />
                            心理扩写
                          </button>
                          <button className="kv-app-context-menu__submenu-item" role="menuitem" type="button" onClick={() => runWritingEditorAction("expand-action")}>
                            <CursorArrowIcon aria-hidden="true" />
                            动作扩写
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <button role="menuitem" type="button" onClick={() => runWritingEditorAction("rewrite")}>
                      <ResetIcon aria-hidden="true" />
                      重写
                    </button>
                  </>
                ) : null}
                <button role="menuitem" type="button" onClick={() => runWritingEditorAction("quality-check")}>
                  <CheckCircledIcon aria-hidden="true" />
                  质量检测
                </button>
              </div>
              <div aria-hidden="true" className="kv-app-context-menu__separator" />
            </>
          ) : null}
          <div className="kv-app-context-menu__editable-actions" role="group" aria-label="编辑操作">
            <button disabled={!menu.hasCopyableText} role="menuitem" type="button" onClick={() => void cut()}>剪切</button>
            <button disabled={!menu.hasCopyableText} role="menuitem" type="button" onClick={() => void copy()}>复制</button>
            <button role="menuitem" type="button" onClick={() => void paste()}>粘贴</button>
            <button role="menuitem" type="button" onClick={selectAll}>全选</button>
          </div>
        </>
      ) : (
        <>
          <button disabled={!menu.hasCopyableText} role="menuitem" type="button" onClick={() => void copy()}>
            <span className="kv-app-context-menu__item-icon" aria-hidden="true"><CopyIcon /></span>
            <span>复制</span>
          </button>
          <div aria-hidden="true" className="kv-app-context-menu__separator" />
          <button role="menuitem" type="button" onClick={() => window.history.back()}>
            <span className="kv-app-context-menu__item-icon" aria-hidden="true"><ArrowLeftIcon /></span>
            <span>返回</span>
          </button>
          <button role="menuitem" type="button" onClick={() => window.location.reload()}>
            <span className="kv-app-context-menu__item-icon" aria-hidden="true"><ReloadIcon /></span>
            <span>刷新</span>
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
