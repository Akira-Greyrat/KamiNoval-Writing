import type { NovelAgentSettings } from "@kaminoval/domain";

interface NovelAgentSettingsFormProps {
  action: (formData: FormData) => Promise<void> | void;
  settings: NovelAgentSettings;
}

const inputClassName =
  "w-full rounded-[14px] border border-sky-200/80 bg-white/85 px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

export function NovelAgentSettingsForm({
  action,
  settings,
}: NovelAgentSettingsFormProps) {
  return (
    <form action={action} className="kv-project-settings-form">
      <section className="kv-project-settings-card">
        <div className="kv-project-settings-card__head">
          <span>Novel Agent</span>
          <h2>小说智能体</h2>
          <p>
            控制右侧 AI 对话框的长篇小说工作流：自动读取项目档案、生成剧情选项、
            审校修订正文，并在任务结束后询问是否更新项目结构。
          </p>
        </div>

        <label className="kv-project-settings-toggle">
          <input
            name="enabled"
            type="checkbox"
            value="1"
            defaultChecked={settings.enabled}
          />
          <span>
            <strong>启用小说智能体</strong>
            <em>开启后，写作助手会显示“生成剧情分支 / 审校 / 修订”等项目上下文动作。</em>
          </span>
        </label>

        <label className="kv-project-settings-toggle">
          <input
            name="autoMaintainProject"
            type="checkbox"
            value="1"
            defaultChecked={settings.autoMaintainProject}
          />
          <span>
            <strong>自动维护项目档案</strong>
            <em>开启自动维护后，低/中风险档案更新可自动写入；高风险仍需确认。</em>
          </span>
        </label>

        <div className="kv-project-settings-grid">
          <label>
            <span>最大上下文字符数</span>
            <input
              className={inputClassName}
              defaultValue={settings.maxContextCharacters}
              max={64000}
              min={4000}
              name="maxContextCharacters"
              step={1000}
              type="number"
            />
          </label>

          <label>
            <span>默认选项数量</span>
            <input
              className={inputClassName}
              defaultValue={settings.defaultOptionCount}
              max={6}
              min={1}
              name="defaultOptionCount"
              step={1}
              type="number"
            />
          </label>
        </div>

        <input
          name="automationMode"
          type="hidden"
          value={settings.autoMaintainProject ? "auto-safe-artifacts" : "confirm-artifacts"}
        />

        <div className="kv-project-settings-actions">
          <button type="submit">保存小说智能体设置</button>
        </div>
      </section>
    </form>
  );
}
