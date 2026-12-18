'use client';

/**
 * VideoControls — camera/mic toggle buttons + connection status
 */

import { Mic, MicOff, Video, VideoOff, PhoneOff } from 'lucide-react';
import { useLiveKit } from '@/hooks/useLiveKit';

export function VideoControls() {
  const {
    isConnected,
    isCameraEnabled,
    isMicEnabled,
    toggleCamera,
    toggleMic,
    disconnect,
    controlsLocked,
    micLocked,
    unmuteLocked,
  } = useLiveKit();

  if (!isConnected) return null;

  const lockTitle = 'Locked while roles are being viewed';
  // After a manager force-mute, self-unmute is blocked briefly.
  const micUnmuteBlocked = unmuteLocked && !isMicEnabled;
  const micDisabled = controlsLocked || micLocked || micUnmuteBlocked;
  const micLockTitle = 'Microphones are closed while the Assassin decides';

  return (
    <div className="flex items-center justify-center gap-1">
      <button
        onClick={toggleMic}
        disabled={micDisabled}
        className={`
          p-1.5 rounded-full flex items-center justify-center transition-colors
          ${micDisabled
            ? 'text-avalon-text-muted opacity-50 cursor-not-allowed'
            : isMicEnabled
              ? 'text-avalon-text hover:text-avalon-gold'
              : 'text-red-400 hover:text-red-300'}
        `}
        title={controlsLocked ? lockTitle : micLocked ? micLockTitle : micUnmuteBlocked ? 'Host muted you — you can unmute in a few seconds' : isMicEnabled ? 'Mute mic' : 'Unmute mic'}
      >
        {isMicEnabled ? <Mic size={18} /> : <MicOff size={18} />}
      </button>

      <button
        onClick={toggleCamera}
        disabled={controlsLocked}
        className={`
          p-1.5 rounded-full flex items-center justify-center transition-colors
          ${controlsLocked
            ? 'text-avalon-text-muted opacity-50 cursor-not-allowed'
            : isCameraEnabled
              ? 'text-avalon-text hover:text-avalon-gold'
              : 'text-red-400 hover:text-red-300'}
        `}
        title={controlsLocked ? lockTitle : isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
      >
        {isCameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}
      </button>

      <button
        onClick={disconnect}
        className="p-1.5 rounded-full text-red-500 hover:text-red-400 transition-colors"
        title="Leave video"
      >
        <PhoneOff size={18} />
      </button>
    </div>
  );
}
