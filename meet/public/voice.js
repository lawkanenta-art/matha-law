// Speech in and out, using what the browser provides.

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const ARABIC = /[\u0600-\u06ff]/;

/** Listens while `want(true)`, and pauses while the AI is talking so it does not hear itself. */
export class Listener {
  supported = !!Recognition;
  #wanted = false;
  #paused = false;
  #rec = null;
  #timer = 0;
  #errors = 0;

  constructor({ lang, onInterim, onFinal, onFail }) {
    Object.assign(this, { lang, onInterim, onFinal, onFail });
  }

  want(on) {
    this.#wanted = on;
    this.#sync();
  }

  pause(on) {
    this.#paused = on;
    this.#sync();
  }

  setLang(lang) {
    this.lang = lang;
    this.#rec?.abort(); // restarts with the new language
  }

  #sync() {
    clearTimeout(this.#timer);
    const run = this.supported && this.#wanted && !this.#paused;
    if (!run) this.#rec?.abort();
    else if (!this.#rec) this.#timer = setTimeout(() => this.#start(), 250);
  }

  #start() {
    const rec = new Recognition();
    this.#rec = rec;
    rec.lang = this.lang;
    rec.interimResults = true;
    rec.onresult = (e) => {
      if (this.#paused || !this.#wanted) return;
      this.#errors = 0;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          if (text.trim()) this.onFinal(text.trim());
        } else interim += text;
      }
      this.onInterim(interim);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      if (e.error !== "not-allowed" && e.error !== "service-not-allowed" && ++this.#errors < 3) return;
      this.supported = false;
      this.onFail();
    };
    rec.onend = () => {
      this.#rec = null;
      this.onInterim("");
      this.#sync();
    };
    try {
      rec.start();
    } catch {
      this.#rec = null;
    }
  }
}

/** Reads streamed text aloud, a sentence at a time. */
export class Speaker {
  supported = "speechSynthesis" in window;
  enabled = true;
  #buffer = "";
  #pending = new Set();

  constructor({ lang, onSpeaking }) {
    Object.assign(this, { lang, onSpeaking });
  }

  /** Mobile browsers only allow speech after a tap, so call this from one. */
  unlock() {
    if (this.supported) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  }

  push(text) {
    this.#buffer += text;
    const cut = this.#buffer.match(/^[\s\S]*[.!?؟。:\n](?=\s)/);
    if (!cut) return;
    this.#say(cut[0]);
    this.#buffer = this.#buffer.slice(cut[0].length);
  }

  flush() {
    this.#say(this.#buffer);
    this.#buffer = "";
  }

  stop() {
    this.#buffer = "";
    this.#pending.clear();
    if (this.supported) speechSynthesis.cancel();
    this.onSpeaking(false);
  }

  #say(text) {
    text = text.trim();
    if (!text || !this.enabled || !this.supported) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = ARABIC.test(text) ? (this.lang.startsWith("ar") ? this.lang : "ar-SA") : this.lang.startsWith("ar") ? "en-US" : this.lang;
    const base = u.lang.split("-")[0];
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(base));
    u.voice = voices.find((v) => /natural|neural|premium|enhanced|google|siri/i.test(v.name)) || voices[0] || null;
    // The set also keeps a reference: some browsers drop events for collected utterances.
    this.#pending.add(u);
    // If a browser never reports the end, do not leave the microphone paused.
    const guard = setTimeout(() => u.onend(), 4000 + text.length * 130);
    u.onstart = () => this.#pending.has(u) && this.onSpeaking(true);
    u.onend = u.onerror = () => {
      clearTimeout(guard);
      if (this.#pending.delete(u) && !this.#pending.size) this.onSpeaking(false);
    };
    speechSynthesis.speak(u);
  }
}
