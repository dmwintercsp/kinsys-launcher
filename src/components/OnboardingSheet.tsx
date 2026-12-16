import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  CloudSun,
  Eye,
  Home,
  Layers,
  Lock,
  Music,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  nativeAiDownload,
  nativeGetAiStatus,
  nativeGetGrantStatus,
  nativeOpenGrant,
  nativeRequestDefaultHome,
  type NativeAiStatus,
  type NativeGrantStatus,
} from '../utils/nativeBridge';

const STORAGE_KEY = 'kinsys.onboarding.v3';

export function isOnboardingComplete(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) != null;
  } catch {
    return true;
  }
}

function markOnboardingComplete(value: 'done' | 'skipped'): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage unavailable — onboarding will simply offer itself again.
  }
}

type GrantKind =
  | 'write-settings'
  | 'dnd'
  | 'notifications'
  | 'usage'
  | 'admin'
  | 'overlay'
  | 'audio'
  | 'location';

const GRANT_ROWS: Array<{
  kind: GrantKind;
  icon: typeof Sun;
  title: string;
  detail: string;
  granted: (g: NativeGrantStatus) => boolean;
  optional?: boolean;
}> = [
  {
    kind: 'write-settings',
    icon: Sun,
    title: 'Brightness & rotation',
    detail: 'Lets the Vane sliders change real screen brightness and auto-rotate.',
    granted: (g) => g.writeSettings,
  },
  {
    kind: 'dnd',
    icon: Bell,
    title: 'Do Not Disturb',
    detail: 'Lets the DND slice actually silence the phone.',
    granted: (g) => g.dndAccess,
  },
  {
    kind: 'notifications',
    icon: Eye,
    title: 'Notification access',
    detail: 'Powers real now-playing info and the Aura AI brief from your notifications.',
    granted: (g) => g.notificationAccess,
  },
  {
    kind: 'usage',
    icon: ChevronRight,
    title: 'Usage access',
    detail: 'Optional — for real recent-apps history.',
    granted: (g) => g.usageAccess,
    optional: true,
  },
  {
    kind: 'admin',
    icon: Lock,
    title: 'Lock phone',
    detail: 'Enable force-lock only. If prompted, activate the app under Device admin apps.',
    granted: (g) => g.deviceAdmin,
    optional: true,
  },
  {
    kind: 'overlay',
    icon: Layers,
    title: 'Arc over other apps',
    detail: 'Keeps the Arc handle on top everywhere, like Sensu — reachable inside any app.',
    granted: (g) => g.overlay,
  },
  {
    kind: 'audio',
    icon: Music,
    title: 'Music visualizer',
    detail: 'Lets the home visualizer react to the real audio playing. Nothing is recorded.',
    granted: (g) => g.audioCapture,
    optional: true,
  },
  {
    kind: 'location',
    icon: CloudSun,
    title: 'Local weather',
    detail: 'Coarse location only, so the home weather is yours. Never leaves the phone except the weather lookup.',
    granted: (g) => g.location,
    optional: true,
  },
];

const STEP_TITLES = ['Welcome', 'Home app', 'Permissions', 'On-device AI', 'Done'];

export default function OnboardingSheet({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [grants, setGrants] = useState<NativeGrantStatus | null>(null);
  const [ai, setAi] = useState<NativeAiStatus | null>(null);

  useEffect(() => {
    const tick = () => {
      setGrants(nativeGetGrantStatus());
      setAi(nativeGetAiStatus());
    };
    tick();
    const id = window.setInterval(tick, 2000);
    return () => window.clearInterval(id);
  }, []);

  const finish = (value: 'done' | 'skipped') => {
    markOnboardingComplete(value);
    onClose();
  };

  const isLast = step === STEP_TITLES.length - 1;

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-[#07090D]/80 backdrop-blur-md">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#10131A]/95 text-white shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5">
          <div className="flex items-center gap-1.5">
            {STEP_TITLES.map((title, i) => (
              <span
                key={title}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-[#D94826]' : 'w-1.5 bg-white/20'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Close setup"
            onClick={() => finish('skipped')}
            className="p-1.5 rounded-full bg-white/5 text-white/60"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 pb-6 pt-3">
          {step === 0 && (
            <div>
              <div className="font-display text-3xl font-bold tracking-tight">
                Kinto, for real this time
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                This takes a minute: make Kinto your home app, grant the few
                permissions its controls need, and switch on the on-device AI
                that powers your Aura brief and shield. Everything runs on
                your phone — no account, no API key, nothing leaves the
                device.
              </p>
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
                <Home size={22} className="text-[#D94826]" /> Make Kinto your home
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                A launcher only feels real when the Home button lands here.
                Android will ask you to confirm — pick Kinto.
              </p>
              <div className="mt-5 flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="text-sm text-white/80">Default home app</span>
                {grants?.defaultHome ? (
                  <span className="flex items-center gap-1 text-sm font-semibold text-emerald-300">
                    <Check size={15} /> Kinto
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => nativeRequestDefaultHome()}
                    className="rounded-full bg-[#D94826] px-4 py-1.5 text-sm font-semibold text-white"
                  >
                    Set as home
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="font-display text-2xl font-bold tracking-tight">
                Permissions that do things
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                Each one switches on a real control — nothing is collected.
                You can grant them now or later; the controls that need one
                will route you here when tapped.
              </p>
              <div className="mt-5 space-y-2.5">
                {GRANT_ROWS.map((row) => {
                  const granted = grants ? row.granted(grants) : false;
                  const Icon = row.icon;
                  return (
                    <div
                      key={row.kind}
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                    >
                      <Icon size={18} className="shrink-0 text-[#D94826]" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{row.title}</div>
                        <div className="text-xs leading-snug text-white/55">
                          {row.detail}
                          {row.kind === 'admin' && !granted && (
                            <button type="button" className="block py-2 text-cyan-200" onClick={() => nativeOpenGrant('security')}>
                              Open security settings
                            </button>
                          )}
                        </div>
                      </div>
                      {granted ? (
                        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-emerald-300">
                          <Check size={15} /> On
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => nativeOpenGrant(row.kind)}
                          className="shrink-0 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white"
                        >
                          Grant
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
                <Sparkles size={22} className="text-[#D94826]" /> Aura, on-device
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                Aura sorts what comes in — urgent replies surface, spam and
                cold outreach get shielded — using Gemini Nano right on this
                phone. It's the engine behind the Pro AI features, and it
                costs nothing to run.
              </p>
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                {ai?.status === 'available' && (
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                    <Check size={15} /> On-device AI is ready
                  </div>
                )}
                {ai?.status === 'downloadable' && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-white/80">
                      Needs a one-time model download
                    </span>
                    <button
                      type="button"
                      onClick={() => nativeAiDownload()}
                      className="shrink-0 rounded-full bg-[#D94826] px-4 py-1.5 text-sm font-semibold text-white"
                    >
                      Download
                    </button>
                  </div>
                )}
                {(ai?.status === 'downloading' || ai?.downloading) && (
                  <div className="text-sm text-white/80">
                    Downloading the model… this can take a few minutes on
                    Wi-Fi. You can finish setup and it will keep going.
                  </div>
                )}
                {(!ai || ai.status === 'unavailable') && (
                  <div className="text-sm text-white/80">
                    On-device AI isn't available on this phone, so Aura's
                    smart sorting stays off — everything else works as
                    normal, and nothing is faked.
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <div className="font-display text-2xl font-bold tracking-tight">
                You're set
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                Kinto is your launcher now. Pull the Vane edge for controls,
                open the drawer for your real apps, and let Aura keep the
                noise down.
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => finish('skipped')}
              className="text-sm font-medium text-white/50"
            >
              {isLast ? '' : 'Set up later'}
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={() => finish('done')}
                className="rounded-full bg-[#D94826] px-6 py-2.5 text-sm font-semibold text-white"
              >
                Start using Kinto
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(s + 1, STEP_TITLES.length - 1))}
                className="flex items-center gap-1 rounded-full bg-[#D94826] px-6 py-2.5 text-sm font-semibold text-white"
              >
                Continue <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
