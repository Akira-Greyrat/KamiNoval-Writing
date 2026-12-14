import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import type { WritingQualityWarning } from "./writing-quality-warnings";

const qualityWarningPluginKey = new PluginKey<DecorationSet>(
  "writingQualityWarnings",
);

type QualityWarningStorage = {
  visible: boolean;
  warnings: WritingQualityWarning[];
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    writingQualityHighlight: {
      setWritingQualityWarningVisibility: (visible: boolean) => ReturnType;
      setWritingQualityWarnings: (
        warnings: WritingQualityWarning[],
      ) => ReturnType;
    };
  }
}

function decorationsFor(
  doc: Parameters<typeof DecorationSet.create>[0],
  storage: QualityWarningStorage,
) {
  if (!storage.visible || storage.warnings.length === 0) {
    return DecorationSet.empty;
  }

  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (!node.isText || !node.text) return;
    for (const warning of storage.warnings) {
      let offset = node.text.indexOf(warning.text);
      while (offset >= 0) {
        decorations.push(
          Decoration.inline(
            position + offset,
            position + offset + warning.text.length,
            {
              class: "kv-writing-quality-warning",
              "data-quality-warning": warning.title,
              title: `${warning.title}：${warning.recommendation}`,
            },
          ),
        );
        offset = node.text.indexOf(warning.text, offset + warning.text.length);
      }
    }
  });
  return DecorationSet.create(doc, decorations);
}

export const WritingQualityHighlight = Extension.create<
  Record<string, never>,
  QualityWarningStorage
>({
  name: "writingQualityHighlight",

  addStorage() {
    return { visible: true, warnings: [] };
  },

  addCommands() {
    return {
      setWritingQualityWarningVisibility:
        (visible) =>
        ({ editor }) => {
          this.storage.visible = visible;
          editor.view.dispatch(
            editor.state.tr.setMeta(qualityWarningPluginKey, true),
          );
          return true;
        },
      setWritingQualityWarnings:
        (warnings) =>
        ({ editor }) => {
          this.storage.warnings = warnings;
          editor.view.dispatch(
            editor.state.tr.setMeta(qualityWarningPluginKey, true),
          );
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: qualityWarningPluginKey,
        props: {
          decorations(state) {
            return qualityWarningPluginKey.getState(state);
          },
        },
        state: {
          apply(transaction, previous, _oldState, state) {
            if (
              transaction.docChanged ||
              transaction.getMeta(qualityWarningPluginKey)
            ) {
              return decorationsFor(state.doc, storage);
            }
            return previous.map(transaction.mapping, transaction.doc);
          },
          init(_config, state) {
            return decorationsFor(state.doc, storage);
          },
        },
      }),
    ];
  },
});
