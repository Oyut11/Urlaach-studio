"use client";

import { useWorkspace, type CopilotTab } from "@/generation/stores/workspace";
import { useT } from "@/i18n";

import { ChatView, DirectorView, ProjectBriefView } from "./studio-views";

export function CopilotDrawer() {
  const t = useT();
  const copilotOpen = useWorkspace((s) => s.copilotOpen);
  const copilotTab = useWorkspace((s) => s.copilotTab);
  const setCopilotTab = useWorkspace((s) => s.setCopilotTab);
  const setCopilotOpen = useWorkspace((s) => s.setCopilotOpen);

  if (!copilotOpen) return null;

  const tabs: Array<{ id: CopilotTab; label: string }> = [
    { id: "brief", label: t.canvas.assistantBrief },
    { id: "director", label: t.canvas.assistantDirector },
    { id: "chat", label: t.canvas.assistantChat },
  ];

  return (
    <aside
      className="cm-drawer"
      aria-label={t.canvas.assistantTitle}
      data-tour="copilot-drawer"
    >
      <div className="cm-drawer-head">
        <span className="cm-drawer-title">{t.canvas.assistantTitle}</span>
        <button
          type="button"
          className="cm-icon-btn"
          aria-label={t.canvas.cancel}
          onClick={() => setCopilotOpen(false)}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="cm-drawer-tabs" role="tablist" aria-label={t.canvas.assistantTitle}>
        {tabs.map((tab) => {
          const active = copilotTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className="cm-drawer-tab"
              data-active={active}
              onClick={() => setCopilotTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="cm-drawer-body">
        {copilotTab === "brief" && <ProjectBriefView />}
        {copilotTab === "director" && <DirectorView />}
        {copilotTab === "chat" && <ChatView />}
      </div>
    </aside>
  );
}
