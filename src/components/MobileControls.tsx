import { useRef, useState } from 'react';
import type { ControlInputs } from '../types/flight';

interface MobileControlsProps {
  inputsRef: React.MutableRefObject<ControlInputs>;
  throttlePct: number;
  onSetThrottle: (value: number) => void;
}

/**
 * Multi-touch virtual flight controls designed for portrait and landscape phones:
 * - Left thumb: Rudder / nosewheel steering (L / R) + tactile throttle slider
 * - Right thumb: Smooth self-centering virtual yoke (pitch & roll)
 * Supports independent pointer IDs so both thumbs work simultaneously.
 */
export function MobileControls({ inputsRef, throttlePct, onSetThrottle }: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const leftYawPointerId = useRef<number | null>(null);
  const rightYawPointerId = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.35;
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

  const resetStick = (pointerId?: number) => {
    if (pointerId !== undefined && stickPointerId.current !== pointerId) return;
    stickPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    inputsRef.current.roll = 0;
    inputsRef.current.pitch = 0;
  };

  const releaseYaw = (side: 'left' | 'right', pointerId: number) => {
    if (side === 'left' && leftYawPointerId.current === pointerId) {
      leftYawPointerId.current = null;
      inputsRef.current.yaw = rightYawPointerId.current !== null ? 1 : 0;
    } else if (side === 'right' && rightYawPointerId.current === pointerId) {
      rightYawPointerId.current = null;
      inputsRef.current.yaw = leftYawPointerId.current !== null ? -1 : 0;
    }
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-25 flex items-end justify-between px-3 sm:px-6"
      style={{
        bottom: 'calc(max(12px, env(safe-area-inset-bottom)) + 96px)',
        paddingLeft: 'max(12px, env(safe-area-inset-left))',
        paddingRight: 'max(12px, env(safe-area-inset-right))',
      }}
    >
      {/* Left Thumb Cluster: Rudder / Nosewheel + Throttle */}
      <div className="pointer-events-auto flex flex-col gap-2 items-start">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Rudder Left"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              leftYawPointerId.current = e.pointerId;
              inputsRef.current.yaw = -1;
            }}
            onPointerUp={(e) => releaseYaw('left', e.pointerId)}
            onPointerCancel={(e) => releaseYaw('left', e.pointerId)}
            className="w-12 h-11 rounded-xl bg-[#08111f]/85 border border-white/18 text-xs font-mono-hud font-semibold text-white active:bg-sky-400 active:text-[#05101f] active:border-sky-300 shadow-lg touch-none select-none"
          >
            L
          </button>
          <button
            type="button"
            aria-label="Rudder Right"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              rightYawPointerId.current = e.pointerId;
              inputsRef.current.yaw = 1;
            }}
            onPointerUp={(e) => releaseYaw('right', e.pointerId)}
            onPointerCancel={(e) => releaseYaw('right', e.pointerId)}
            className="w-12 h-11 rounded-xl bg-[#08111f]/85 border border-white/18 text-xs font-mono-hud font-semibold text-white active:bg-sky-400 active:text-[#05101f] active:border-sky-300 shadow-lg touch-none select-none"
          >
            R
          </button>
        </div>

        <div className="px-3 py-2 rounded-xl bg-[#08111f]/85 border border-white/18 shadow-lg flex items-center gap-2.5">
          <span className="text-[10px] font-mono-hud text-slate-300">THR</span>
          <input
            type="range"
            min={0}
            max={100}
            value={throttlePct}
            aria-label="Touch throttle"
            onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
            className="cockpit-slider w-24 sm:w-28"
          />
          <span className="text-[11px] font-mono-hud font-semibold text-sky-300 w-9 text-right">
            {throttlePct}%
          </span>
        </div>
      </div>

      {/* Right Thumb Cluster: Virtual Yoke Pad */}
      <div
        ref={padRef}
        role="application"
        aria-label="Virtual pitch and roll flight yoke"
        onPointerDown={(e) => {
          stickPointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => resetStick(e.pointerId)}
        onPointerCancel={(e) => resetStick(e.pointerId)}
        className="pointer-events-auto relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#08111f]/78 border border-white/20 shadow-lg touch-none flex items-center justify-center select-none"
      >
        <div className="absolute inset-x-4 h-px bg-white/15 pointer-events-none" />
        <div className="absolute inset-y-4 w-px bg-white/15 pointer-events-none" />
        <span className="absolute top-1.5 text-[8px] font-mono-hud text-slate-400/80 pointer-events-none">
          DN
        </span>
        <span className="absolute bottom-1.5 text-[8px] font-mono-hud text-slate-400/80 pointer-events-none">
          UP
        </span>
        <div
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-sky-400/90 border-2 border-[#05101f] shadow-md transition-transform duration-75 pointer-events-none"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>
    </div>
  );
}
