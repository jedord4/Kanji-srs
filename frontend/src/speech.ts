/**
 * Speak Japanese text aloud using the browser's built-in Web Speech API.
 * Safe no-op in unsupported browsers or headless environments.
 */
export function speakJapanese(text: string): void {
  const cleaned = text.trim();
  if (!cleaned) return;

  try {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "ja-JP";
    utterance.rate = 0.95;

    const voices = synth.getVoices();
    const jaVoice = voices.find((v) => v.lang.toLowerCase().startsWith("ja"));
    if (jaVoice) {
      utterance.voice = jaVoice;
    }

    synth.speak(utterance);
  } catch {
    // Gracefully ignore speech synthesis failures on restricted devices
  }
}
