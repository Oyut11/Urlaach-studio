import type { StudioElement } from "@/generation/stores/elements";
import type { StoryboardShot } from "@/generation/stores/storyboard";

export type WirePath = {
  d: string;
  tone: "idle" | "active" | "master";
};

export type ShotStage = "planned" | "review" | "video" | "done";

export function getShotStage(shot: Pick<StoryboardShot, "keyframeUrl" | "keyframeApproved" | "videoUrl">): ShotStage {
  if (!shot.keyframeUrl) return "planned";
  if (!shot.keyframeApproved) return "review";
  if (!shot.videoUrl) return "video";
  return "done";
}

/**
 * Pure DOM-port geometry computation for cubic Bezier connectors between
 * @Element cards, sequential Shot cards, and the Final Master card.
 */
export function computeCanvasWires(params: {
  stage: HTMLDivElement | null;
  zoom: number;
  elements: StudioElement[];
  shots: StoryboardShot[];
  selectedHandle: string | null;
}): WirePath[] {
  const { stage, zoom, elements, shots, selectedHandle } = params;
  if (!stage || shots.length === 0) return [];

  const stageRect = stage.getBoundingClientRect();
  const scale = zoom || 1;

  const portCenter = (selector: string): { x: number; y: number } | null => {
    const node = stage.querySelector<HTMLElement>(selector);
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return {
      x: (r.left - stageRect.left + r.width / 2) / scale,
      y: (r.top - stageRect.top + r.height / 2) / scale,
    };
  };

  const paths: WirePath[] = [];

  for (const el of elements) {
    const p1 = portCenter(`[data-port-el-out="${el.id}"]`);
    if (!p1) continue;
    const isActive = selectedHandle === el.handle;
    for (const sh of shots) {
      if (!sh.prompt.toLowerCase().includes(`@${el.handle.toLowerCase()}`)) continue;
      const p2 = portCenter(`[data-port-shot-in="${sh.id}"]`);
      if (!p2) continue;
      const dx = Math.max(36, Math.abs(p2.x - p1.x) * 0.5);
      paths.push({
        d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
        tone: isActive ? "active" : "idle",
      });
    }
  }

  for (let i = 0; i < shots.length - 1; i++) {
    const p1 = portCenter(`[data-port-shot-out="${shots[i]!.id}"]`);
    const p2 = portCenter(`[data-port-shot-in="${shots[i + 1]!.id}"]`);
    if (!p1 || !p2) continue;
    const dx = Math.max(24, Math.abs(p2.x - p1.x) * 0.5);
    paths.push({
      d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
      tone: "idle",
    });
  }

  const lastShot = shots[shots.length - 1];
  if (lastShot) {
    const p1 = portCenter(`[data-port-shot-out="${lastShot.id}"]`);
    const p2 = portCenter(`[data-port-master-in="master"]`);
    if (p1 && p2) {
      const dx = Math.max(28, Math.abs(p2.x - p1.x) * 0.5);
      paths.push({
        d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
        tone: shots.some((s) => Boolean(s.videoUrl)) ? "master" : "idle",
      });
    }
  }

  return paths;
}
