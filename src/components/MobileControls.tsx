import { useRef, useState } from 'react';
import type { ControlInputs } from '../types/flight';

interface MobileControlsProps {
  inputsRef: React.MutableRefObject<ControlInputs>;
  throttlePct: number;
  onSetThrottle: (value: number) => void;
}

/**
 * Touch-friendly virtual flight yoke (pitch/roll), rudder buttons (A/D),
 * and throttle slider (W/S) for mobile and tablet pilots.
 */
export function MobileControls({ inputsRef, throttlePct, onSetThrottle }: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    // Right = +roll, Down = pull back (+pitch nose up), matching real yoke feel
    inputsRef.current.roll = dx / maxR;
    inputsRef.current.pitch = dy / maxR;
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    inputsRef.current.roll = 0;
    inputsRef.current.pitch = 0;
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-30 flex items-end justify-between px-4 sm:px-6">
      {/* Left: Rudder + Throttle */}
      <div className="pointer-events-auto flex flex-col gap-2.5 items-start">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => { inputsRef.current.yaw = -1; }}
            onPointerUp={() => { inputsRef.current.yaw = 0; }}
            onPointerLeave={() => { inputsRef.current.yaw = 0; }}
            onPointerCancel={() => { inputsRef.current.yaw = 0; }}
            className="w-11 h-11 rounded-lg bg-[#070f1d]/85 border border-white/20 text-xs font-mono-hud text-white active:bg-[#f5b400] active:text-[#061224]"
          >
            L
          </button>
          <button
            type="button"
            onPointerDown={() => { inputsRef.current.yaw = 1; }}
            onPointerUp={() => { inputsRef.current.yaw = 0; }}
            onPointerLeave={() => { inputsRef.current.yaw = 0; }}
            onPointerCancel={() => { inputsRef.current.yaw = 0; }}
            className="w-11 h-11 rounded-lg bg-[#070f1d]/85 border border-white/20 text-xs font-mono-hud text-white active:bg-[#f5b400] active:text-[#061224]"
          >
            R
          </button>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#070f1d]/85 border border-white/20 flex items-center gap-2">
          <span className="text-[10px] font-mono-hud text-slate-300">THR</span>
          <input
            type="range"
            min={0}
            max={100}
            value={throttlePct}
            onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
            className="cockpit-slider w-24"
          />
          <span className="text-[11px] font-mono-hud text-[#f5b400] w-8 text-right">
            {throttlePct}%
          </span>
        </div>
      </div>

      {/* Right: Virtual Yoke Pad */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative w-28 h-28 rounded-full bg-[#070f1d]/80 border border-white/22 touch-none flex items-center justify-center"
      >
        <div className="absolute inset-x-4 h-px bg-white/15" />
        <div className="absolute inset-y-4 w-px bg-white/15" />
        <div
          className="w-11 h-11 rounded-full bg-[#f5b400]/90 border-2 border-[#070f1d] shadow-md transition-transform duration-75"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>
    </div>
  );
}
