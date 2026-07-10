import { useEffect, useRef } from "react";
import type { JSX } from "react";

export type GuideOverlayPlacement = "top" | "right" | "bottom" | "left";

export type GuideOverlayStep = {
  targetId: string;
  instruction: string;
  placement?: GuideOverlayPlacement;
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type TooltipRect = Rect & {
  placement: GuideOverlayPlacement;
};

const targetPadding = 10;
const targetSafetyGap = 4;
const viewportMargin = 16;
const tooltipGap = 18;
const tooltipPadding = 14;
const tooltipRadius = 14;
const tooltipMaxWidth = 300;
const tooltipMinWidth = 220;

export function findGuideTarget(targetId: string): HTMLElement | null {
  if (!targetId) {
    return null;
  }

  const targets = document.querySelectorAll("[data-guide-id]");

  for (const target of targets) {
    if (target instanceof HTMLElement && target.dataset.guideId === targetId) {
      return target;
    }
  }

  return null;
}

export function GuideOverlay(props: {
  step: GuideOverlayStep | null;
  onDismiss: () => void;
  onMissingTarget: (targetId: string) => void;
  onTargetClick?: (targetId: string) => void;
  allowInteractionWithin?: string;
}): JSX.Element | null {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetId = props.step?.targetId;

  // Scroll the highlighted target into view when a new step's target appears,
  // so the spotlight is never off-screen (the rAF loop then tracks it as it moves).
  useEffect(() => {
    if (!targetId) {
      return undefined;
    }
    let settled = false;
    const timer = window.setInterval(() => {
      const element = findGuideTarget(targetId);
      if (element) {
        const rect = element.getBoundingClientRect();
        const offscreen = rect.top < 16 || rect.bottom > window.innerHeight - 16 || rect.left < 0 || rect.right > window.innerWidth;
        if (offscreen) {
          element.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
        }
        settled = true;
        window.clearInterval(timer);
      }
    }, 100);
    // Give late-rendering targets up to ~2.5s to appear.
    const stopTimer = window.setTimeout(() => { if (!settled) window.clearInterval(timer); }, 2500);
    return () => { window.clearInterval(timer); window.clearTimeout(stopTimer); };
  }, [targetId]);

  useEffect(() => {
    if (!props.step) {
      return undefined;
    }

    const step = props.step;
    const canvas = canvasRef.current;

    if (!canvas) {
      props.onMissingTarget(step.targetId);
      return undefined;
    }

    const context = canvas.getContext("2d");

    if (!context) {
      props.onMissingTarget(step.targetId);
      return undefined;
    }

    let frameId = 0;
    let hasReportedMissingTarget = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const draw = (timestamp: number) => {
      const target = findGuideTarget(step.targetId);

      if (!target || target.getClientRects().length === 0) {
        if (!hasReportedMissingTarget) {
          hasReportedMissingTarget = true;
          props.onMissingTarget(step.targetId);
        }

        return;
      }

      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;

      canvas.width = Math.round(viewportWidth * dpr);
      canvas.height = Math.round(viewportHeight * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, viewportWidth, viewportHeight);

      const targetRect = target.getBoundingClientRect();
      const paddedTarget = {
        x: Math.max(8, targetRect.left - targetPadding),
        y: Math.max(8, targetRect.top - targetPadding),
        width: Math.max(0, Math.min(viewportWidth - 8, targetRect.right + targetPadding) - Math.max(8, targetRect.left - targetPadding)),
        height: Math.max(0, Math.min(viewportHeight - 8, targetRect.bottom + targetPadding) - Math.max(8, targetRect.top - targetPadding))
      };

      context.fillStyle = "rgba(15, 23, 42, 0.66)";
      context.fillRect(0, 0, viewportWidth, viewportHeight);
      context.clearRect(
        paddedTarget.x - targetSafetyGap,
        paddedTarget.y - targetSafetyGap,
        paddedTarget.width + targetSafetyGap * 2,
        paddedTarget.height + targetSafetyGap * 2
      );

      const pulse = reducedMotion.matches ? 0 : (Math.sin(timestamp / 260) + 1) / 2;
      const ringWidth = reducedMotion.matches ? 4 : 3 + pulse * 3;
      const ringOpacity = reducedMotion.matches ? 1 : 0.75 + pulse * 0.25;

      context.save();
      context.globalAlpha = ringOpacity;
      context.lineWidth = ringWidth;
      context.strokeStyle = "#60a5fa";
      drawRoundedRect(context, paddedTarget.x, paddedTarget.y, paddedTarget.width, paddedTarget.height, 16);
      context.stroke();
      context.lineWidth = Math.max(2, ringWidth - 1);
      context.strokeStyle = "#2563eb";
      drawRoundedRect(context, paddedTarget.x + 3, paddedTarget.y + 3, Math.max(0, paddedTarget.width - 6), Math.max(0, paddedTarget.height - 6), 13);
      context.stroke();
      context.restore();

      const tooltipWidth = Math.min(tooltipMaxWidth, Math.max(tooltipMinWidth, viewportWidth - viewportMargin * 2));
      context.font = "500 14px Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif";
      const instructionLines = wrapCanvasText(context, step.instruction, tooltipWidth - tooltipPadding * 2);
      const tooltipHeight = tooltipPadding * 2 + 18 + 8 + instructionLines.length * 20;
      const tooltip = chooseTooltipRect(paddedTarget, {
        width: tooltipWidth,
        height: tooltipHeight,
        viewportWidth,
        viewportHeight,
        preferredPlacement: step.placement
      });

      drawArrow(context, tooltip, paddedTarget);

      context.save();
      context.fillStyle = "#ffffff";
      drawRoundedRect(context, tooltip.x, tooltip.y, tooltip.width, tooltip.height, tooltipRadius);
      context.fill();
      context.lineWidth = 1;
      context.strokeStyle = "rgba(37, 99, 235, 0.28)";
      context.stroke();

      context.fillStyle = "#2563eb";
      context.font = "700 12px Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif";
      context.textBaseline = "top";
      context.fillText("Guide".toUpperCase(), tooltip.x + tooltipPadding, tooltip.y + tooltipPadding);

      context.fillStyle = "#0f172a";
      context.font = "500 14px Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif";
      instructionLines.forEach((line, index) => {
        context.fillText(line, tooltip.x + tooltipPadding, tooltip.y + tooltipPadding + 26 + index * 20);
      });
      context.restore();

      frameId = window.requestAnimationFrame(draw);
    };

    frameId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [props]);

  useEffect(() => {
    if (!props.step) {
      return undefined;
    }

    const step = props.step;
    const captureOptions: AddEventListenerOptions = { capture: true };
    const blockedEvents = ["pointerdown", "mousedown", "click", "touchstart"] as const;
    const blockOutsideTarget = (event: Event) => {
      const target = findGuideTarget(step.targetId);
      const interactionTarget = event.target;

      if (target && interactionTarget instanceof Node && target.contains(interactionTarget)) {
        if (event.type === "click") {
          props.onTargetClick?.(step.targetId);
        }

        return;
      }

      if (
        props.allowInteractionWithin &&
        interactionTarget instanceof Element &&
        interactionTarget.closest(props.allowInteractionWithin)
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        props.onDismiss();
      }
    };

    for (const eventName of blockedEvents) {
      document.addEventListener(eventName, blockOutsideTarget, captureOptions);
    }

    document.addEventListener("keydown", dismissOnEscape, captureOptions);

    return () => {
      for (const eventName of blockedEvents) {
        document.removeEventListener(eventName, blockOutsideTarget, captureOptions);
      }

      document.removeEventListener("keydown", dismissOnEscape, captureOptions);
    };
  }, [props]);

  if (!props.step) {
    return null;
  }

  return <canvas className="guide-canvas" ref={canvasRef} aria-hidden="true" />;
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const safeRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.lineTo(x + width - safeRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  context.lineTo(x + width, y + height - safeRadius);
  context.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  context.lineTo(x + safeRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  context.lineTo(x, y + safeRadius);
  context.quadraticCurveTo(x, y, x + safeRadius, y);
  context.closePath();
}

function wrapCanvasText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return [""];
  }

  const lines: string[] = [];
  let currentLine = words[0];

  for (const word of words.slice(1)) {
    const candidate = `${currentLine} ${word}`;

    if (context.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }

  lines.push(currentLine);
  return lines;
}

function chooseTooltipRect(
  target: Rect,
  options: {
    width: number;
    height: number;
    viewportWidth: number;
    viewportHeight: number;
    preferredPlacement?: GuideOverlayPlacement;
  }
): TooltipRect {
  const fallbackOrder: GuideOverlayPlacement[] = ["bottom", "right", "top", "left"];
  const order: GuideOverlayPlacement[] = options.preferredPlacement
    ? [options.preferredPlacement, ...fallbackOrder].filter(
        (placement, index, placements): placement is GuideOverlayPlacement => placements.indexOf(placement) === index
      )
    : fallbackOrder;

  const enoughSpace = (placement: GuideOverlayPlacement) => {
    switch (placement) {
      case "top":
        return target.y - tooltipGap - options.height >= viewportMargin;
      case "right":
        return target.x + target.width + tooltipGap + options.width <= options.viewportWidth - viewportMargin;
      case "bottom":
        return target.y + target.height + tooltipGap + options.height <= options.viewportHeight - viewportMargin;
      case "left":
        return target.x - tooltipGap - options.width >= viewportMargin;
      default:
        return false;
    }
  };

  const placement = order.find(enoughSpace) ?? order[0];
  const targetCenterX = target.x + target.width / 2;
  const targetCenterY = target.y + target.height / 2;
  let x = targetCenterX - options.width / 2;
  let y = target.y + target.height + tooltipGap;

  if (placement === "top") {
    y = target.y - tooltipGap - options.height;
  } else if (placement === "right") {
    x = target.x + target.width + tooltipGap;
    y = targetCenterY - options.height / 2;
  } else if (placement === "left") {
    x = target.x - tooltipGap - options.width;
    y = targetCenterY - options.height / 2;
  }

  return {
    x: Math.min(Math.max(viewportMargin, x), options.viewportWidth - viewportMargin - options.width),
    y: Math.min(Math.max(viewportMargin, y), options.viewportHeight - viewportMargin - options.height),
    width: options.width,
    height: options.height,
    placement
  };
}

function drawArrow(context: CanvasRenderingContext2D, tooltip: TooltipRect, target: Rect): void {
  const tooltipCenterX = tooltip.x + tooltip.width / 2;
  const tooltipCenterY = tooltip.y + tooltip.height / 2;
  const targetCenterX = target.x + target.width / 2;
  const targetCenterY = target.y + target.height / 2;

  let startX = tooltipCenterX;
  let startY = tooltipCenterY;
  let endX = targetCenterX;
  let endY = targetCenterY;

  if (tooltip.placement === "top") {
    startY = tooltip.y + tooltip.height;
    endY = target.y;
  } else if (tooltip.placement === "right") {
    startX = tooltip.x;
    endX = target.x + target.width;
  } else if (tooltip.placement === "bottom") {
    startY = tooltip.y;
    endY = target.y + target.height;
  } else {
    startX = tooltip.x + tooltip.width;
    endX = target.x;
  }

  context.save();
  context.strokeStyle = "#60a5fa";
  context.fillStyle = "#60a5fa";
  context.lineWidth = 3;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo(endX, endY);
  context.stroke();

  const angle = Math.atan2(endY - startY, endX - startX);
  const arrowLength = 10;
  context.beginPath();
  context.moveTo(endX, endY);
  context.lineTo(endX - arrowLength * Math.cos(angle - Math.PI / 6), endY - arrowLength * Math.sin(angle - Math.PI / 6));
  context.lineTo(endX - arrowLength * Math.cos(angle + Math.PI / 6), endY - arrowLength * Math.sin(angle + Math.PI / 6));
  context.closePath();
  context.fill();
  context.restore();
}
