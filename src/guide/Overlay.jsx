import { useEffect, useState } from 'react';

const PAD = 6;
const TOOLTIP_W = 280;
const TOOLTIP_H = 110;
const GAP = 16;

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// Full-screen guide overlay: four dim strips surround a "hole" over the target
// element, so the target itself receives real clicks while everything else is
// blocked. A pulsing ring and an arrowed tooltip point at the target.
export default function Overlay({ target, instruction, stepNum, totalSteps }) {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    let raf;
    const tick = () => {
      const r = target.getBoundingClientRect();
      setRect((prev) =>
        prev &&
        prev.top === r.top &&
        prev.left === r.left &&
        prev.width === r.width &&
        prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  if (!rect) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const hole = {
    top: Math.max(rect.top - PAD, 0),
    left: Math.max(rect.left - PAD, 0),
    right: Math.min(rect.left + rect.width + PAD, vw),
    bottom: Math.min(rect.top + rect.height + PAD, vh),
  };
  const holeW = Math.max(hole.right - hole.left, 0);
  const holeH = Math.max(hole.bottom - hole.top, 0);

  let place, tx, ty;
  if (hole.right + GAP + TOOLTIP_W < vw) {
    place = 'right';
    tx = hole.right + GAP;
    ty = clamp((hole.top + hole.bottom) / 2 - TOOLTIP_H / 2, 12, vh - TOOLTIP_H - 12);
  } else if (hole.left - GAP - TOOLTIP_W > 0) {
    place = 'left';
    tx = hole.left - GAP - TOOLTIP_W;
    ty = clamp((hole.top + hole.bottom) / 2 - TOOLTIP_H / 2, 12, vh - TOOLTIP_H - 12);
  } else if (hole.bottom + GAP + TOOLTIP_H < vh) {
    place = 'bottom';
    tx = clamp((hole.left + hole.right) / 2 - TOOLTIP_W / 2, 12, vw - TOOLTIP_W - 12);
    ty = hole.bottom + GAP;
  } else {
    place = 'top';
    tx = clamp((hole.left + hole.right) / 2 - TOOLTIP_W / 2, 12, vw - TOOLTIP_W - 12);
    ty = hole.top - GAP - TOOLTIP_H;
  }

  return (
    <div data-guide-ui>
      <div className="guide-dim" style={{ top: 0, left: 0, width: vw, height: hole.top }} />
      <div
        className="guide-dim"
        style={{ top: hole.bottom, left: 0, width: vw, height: Math.max(vh - hole.bottom, 0) }}
      />
      <div className="guide-dim" style={{ top: hole.top, left: 0, width: hole.left, height: holeH }} />
      <div
        className="guide-dim"
        style={{ top: hole.top, left: hole.right, width: Math.max(vw - hole.right, 0), height: holeH }}
      />
      <div
        className="guide-ring"
        style={{ top: hole.top - 3, left: hole.left - 3, width: holeW + 6, height: holeH + 6 }}
      />
      <div className={`guide-tooltip tt-${place}`} style={{ top: ty, left: tx, width: TOOLTIP_W }}>
        <div className="guide-step-badge">
          Step {stepNum}
          {totalSteps ? ` of ${totalSteps}` : ''}
        </div>
        <div className="guide-instruction">{instruction}</div>
      </div>
    </div>
  );
}
