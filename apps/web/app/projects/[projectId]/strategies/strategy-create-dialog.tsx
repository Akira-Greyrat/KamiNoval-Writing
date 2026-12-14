"use client";

import { Cross1Icon } from "@radix-ui/react-icons";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";

import { Button } from "../../../../components/ui/button";

interface StrategyCreateDialogProps {
  closeHref: string;
  createAction: (formData: FormData) => void | Promise<void>;
  projectId: string;
}

export function StrategyCreateDialog({
  closeHref,
  createAction,
  projectId,
}: StrategyCreateDialogProps) {
  const router = useRouter();

  function handleOpenChange(open: boolean) {
    if (!open) {
      router.replace(closeHref);
    }
  }

  return (
    <Dialog.Root defaultOpen onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="kv-strategy-dialog__overlay" />
        <Dialog.Content
          aria-describedby="create-writing-strategy-description"
          className="kv-strategy-dialog__content"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <header className="kv-strategy-dialog__header">
            <div>
              <span className="kv-strategy-dialog__eyebrow">写作策略</span>
              <Dialog.Title className="kv-strategy-dialog__title">新建写作策略</Dialog.Title>
              <Dialog.Description
                className="kv-strategy-dialog__description"
                id="create-writing-strategy-description"
              >
                为特定章节保存节奏、场景密度与写作技法；不会改动项目文风。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="关闭新建写作策略弹窗"
                className="kv-strategy-dialog__close"
                type="button"
              >
                <Cross1Icon />
              </button>
            </Dialog.Close>
          </header>

          <form action={createAction} className="kv-strategy-dialog__form">
            <input name="projectId" type="hidden" value={projectId} />
            <label>
              <span>策略名称</span>
              <input
                autoFocus
                name="name"
                placeholder="例如：高压追逐章"
                required
              />
            </label>
            <label>
              <span>用途说明</span>
              <textarea
                name="description"
                placeholder="说明适用章节、预期节奏与希望读者感受到的推进感。"
                rows={5}
              />
            </label>
            <footer className="kv-strategy-dialog__actions">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost">取消</Button>
              </Dialog.Close>
              <Button type="submit">创建策略</Button>
            </footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
