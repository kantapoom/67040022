import React, { useRef, useState } from 'react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onDash: () => void;
  onReload: () => void;
  dashReady: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMove,
  onDash,
  onReload,
  dashReady,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const updateFromEvent = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 14;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromEvent(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromEvent(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex items-end justify-between px-5 md:hidden">
      {/* Virtual movement joystick */}
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="pointer-events-auto relative h-28 w-28 rounded-full border border-[#f4efe6]/25 bg-[#161e1b]/65 backdrop-blur-xs touch-none"
      >
        <div
          className="absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f5b851]/70 bg-[#f5b851]/35"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
      </div>

      {/* Action buttons */}
      <div className="pointer-events-auto flex flex-col gap-3">
        <button
          type="button"
          onClick={onDash}
          disabled={!dashReady}
          className={`btn-game h-12 rounded-xl border px-5 text-sm font-medium whitespace-nowrap shrink-0 ${
            dashReady
              ? 'border-[#f5b851] bg-[#f5b851] text-[#171d1a]'
              : 'border-[#f4efe6]/20 bg-[#1b2320]/70 text-[#f4efe6]/45'
          }`}
        >
          แดช
        </button>
        <button
          type="button"
          onClick={onReload}
          className="btn-game h-12 rounded-xl border border-[#f4efe6]/30 bg-[#1b2320]/80 px-5 text-sm font-medium text-[#f4efe6] whitespace-nowrap shrink-0"
        >
          รีโหลด
        </button>
      </div>
    </div>
  );
};
