import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  MessageSquare,
  Phone,
  QrCode,
  ScanLine,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { buildPreAlertPayload } from '../engine/preAlertEngine';
import type { Coordinates, RankedHospital, TriageResult } from '../types';

interface PreAlertViewProps {
  incidentId: string;
  triage: TriageResult;
  crashLocation: Coordinates;
  selectedHospital: RankedHospital;
  elapsedSeconds: number | null;
}

export const PreAlertView: React.FC<PreAlertViewProps> = ({
  incidentId,
  triage,
  crashLocation,
  selectedHospital,
  elapsedSeconds,
}) => {
  const [copied, setCopied] = useState(false);
  const [showErScannerPreview, setShowErScannerPreview] = useState(false);

  const payload = buildPreAlertPayload({
    incidentId,
    triage,
    location: crashLocation,
    selectedHospital,
    triageSeconds: elapsedSeconds,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload.smsText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea copy for restricted iframe environments
      const el = document.createElement('textarea');
      el.value = payload.smsText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const smsSegments = Math.ceil(payload.smsText.length / 153);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F4F6F8] sm:text-3xl">
            Structured 108 &amp; ER Pre-Alert Handoff
          </h1>
          <p className="mt-1.5 text-sm text-[#9BA4B2]">
            Transmit standardized trauma telemetry via low-bandwidth SMS/WhatsApp or let ER intake scan the offline QR code.
          </p>
        </div>
        <div className="font-mono text-xs text-[#9BA4B2] tabular-nums">
          Incident {payload.incidentId} · {payload.smsText.length} chars · {smsSegments} SMS {smsSegments === 1 ? 'segment' : 'segments'}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Compressed SMS / WhatsApp Pre-Alert + One-Tap Actions */}
        <section className="lg:col-span-7 space-y-5">
          {/* Primary One-Tap Emergency Action Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href="tel:108"
              className="inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-red-600 px-5 py-3 text-base font-extrabold text-white hover:bg-red-500 transition-colors whitespace-nowrap"
            >
              <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
              Call 108 Ambulance
            </a>

            <a
              href={payload.smsUri108}
              className="inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-[#F4F6F8] px-5 py-3 text-base font-extrabold text-[#090B0E] hover:bg-white transition-colors whitespace-nowrap"
            >
              <MessageSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
              Send 108 SMS Pre-Alert
            </a>

            <a
              href={payload.whatsappUri}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#181E28] px-4 py-2.5 text-sm font-bold text-[#F4F6F8] hover:bg-[#232C3A] transition-colors whitespace-nowrap"
            >
              <Send className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              Share via WhatsApp
            </a>

            <button
              type="button"
              onClick={() => {
                void handleCopy();
              }}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#181E28] px-4 py-2.5 text-sm font-bold text-[#F4F6F8] hover:bg-[#232C3A] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  Packet Copied to Clipboard
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                  Copy Pre-Alert Packet
                </>
              )}
            </button>
          </div>

          {/* Compressed Telemetry Packet Box */}
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#9BA4B2]">
              <span className="font-semibold text-[#E2E8F0]">Compressed SMS Pre-Alert Packet</span>
              <span className="font-mono">Zero-internet GSM ready</span>
            </div>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#090B0E] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0] sm:text-sm">
              {payload.smsText}
            </pre>

            {/* Secondary Direct Dial Links */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#E2E8F0] hover:text-amber-300"
                >
                  <Phone className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  Dial 112 Police / National ERSS
                </a>
                <a
                  href={payload.smsUri112}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#C5CCD6] hover:text-white"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  SMS 112
                </a>
              </div>
              {selectedHospital.hospital.verified ? (
                <a
                  href={`tel:${selectedHospital.hospital.phone}`}
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-amber-300 hover:text-amber-200"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedHospital.hospital.shortName} ER ({selectedHospital.hospital.phone})
                </a>
              ) : (
                <span className="text-[#9BA4B2]">
                  {selectedHospital.hospital.shortName} ER number not yet verified — 108 dispatch will relay
                </span>
              )}
            </div>
          </div>

          {/* ER Intake Prep Readiness Checklist */}
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F4F6F8]">
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Hospital ER Advance Preparation Triggers</span>
            </div>
            <p className="mt-1 text-xs text-[#9BA4B2]">
              Sent ahead so the receiving trauma team activates resources before ambulance doors open.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {triage.erPrepFlags.map((flag) => (
                <div
                  key={flag}
                  className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-[#181E28] px-3.5 py-2.5 text-xs font-semibold text-[#F4F6F8]"
                >
                  <Check className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>{flag}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: High-Contrast Offline ER Intake QR Code */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-white/12 bg-[#11151C] p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#F4F6F8]">
                  Offline ER Intake QR Code
                </h2>
              </div>
              <span className="font-mono text-xs text-[#9BA4B2]">100% Client-Side</span>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-[#9BA4B2]">
              Hold screen toward the ER triage scanner on arrival. Encodes triage level, injury flags, GPS origin, and advance prep triggers without needing network sync.
            </p>

            {/* Crisp white quiet-zone card for reliable optical QR scanning at night */}
            <div className="mt-5 flex flex-col items-center rounded-2xl bg-white p-5 text-[#090B0E]">
              <QRCodeSVG
                value={payload.qrJsonString}
                size={216}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#090B0E"
                includeMargin={false}
              />
              <div className="mt-3 text-center font-mono text-xs font-bold tracking-tight text-[#090B0E] tabular-nums">
                {payload.incidentId} · START {triage.level} · {selectedHospital.hospital.shortName}
              </div>
            </div>

            {/* Interactive ER Desk Scan Decoder */}
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowErScannerPreview((prev) => !prev)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#181E28] px-4 py-2 text-xs font-semibold text-[#F4F6F8] hover:bg-[#232C3A] transition-colors cursor-pointer"
              >
                <ScanLine className="h-4 w-4 text-amber-400" aria-hidden="true" />
                {showErScannerPreview ? 'Hide Decoded ER Intake View' : 'Preview Decoded ER Desk Scan'}
              </button>

              {showErScannerPreview && (
                <div className="mt-3 rounded-xl border border-white/10 bg-[#090B0E] p-4 font-mono text-xs text-[#C5CCD6] space-y-2 tabular-nums">
                  <div className="flex justify-between gap-2 border-b border-white/8 pb-2">
                    <span className="text-[#9BA4B2]">Triage (START-based)</span>
                    <span className="font-bold text-amber-400">{payload.qrObject.triage}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-white/8 pb-2">
                    <span className="text-[#9BA4B2]">Injury Flags</span>
                    <span className="text-right text-[#F4F6F8]">{payload.qrObject.flags.join(', ')}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-white/8 pb-2">
                    <span className="text-[#9BA4B2]">Crash Origin</span>
                    <span className="text-[#F4F6F8]">
                      {payload.qrObject.gps[0]}, {payload.qrObject.gps[1]}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-white/8 pb-2">
                    <span className="text-[#9BA4B2]">Target ER &amp; ETA</span>
                    <span className="text-[#F4F6F8]">
                      {payload.qrObject.hosp} ({payload.qrObject.etaMin}m · {payload.qrObject.mode})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#9BA4B2]">Prep Triggers: </span>
                    <span className="text-emerald-400">{payload.qrObject.prep.join(' · ')}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
