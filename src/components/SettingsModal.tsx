import React from 'react';
import { Volume2, X } from 'lucide-react';
import {
  AutoBrakeLevel,
  CameraMode,
  DifficultyLevel,
  GameSettings,
  GraphicsQuality,
  TransmissionMode,
} from '../types/racing';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (s: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onUpdate, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#11151E] p-6 shadow-2xl my-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-2xl font-bold text-white">Simulator Settings</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 text-xs">
          {/* Audio Volumes */}
          <div className="space-y-3 rounded-xl bg-[#0B0D12] p-4">
            <div className="flex items-center gap-2 font-bold text-slate-200">
              <Volume2 className="h-4 w-4 text-[#E10600]" />
              <span>AUDIO MIX</span>
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Sound Master Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => onUpdate({ ...settings, masterVolume: Number(e.target.value) })}
                className="w-full accent-[#E10600]"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Engine Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.engineVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.engineVolume}
                onChange={(e) => onUpdate({ ...settings, engineVolume: Number(e.target.value) })}
                className="w-full accent-[#E10600]"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Music Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => onUpdate({ ...settings, musicVolume: Number(e.target.value) })}
                className="w-full accent-[#E10600]"
              />
            </div>
          </div>

          {/* Driving & Physics */}
          <div className="space-y-3 rounded-xl bg-[#0B0D12] p-4">
            <div className="font-bold text-slate-200">DRIVING & CAMERA</div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Steering Sensitivity</span>
                <span className="font-mono-tabular">{settings.steeringSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.steeringSensitivity}
                onChange={(e) =>
                  onUpdate({ ...settings, steeringSensitivity: Number(e.target.value) })
                }
                className="w-full accent-[#E10600]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-400">Default Camera</label>
                <select
                  value={settings.cameraMode}
                  onChange={(e) => onUpdate({ ...settings, cameraMode: e.target.value as CameraMode })}
                  className="w-full rounded border border-white/15 bg-[#11151E] px-2 py-1.5 text-white"
                >
                  <option value="COCKPIT">Cockpit</option>
                  <option value="TCAM">T-Cam</option>
                  <option value="CHASE">Chase</option>
                  <option value="NOSE">Nose</option>
                  <option value="SIDE">Side</option>
                  <option value="BROADCAST">Broadcast</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Transmission</label>
                <select
                  value={settings.transmission}
                  onChange={(e) =>
                    onUpdate({ ...settings, transmission: e.target.value as TransmissionMode })
                  }
                  className="w-full rounded border border-white/15 bg-[#11151E] px-2 py-1.5 text-white"
                >
                  <option value="AUTO">Automatic</option>
                  <option value="MANUAL">Manual (Q/E)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-300">Traction Control</span>
              <input
                type="checkbox"
                checked={settings.tractionControl}
                onChange={(e) => onUpdate({ ...settings, tractionControl: e.target.checked })}
                className="h-4 w-4 accent-[#E10600]"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">ABS Braking Stability</span>
              <input
                type="checkbox"
                checked={settings.absAssist}
                onChange={(e) => onUpdate({ ...settings, absAssist: e.target.checked })}
                className="h-4 w-4 accent-[#E10600]"
              />
            </div>
          </div>

          {/* Assists & Difficulty */}
          <div className="space-y-3 rounded-xl bg-[#0B0D12] p-4">
            <div className="font-bold text-slate-200">DIFFICULTY & AUTOBRAKE</div>
            <div>
              <label className="mb-1 block text-slate-400">Difficulty</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['EASY', 'MEDIUM', 'HARD'] as DifficultyLevel[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => onUpdate({ ...settings, difficulty: d })}
                    className={`rounded py-1.5 font-bold ${
                      settings.difficulty === d ? 'bg-[#E10600] text-white' : 'bg-[#11151E] text-slate-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Autobrake Assist</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['OFF', 'LOW', 'MEDIUM', 'HIGH'] as AutoBrakeLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => onUpdate({ ...settings, autoBrake: lvl })}
                    className={`rounded py-1.5 font-bold ${
                      settings.autoBrake === lvl
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-[#11151E] text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Graphics & Grid Size */}
          <div className="space-y-3 rounded-xl bg-[#0B0D12] p-4">
            <div className="font-bold text-slate-200">GRAPHICS & GRID</div>
            <div>
              <label className="mb-1 block text-slate-400">Graphics Quality</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => onUpdate({ ...settings, graphicsQuality: q })}
                    className={`rounded py-1.5 font-bold ${
                      settings.graphicsQuality === q
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#11151E] text-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>AI Competitors</span>
                <span className="font-mono-tabular font-bold">{settings.aiCount} Cars</span>
              </div>
              <input
                type="range"
                min={0}
                max={19}
                value={settings.aiCount}
                onChange={(e) => onUpdate({ ...settings, aiCount: Number(e.target.value) })}
                className="w-full accent-[#E10600]"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Default Race Distance</span>
                <span className="font-mono-tabular font-bold">{settings.raceLaps} Laps</span>
              </div>
              <input
                type="range"
                min={3}
                max={25}
                value={settings.raceLaps}
                onChange={(e) => onUpdate({ ...settings, raceLaps: Number(e.target.value) })}
                className="w-full accent-[#E10600]"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-lg bg-[#E10600] px-6 py-2.5 text-sm font-bold text-white hover:bg-red-600"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
};
