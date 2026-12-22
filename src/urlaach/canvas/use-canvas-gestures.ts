"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useCanvasState } from "@/generation/stores/canvas";

/**
 * Encapsulates Space/middle-click viewport panning and Wave 3 per-node freeform dragging
 * cleanly against the dedicated `useCanvasState` store.
 */
export function useCanvasGestures(projectId: string) {
  const canvasView = useCanvasState((s) => s.canvasView);
  const setCanvasView = useCanvasState((s) => s.setCanvasView);
  const nodePositionsByProject = useCanvasState((s) => s.nodePositions);
  const setNodePosition = useCanvasState((s) => s.setNodePosition);

  const projectNodePos = useMemo(
    () => nodePositionsByProject[projectId] ?? {},
    [nodePositionsByProject, projectId],
  );

  const [spaceDown, setSpaceDown] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  const panStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const nodeDragRef = useRef<{
    nodeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") setSpaceDown(true);
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") setSpaceDown(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  function onViewportPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!(spaceDown || e.button === 1)) return;
    e.preventDefault();
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: canvasView.panX,
      origY: canvasView.panY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onViewportPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!panStateRef.current.active) return;
    setCanvasView({
      panX: panStateRef.current.origX + (e.clientX - panStateRef.current.startX),
      panY: panStateRef.current.origY + (e.clientY - panStateRef.current.startY),
    });
  }

  function onViewportPointerUp() {
    panStateRef.current.active = false;
  }

  function startNodeDrag(nodeId: string, e: React.PointerEvent<HTMLElement>) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "BUTTON" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.button !== 0) return;
    e.stopPropagation();
    const cur = projectNodePos[nodeId] ?? { x: 0, y: 0 };
    nodeDragRef.current = {
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
    };
    setDraggingNodeId(nodeId);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveNodeDrag(e: React.PointerEvent<HTMLElement>) {
    const drag = nodeDragRef.current;
    if (!drag) return;
    const scale = canvasView.zoom || 1;
    setNodePosition(projectId, drag.nodeId, {
      x: drag.origX + (e.clientX - drag.startX) / scale,
      y: drag.origY + (e.clientY - drag.startY) / scale,
    });
  }

  function endNodeDrag() {
    nodeDragRef.current = null;
    setDraggingNodeId(null);
  }

  return {
    canvasView,
    projectNodePos,
    spaceDown,
    draggingNodeId,
    onViewportPointerDown,
    onViewportPointerMove,
    onViewportPointerUp,
    startNodeDrag,
    moveNodeDrag,
    endNodeDrag,
  };
}
