"use client";

import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface LiquidGlassSelectOption {
  label: string;
  value: string;
}

export function LiquidGlassSelect({
  ariaLabel,
  defaultValue,
  name,
  options,
}: {
  ariaLabel: string;
  defaultValue: string;
  name: string;
  options: LiquidGlassSelectOption[];
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0, width: 0 });
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  useEffect(() => {
    function dismiss(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    const dismissForResize = () => setOpen(false);
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", dismissForResize);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", dismissForResize);
    };
  }, []);

  if (!selected) return null;

  function toggleMenu() {
    if (open) {
      setOpen(false);
      return;
    }

    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPosition({ left: rect.left, top: rect.bottom + 7, width: rect.width });
    }
    setOpen(true);
  }

  const menu = open && typeof document !== "undefined"
    ? createPortal(
      <div
        ref={menuRef}
        id={listboxId}
        className="kv-liquid-select__menu kv-liquid-select__menu--portal"
        role="listbox"
        aria-label={ariaLabel}
        style={{ left: menuPosition.left, top: menuPosition.top, width: menuPosition.width }}
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value || "default"}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={isSelected ? "is-selected" : ""}
              onClick={() => {
                setValue(option.value);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {isSelected ? <CheckIcon aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>,
      document.body,
    )
    : null;

  return (
    <div ref={rootRef} className="kv-liquid-select">
      <input type="hidden" name={name} value={value} />
      <button
        ref={triggerRef}
        type="button"
        className="kv-liquid-select__trigger"
        data-open={open ? "true" : "false"}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={toggleMenu}
      >
        <span>{selected.label}</span>
        <ChevronDownIcon aria-hidden="true" />
      </button>
      {menu}
    </div>
  );
}
