import React, { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { TEXT_SCALE_META } from '../../lib/accessibility/displayPrefs';
import { useDisplayPrefs } from '../../hooks/useDisplayPrefs';
import type { Language } from '../../lib/types';

function canSpeak(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

/**
 * Accessible Web Speech API Read-Aloud button.
 * Gently reads Vietnamese or English summaries aloud at a comfortable pace
 * tuned automatically to the user's selected reading size.
 */
export function ReadAloudButton({
  text,
  lang,
  labelVi = 'Nghe đọc',
  labelEn = 'Listen',
  className = '',
}: {
  text: string;
  lang: Language;
  labelVi?: string;
  labelEn?: string;
  className?: string;
}) {
  const isVi = lang === 'vi';
  const { prefs } = useDisplayPrefs();
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSupported(canSpeak());
    return () => {
      if (canSpeak()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  if (!supported) return null;

  const handleToggle = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = isVi ? 'vi-VN' : 'en-US';
      utterance.rate = TEXT_SCALE_META[prefs.textScale].speechRate;
      utterance.pitch = 1;

      const voices = synth.getVoices();
      const targetPrefix = isVi ? 'vi' : 'en';
      const matchingVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith(targetPrefix)
      );
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      synth.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={speaking}
      data-testid="read-aloud-btn"
      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
        speaking
          ? 'border-[#E5C76B] bg-[#D4AF37]/20 text-[#F8E8B0]'
          : 'border-[#D4AF37]/30 bg-[#060913]/65 text-[#E5C76B] hover:border-[#E5C76B]/60 hover:bg-[#D4AF37]/12'
      } ${className}`}
    >
      {speaking ? (
        <>
          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          <span>{isVi ? 'Dừng đọc' : 'Stop'}</span>
        </>
      ) : (
        <>
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          <span>{isVi ? labelVi : labelEn}</span>
        </>
      )}
    </button>
  );
}
