"use client";

import { CheckIcon } from "@radix-ui/react-icons";
import { Checkbox } from "radix-ui";
import { useMemo, useState } from "react";

interface TrashItem {
  body: string;
  id: string;
  label: string;
  meta: string;
  title: string;
}

type ServerAction = (formData: FormData) => void | Promise<void>;

interface TrashItemListProps {
  deleteAction: ServerAction;
  emptyDescription: string;
  emptyTitle: string;
  items: TrashItem[];
  projectId: string;
  restoreAction: ServerAction;
}

function preview(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "暂无可预览内容";
  }

  return normalized.length > 110 ? `${normalized.slice(0, 107)}…` : normalized;
}

export function TrashItemList({
  deleteAction,
  emptyDescription,
  emptyTitle,
  items,
  projectId,
  restoreAction,
}: TrashItemListProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const itemIds = useMemo(() => items.map((item) => item.id), [items]);
  const allSelected = itemIds.length > 0 && selectedIds.size === itemIds.length;
  const selectedCount = selectedIds.size;

  const toggleItem = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(itemIds) : new Set());
  };

  if (!items.length) {
    return (
      <section className="kv-trash-list kv-trash-list--empty" aria-label="废纸篓">
        <strong>{emptyTitle}</strong>
        <p>{emptyDescription}</p>
      </section>
    );
  }

  const renderSelectionFields = () =>
    Array.from(selectedIds).map((id) => <input key={id} type="hidden" name="itemId" value={id} />);

  return (
    <section className="kv-trash-list" aria-label="废纸篓条目">
      <div className="kv-trash-list__toolbar">
        <label className="kv-trash-list__select-all">
          <Checkbox.Root
            checked={allSelected}
            className="kv-trash-checkbox"
            onCheckedChange={(checked) => toggleAll(checked === true)}
          >
            <Checkbox.Indicator>
              <CheckIcon />
            </Checkbox.Indicator>
          </Checkbox.Root>
          <span>全选</span>
        </label>
        <span className="kv-trash-list__summary">
          {selectedCount ? `已选 ${selectedCount} 项` : `共 ${items.length} 项`}
        </span>
        <div className="kv-trash-list__batch-actions">
          <form action={restoreAction}>
            <input type="hidden" name="projectId" value={projectId} />
            {renderSelectionFields()}
            <button className="kv-trash-list__restore" disabled={!selectedCount} type="submit">
              恢复所选
            </button>
          </form>
          <form action={deleteAction}>
            <input type="hidden" name="projectId" value={projectId} />
            {renderSelectionFields()}
            <button className="kv-trash-list__delete" disabled={!selectedCount} type="submit">
              永久删除
            </button>
          </form>
        </div>
      </div>

      <div className="kv-trash-list__items">
        {items.map((item) => {
          const selected = selectedIds.has(item.id);

          return (
            <article className={selected ? "kv-trash-list__item kv-trash-list__item--selected" : "kv-trash-list__item"} key={item.id}>
              <Checkbox.Root
                aria-label={`选择 ${item.title}`}
                checked={selected}
                className="kv-trash-checkbox"
                onCheckedChange={(checked) => toggleItem(item.id, checked === true)}
              >
                <Checkbox.Indicator>
                  <CheckIcon />
                </Checkbox.Indicator>
              </Checkbox.Root>
              <div className="kv-trash-list__content">
                <div className="kv-trash-list__meta">
                  <span>{item.label}</span>
                  <small>{item.meta}</small>
                </div>
                <strong>{item.title}</strong>
                <p>{preview(item.body)}</p>
              </div>
              <div className="kv-trash-list__item-actions">
                <form action={restoreAction}>
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button className="kv-trash-list__restore" type="submit">恢复</button>
                </form>
                <form action={deleteAction}>
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button className="kv-trash-list__delete" type="submit">永久删除</button>
                </form>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
