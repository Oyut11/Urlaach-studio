"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type CanvasViewState = {
  zoom: number;
  panX: number;
  panY: number;
};

export type NodeOffset = {
  x: number;
  y: number;
};

type CanvasStoreState = {
  canvasView: CanvasViewState;
  /** Wave 3 per-project freeform node offsets ({ x, y } relative to auto-arranged lane). */
  nodePositions: Record<string, Record<string, NodeOffset>>;
  setCanvasView: (view: Partial<CanvasViewState>) => void;
  resetCanvasView: () => void;
  setNodePosition: (projectId: string, nodeId: string, pos: NodeOffset) => void;
  resetNodePositions: (projectId: string) => void;
};

export const MIN_CANVAS_ZOOM = 0.5;
export const MAX_CANVAS_ZOOM = 1.5;

const DEFAULT_CANVAS_VIEW: CanvasViewState = { zoom: 1, panX: 0, panY: 0 };

function clampZoom(z: number): number {
  return Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, z));
}

/**
 * Dedicated Canvas viewport & node-offset store, isolated from general workspace
 * navigation so Canvas layout persistence evolves independently.
 */
export const useCanvasState = create<CanvasStoreState>()(
  persist(
    (set) => ({
      canvasView: DEFAULT_CANVAS_VIEW,
      nodePositions: {},
      setCanvasView: (view) =>
        set((s) => ({
          canvasView: {
            zoom: clampZoom(view.zoom ?? s.canvasView.zoom),
            panX: view.panX ?? s.canvasView.panX,
            panY: view.panY ?? s.canvasView.panY,
          },
        })),
      resetCanvasView: () => set({ canvasView: DEFAULT_CANVAS_VIEW }),
      setNodePosition: (projectId, nodeId, pos) =>
        set((s) => ({
          nodePositions: {
            ...s.nodePositions,
            [projectId]: {
              ...(s.nodePositions[projectId] ?? {}),
              [nodeId]: {
                x: Math.round(pos.x),
                y: Math.round(pos.y),
              },
            },
          },
        })),
      resetNodePositions: (projectId) =>
        set((s) => {
          if (!s.nodePositions[projectId]) return s;
          const next = { ...s.nodePositions };
          delete next[projectId];
          return { nodePositions: next };
        }),
    }),
    {
      name: "urlaach-studio.canvas.v1",
      storage: browserStorage(),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CanvasStoreState>;
        return {
          ...current,
          ...p,
          nodePositions:
            p.nodePositions && typeof p.nodePositions === "object"
              ? p.nodePositions
              : current.nodePositions,
          canvasView: {
            zoom:
              typeof p.canvasView?.zoom === "number" && Number.isFinite(p.canvasView.zoom)
                ? clampZoom(p.canvasView.zoom)
                : DEFAULT_CANVAS_VIEW.zoom,
            panX:
              typeof p.canvasView?.panX === "number" && Number.isFinite(p.canvasView.panX)
                ? p.canvasView.panX
                : 0,
            panY:
              typeof p.canvasView?.panY === "number" && Number.isFinite(p.canvasView.panY)
                ? p.canvasView.panY
                : 0,
          },
        };
      },
    },
  ),
);
