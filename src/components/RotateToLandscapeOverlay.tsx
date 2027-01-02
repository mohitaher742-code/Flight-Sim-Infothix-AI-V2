import { RotateCw, Smartphone } from 'lucide-react';

interface RotateToLandscapeOverlayProps {
  onRetryLock: () => void;
  onDismiss: () => void;
}

export function RotateToLandscapeOverlay({
  onRetryLock,
  onDismiss,
}: RotateToLandscapeOverlayProps) {
  return (
    <div className="fixed inset-0 z-[100] bg-[#060b14]/96 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white select-none">
      <div className="relative mb-6 w-20 h-20 rounded-2xl bg-[#00a8e8]/15 border border-[#00a8e8]/50 flex items-center justify-center">
        <Smartphone className="w-10 h-10 text-[#38bdf8] animate-[spin_2.6s_ease-in-out_infinite_alternate]" />
        <RotateCw className="w-5 h-5 text-white absolute -top-2 -right-2 bg-[#060b14] rounded-full p-0.5" />
      </div>

      <h2 className="font-display text-xl font-bold tracking-wide mb-2">
        Rotate Device to Landscape
      </h2>
      <p className="text-xs text-slate-300 max-w-xs leading-relaxed mb-6">
        AeroStream 3D is built for horizontal flight gameplay with dual-thumb yoke, rudder, and throttle controls.
      </p>

      <div className="flex flex-col gap-2.5 w-full max-w-[240px]">
        <button
          type="button"
          onClick={onRetryLock}
          className="min-h-[46px] px-5 py-2.5 rounded-lg bg-[#00a8e8] hover:bg-[#19bdf9] text-[#05101f] font-display font-bold text-sm tracking-wide cursor-pointer"
        >
          Switch to Horizontal
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[40px] px-4 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
        >
          Continue in portrait
        </button>
      </div>
    </div>
  );
}
