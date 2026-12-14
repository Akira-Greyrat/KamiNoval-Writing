"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import { Select, Slider, Switch } from "radix-ui";

import { cn } from "@/lib/utils";

export interface SettingsSelectOption {
  label: string;
  value: string;
}

export function SettingsSelect({
  ariaLabel,
  className,
  disabled = false,
  onValueChange,
  options,
  value,
}: {
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
  options: SettingsSelectOption[];
  value: string;
}) {
  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger
        className={cn("kv-settings-radix-select", className)}
        aria-label={ariaLabel}
        disabled={disabled}
      >
        <Select.Value />
        <Select.Icon className="kv-settings-radix-select__icon">
          <ChevronDownIcon aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="kv-settings-radix-select__content"
          collisionPadding={12}
          position="popper"
          sideOffset={6}
        >
          <Select.Viewport className="kv-settings-radix-select__viewport">
            {options.map((option) => (
              <Select.Item key={option.value} className="kv-settings-radix-select__item" value={option.value}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="kv-settings-radix-select__indicator">
                  <CheckIcon aria-hidden="true" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function SettingsSwitch({
  ariaLabel,
  checked,
  onCheckedChange,
}: {
  ariaLabel: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <Switch.Root
      aria-label={ariaLabel}
      checked={checked}
      className="kv-settings-radix-switch"
      onCheckedChange={onCheckedChange}
    >
      <Switch.Thumb className="kv-settings-radix-switch__thumb" />
    </Switch.Root>
  );
}

export function SettingsRangeSlider({
  ariaLabel,
  formatValue,
  max,
  min,
  onValueCommit,
  step,
  value,
}: {
  ariaLabel: string;
  formatValue?: (value: number) => string;
  max?: number;
  min?: number;
  onValueCommit: (value: number) => void;
  step?: number;
  value: number;
}) {
  const [draftValue, setDraftValue] = useState(value);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setDraftValue(value);
    }
  }, [value]);

  function resolveValue(nextValue?: number) {
    return nextValue ?? draftValue;
  }

  return (
    <>
      <Slider.Root
        aria-label={ariaLabel}
        className="kv-settings-radix-slider"
        max={max}
        min={min}
        onPointerDown={() => {
          isDraggingRef.current = true;
        }}
        onValueChange={([nextValue]) => setDraftValue(resolveValue(nextValue))}
        onValueCommit={([nextValue]) => {
          const next = resolveValue(nextValue);
          isDraggingRef.current = false;
          setDraftValue(next);
          onValueCommit(next);
        }}
        step={step}
        value={[draftValue]}
      >
        <Slider.Track className="kv-settings-radix-slider__track">
          <Slider.Range className="kv-settings-radix-slider__range" />
        </Slider.Track>
        <Slider.Thumb className="kv-settings-radix-slider__thumb" />
      </Slider.Root>
      {formatValue ? <output className="kv-settings-range-value">{formatValue(draftValue)}</output> : null}
    </>
  );
}
