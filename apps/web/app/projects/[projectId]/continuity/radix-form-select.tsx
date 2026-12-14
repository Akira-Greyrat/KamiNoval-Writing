"use client";

import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import { Select } from "radix-ui";
import { useEffect, useState } from "react";

const emptyValue = "__kaminoval_empty_select_value__";

function radixValue(value: string) {
  return value || emptyValue;
}

function formValue(value: string) {
  return value === emptyValue ? "" : value;
}

export interface RadixFormSelectOption {
  label: string;
  value: string;
}

export function RadixFormSelect({
  ariaLabel,
  className,
  defaultValue,
  name,
  onValueChange,
  options,
}: {
  ariaLabel: string;
  className?: string;
  defaultValue: string;
  name: string;
  onValueChange?: (value: string) => void;
  options: RadixFormSelectOption[];
}) {
  const [value, setValue] = useState(radixValue(defaultValue));

  useEffect(() => {
    setValue(radixValue(defaultValue));
  }, [defaultValue]);

  return (
    <Select.Root value={value} onValueChange={(nextValue) => {
      setValue(nextValue);
      onValueChange?.(formValue(nextValue));
    }}>
      <input name={name} type="hidden" value={formValue(value)} />
      <Select.Trigger aria-label={ariaLabel} className={`kv-radix-form-select ${className ?? ""}`.trim()}>
        <Select.Value />
        <Select.Icon><ChevronDownIcon aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="kv-radix-form-select__content" position="popper" sideOffset={5}>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item className="kv-radix-form-select__item" key={option.value || "empty"} value={radixValue(option.value)}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator><CheckIcon aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
