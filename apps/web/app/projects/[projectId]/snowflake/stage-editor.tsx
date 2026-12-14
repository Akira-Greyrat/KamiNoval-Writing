"use client";

import { useMemo, useState, useTransition } from "react";

interface StageEditorProps {
  projectId: string;
  stage: 1 | 2;
  initialValue: string;
  saveAction: (formData: FormData) => void | Promise<void>;
  generateSuggestionsAction: (formData: FormData) => Promise<{
    suggestions: { value: string }[];
    error?: string;
  }>;
}

function getSuggestionLabel(stage: 1 | 2) {
  return stage === 1 ? "\u4e00\u53e5\u8bdd\u5019\u9009" : "\u6bb5\u843d\u5019\u9009";
}

function getTextareaLabel(stage: 1 | 2) {
  return stage === 1 ? "\u4e00\u53e5\u8bdd\u6982\u8ff0" : "\u4e00\u6bb5\u5f0f\u6982\u8981";
}

function getTextareaPlaceholder(stage: 1 | 2) {
  return stage === 1
    ? "\u7528\u4e00\u53e5\u8bdd\u6293\u4f4f\u8fd9\u4e2a\u6545\u4e8b\u7684\u6838\u5fc3\u51b2\u7a81\u548c\u5438\u5f15\u529b\u3002"
    : "\u628a\u8bbe\u5b9a\u6269\u5c55\u6210\u8d77\u56e0\u3001\u51b2\u7a81\u3001\u538b\u529b\u5347\u7ea7\u548c\u8d4c\u6ce8\u3002";
}

function getButtonLabel(stage: 1 | 2) {
  return stage === 1 ? "\u4fdd\u5b58\u7b2c 1 \u9636\u6bb5" : "\u4fdd\u5b58\u7b2c 2 \u9636\u6bb5";
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50";
const editorFieldClassName =
  "w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none placeholder:text-slate-500 focus:border-amber-300";

export function SnowflakeStageEditor(props: StageEditorProps) {
  const { projectId, stage, initialValue, saveAction, generateSuggestionsAction } = props;
  const [draft, setDraft] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<Array<{ value: string }>>([]);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isGenerating, startGenerating] = useTransition();

  const canGenerate = useMemo(() => {
    return stage === 1 || draft.trim().length > 0;
  }, [draft, stage]);

  const helperText =
    stage === 1
      ? "\u5148\u5199\u4e00\u4e2a\u8349\u7a3f\uff0c\u6216\u751f\u6210 2-3 \u6761\u4e00\u53e5\u8bdd\u94a9\u5b50\uff0c\u518d\u6311\u4e00\u6761\u7ee7\u7eed\u6253\u78e8\u3002"
      : "\u7b2c 2 \u9636\u6bb5\u4f1a\u628a\u5f53\u524d\u65b9\u5411\u6269\u5c55\u6210\u6bb5\u843d\u5019\u9009\u3002\u201c\u5e94\u7528\u201d\u53ea\u4f1a\u8986\u76d6\u7f16\u8f91\u6846\uff0c\u4ecd\u9700\u624b\u52a8\u4fdd\u5b58\u3002";

  function handleGenerateSuggestions() {
    setErrorMessage("");

    startGenerating(async () => {
      const formData = new FormData();
      formData.set("projectId", projectId);
      formData.set("stage", String(stage));
      formData.set("draft", draft);

      const result = await generateSuggestionsAction(formData);

      if (result.error) {
        setSuggestions([]);
        setErrorMessage(result.error);
        return;
      }

      setSuggestions(result.suggestions);
    });
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="rounded-[24px] border border-slate-700/70 bg-slate-950/35 p-5">
        <p className="text-xs uppercase tracking-[0.24em] text-slate-500">
          {"\u5f15\u5bfc\u5199\u4f5c"}
        </p>
        <p className="mt-2 text-sm leading-7 text-slate-300">{helperText}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerateSuggestions}
            disabled={!canGenerate || isGenerating}
            className={quietButtonClassName}
          >
            {isGenerating ? "\u751f\u6210\u4e2d..." : "\u751f\u6210 AI \u5efa\u8bae"}
          </button>
        </div>
      </div>

      {stage === 2 && !canGenerate ? (
        <div className="rounded-[20px] border border-dashed border-slate-700 bg-slate-950/40 p-4 text-sm leading-6 text-slate-400">
          {
            "\u5148\u5b8c\u6210\u7b2c 1 \u9636\u6bb5\uff0c\u6216\u5148\u7c98\u8d34\u4e00\u53e5\u8bdd\u6982\u8ff0\uff0c\u518d\u751f\u6210\u7b2c 2 \u9636\u6bb5\u5efa\u8bae\u3002"
          }
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-[20px] border border-rose-500/40 bg-rose-500/10 p-4 text-sm leading-6 text-rose-100">
          {errorMessage}
        </div>
      ) : null}

      {suggestions.length > 0 ? (
        <div className="rounded-[24px] border border-slate-700/70 bg-slate-950/35 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.28em] text-amber-300">
              {getSuggestionLabel(stage)}
            </p>
            <span className="text-xs text-slate-500">
              {"\u53ea\u4f1a\u586b\u5165\u7f16\u8f91\u6846\uff0c\u4e0d\u4f1a\u81ea\u52a8\u4fdd\u5b58"}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {suggestions.map((suggestion, index) => (
              <div
                key={`${stage}-${index}-${suggestion.value.slice(0, 24)}`}
                className="rounded-[20px] border border-slate-700/70 bg-slate-950/50 p-4 transition hover:border-amber-300/20"
              >
                <p className="text-sm leading-6 text-slate-200">{suggestion.value}</p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setDraft(suggestion.value)}
                    className={primaryButtonClassName}
                  >
                    {"\u5e94\u7528\u5230\u7f16\u8f91\u5668"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <form action={saveAction} className="space-y-4">
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="stage" value={String(stage)} />

        <label className="block">
          <span className="mb-2 block text-sm text-slate-300">{getTextareaLabel(stage)}</span>
          <textarea
            name={stage === 1 ? "stage1OneSentence" : "stage2OneParagraph"}
            rows={stage === 1 ? 4 : 8}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={getTextareaPlaceholder(stage)}
            className={editorFieldClassName}
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButtonClassName}>
            {getButtonLabel(stage)}
          </button>
        </div>
      </form>
    </div>
  );
}
