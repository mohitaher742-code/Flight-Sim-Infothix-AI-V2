import { Home, Play, RotateCcw } from 'lucide-react';
import { AIRCRAFT_SPEC } from '../data/airports';
import type { HudTelemetry } from '../types/flight';

interface StatusModalProps {
  mode: 'paused' | 'crashed';
  reason?: string | null;
  telemetry: HudTelemetry;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
}

export function StatusModal({
  mode,
  reason,
  telemetry,
  onResume,
  onRestart,
  onHome,
}: StatusModalProps) {
  const isCrash = mode === 'crashed';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040912]/78 p-4">
      <div className="w-full max-w-md rounded-xl bg-[#091323] border border-white/15 p-6 shadow-2xl text-white">
        <div className="text-xs font-mono-hud text-slate-400 mb-1">
          {AIRCRAFT_SPEC.name} · {AIRCRAFT_SPEC.registration}
        </div>
        <h2
          className={`font-display text-2xl font-bold tracking-wide mb-2 ${
            isCrash ? 'text-red-400' : 'text-white'
          }`}
        >
          {isCrash ? 'Terrain Impact' : 'Flight Paused'}
        </h2>
        <p className="text-sm text-slate-300 mb-6">
          {isCrash
            ? reason ?? 'The aircraft contacted terrain outside safe landing parameters.'
            : 'Flight physics and streaming camera are paused.'}
        </p>

        {/* Summary Readout */}
        <div className="grid grid-cols-3 gap-3 mb-6 py-3 border-y border-white/10">
          <div>
            <div className="text-[10px] text-slate-400">DISTANCE</div>
            <div className="font-mono-hud text-base font-semibold">
              {telemetry.distanceNm} <span className="text-xs font-normal text-slate-400">NM</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">ALTITUDE</div>
            <div className="font-mono-hud text-base font-semibold">
              {telemetry.altitudeFt.toLocaleString()} <span className="text-xs font-normal text-slate-400">ft</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">AIRSPEED</div>
            <div className="font-mono-hud text-base font-semibold">
              {telemetry.airspeedKt} <span className="text-xs font-normal text-slate-400">kt</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {!isCrash && (
            <button
              type="button"
              onClick={onResume}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#f5b400] hover:bg-[#ffca2c] text-[#061224] font-display font-bold text-sm cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>Resume</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-sm cursor-pointer transition-colors ${
              isCrash
                ? 'bg-[#f5b400] hover:bg-[#ffca2c] text-[#061224]'
                : 'bg-white/10 hover:bg-white/18 text-white'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isCrash ? 'Relaunch Flight' : 'Restart'}</span>
          </button>
          <button
            type="button"
            onClick={onHome}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-slate-200 text-sm font-medium cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>
        </div>
      </div>
    </div>
  );
}
