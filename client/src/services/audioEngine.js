// מנוע השמע המרכזי של המשחק (Web Audio API).
//
// מבנה הערוצים:
//   music   (פסקול) ─┬─▶ duck (מושתק בזמן הקלטה) ──┐
//   ticking (תקתוק) ─┘                             ├─▶ master (השתקה) ─▶ רמקולים
//   sfx     (אפקטים) ─────────────────────────────┤
//   voice   (הקלטות, 12ה) ─▶ analyser ─────────────┤
//   bed     (מנגינת רקע מתחת להקלטה) ──────────────┘
//
// - צלילים קצרים (תקתוק, נקישת מנעול, הצלחה, טעות, רשרוש) מסונתזים בקוד, בלי קבצים.
// - לפסקול משתמשים בקובצי השמע של החדר.
// - דפדפנים חוסמים צליל עד שהמשתמש לוחץ על משהו. לכן unlock() נקרא מתוך לחיצה (כמו "היכנס אל הלא נודע").

import { assetUrl } from '../config';

const MUTE_STORAGE_KEY = 'escape-room:sound-muted';

const VOLUME = { music: 0.55, ticking: 0.45, sfx: 0.8, voice: 1, bed: 0.22 };
// כמה נשאר מהפסקול והתקתוק בזמן שהקלטה מתנגנת. 0 = מושתקים לגמרי (ליטושי 12ג-12ה),
// כי מתחת להקלטה מתנגנת מנגינת הרקע שנבחרה לה, ושתי מוזיקות יחד היו מתנגשות
const DUCK_LEVEL = 0;
const BED_FADE_IN = 0.9;    // שניות
const BED_FADE_OUT = 1.6;

// מתי כל כוכב "נוחת" במסך סיום החדר (שניות). תואם ל-animation-delay ב-StarRating.module.css (+ כ-0.3s עד הנחיתה)
const STAR_TIMES = [0.8, 1.15, 1.5];

// ציר הזמן של פתיחת מנעול הזהב (בשניות). חייב להתאים לאנימציה ב-AntiqueLock.module.css
export const LOCK_TIMELINE = {
    keyTurn: 0.12,     // נקישה במנגנון (המנעול "נלחץ")
    release: 0.35,     // הקשת קופצת למעלה והגוף נרתע
    chime: 0.7         // הילת הזהב, אבק הזהב וצליל הניצחון
};
const FADE_SECONDS = 0.35;

// קובצי SFX מוקלטים (CC0) בשרת, ב-server/public/assets/sfx (קרדיטים ב-CREDITS.md שבאותה תיקייה).
// אם קובץ לא נטען, האפקט חוזר לצליל המסונתז
const SFX_FILES = {
    scrollOpen: assetUrl('/assets/sfx/parchment-rustle.mp3')
};

const readMuted = () => {
    try { return localStorage.getItem(MUTE_STORAGE_KEY) === '1'; } catch { return false; }
};

const writeMuted = (muted) => {
    try { localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0'); } catch { /* אין גישה לאחסון: לא נורא */ }
};

class AudioEngine {
    constructor() {
        this.ctx = null;
        this.buses = {};
        this.muted = readMuted();
        this.listeners = new Set();

        this.musicEl = null;
        this.musicSource = null;

        this.tickRate = 0;          // תקתוקים בשנייה (0 = כבוי)
        this.tickTimer = null;
        this.nextTickTime = 0;
        this.tickIsTock = false;

        this.noiseBuffer = null;
        this.fileBuffers = {};      // AudioBuffer לכל קובץ SFX שנטען

        this.voice = null;          // ההקלטה שמתנגנת עכשיו (תיבת נגינה): { source, onEnded }
        this.voiceBuffers = new Map();
    }

    // ---------- אתחול ----------
    ensureContext() {
        if (this.ctx) return this.ctx;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;

        this.ctx = new AudioCtx();
        const master = this.ctx.createGain();
        master.gain.value = this.muted ? 0 : 1;
        master.connect(this.ctx.destination);

        this.buses.master = master;
        // duck: "כפתור עוצמה" נפרד לפסקול ולתקתוק, כך שההנמכה לא מתנגשת עם עוצמת המתח (setTension)
        const duck = this.ctx.createGain();
        duck.connect(master);
        this.buses.duck = duck;
        for (const name of ['music', 'ticking', 'sfx', 'voice', 'bed']) {
            const bus = this.ctx.createGain();
            bus.gain.value = VOLUME[name];
            bus.connect(name === 'music' || name === 'ticking' ? duck : master);
            this.buses[name] = bus;
        }
        // מנתח תדרים להקלטות: ממנו נבנים "גלי הקול הזהובים"
        this.voiceAnalyser = this.ctx.createAnalyser();
        this.voiceAnalyser.fftSize = 512;           // 256 תדרים ברוחב ~94Hz: מספיק פירוט לטווח של קול אנושי
        this.voiceAnalyser.smoothingTimeConstant = 0.75;
        this.voiceAnalyser.connect(this.buses.voice);
        return this.ctx;
    }

    /** חייב להיקרא מתוך לחיצה של המשתמש (מדיניות autoplay של הדפדפנים) */
    async unlock() {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
            try { await ctx.resume(); } catch { /* הדפדפן סירב, ננסה בלחיצה הבאה */ }
        }
        this.preloadFiles();
    }

    // ---------- השתקה ----------
    isMuted() { return this.muted; }

    setMuted(muted) {
        this.muted = muted;
        writeMuted(muted);
        if (this.ctx) this.rampGain(this.buses.master.gain, muted ? 0 : 1, FADE_SECONDS);
        this.listeners.forEach(fn => fn(muted));
    }

    toggleMute() { this.setMuted(!this.muted); }

    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    rampGain(param, value, seconds) {
        const now = this.ctx.currentTime;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(value, now + seconds);
    }

    // ---------- פסקול ----------
    isMusicPlaying() { return !!this.musicEl; }

    playMusic(url, { loop = true } = {}) {
        if (!url) return;
        const ctx = this.ensureContext();
        this.stopMusic({ fadeSeconds: 0 });

        const el = new Audio();
        el.crossOrigin = 'anonymous'; // קובצי השמע מגיעים מהשרת (פורט אחר). השרת שולח CORS
        el.src = url;
        el.loop = loop;
        this.musicEl = el;

        if (ctx) {
            this.musicSource = ctx.createMediaElementSource(el);
            this.musicSource.connect(this.buses.music);
            this.buses.music.gain.setValueAtTime(0, ctx.currentTime);
            this.rampGain(this.buses.music.gain, VOLUME.music, 1.5); // כניסה הדרגתית
        }
        el.play().catch(() => { /* ינוגן אחרי הלחיצה הבאה */ });
    }

    stopMusic({ fadeSeconds = 0.8 } = {}) {
        const el = this.musicEl;
        const source = this.musicSource;
        this.musicEl = null;
        this.musicSource = null;
        if (!el) return;

        const finish = () => {
            el.pause();
            el.removeAttribute('src');
            source?.disconnect();
            if (this.ctx) this.buses.music.gain.value = VOLUME.music;
        };

        if (this.ctx && fadeSeconds > 0) {
            this.rampGain(this.buses.music.gain, 0, fadeSeconds);
            setTimeout(finish, fadeSeconds * 1000);
        } else {
            finish();
        }
    }

    /**
     * עוצמת המתח בפסקול: 0 = רגיל, 1 = מתח מלא (השניות האחרונות).
     * מגביר מעט את העוצמה ומאיץ קלות את הקצב.
     */
    setTension(level) {
        const tension = Math.min(1, Math.max(0, level));
        if (this.musicEl) {
            this.musicEl.playbackRate = 1 + 0.08 * tension;
            if ('preservesPitch' in this.musicEl) this.musicEl.preservesPitch = false;
        }
        if (this.ctx && this.musicSource) {
            this.rampGain(this.buses.music.gain, VOLUME.music * (1 + 0.35 * tension), 0.6);
        }
    }

    // ---------- תקתוק שעון (מתוזמן על שעון ה-AudioContext, מדויק גם כשהדף עמוס) ----------
    setTickRate(ticksPerSecond) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        this.tickRate = Math.max(0, ticksPerSecond);

        if (this.tickRate === 0) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
            return;
        }
        if (this.tickTimer) return;

        this.nextTickTime = ctx.currentTime + 0.05;
        // "מתזמן עם מבט קדימה": כל 25ms מתזמנים את התקתוקים של ה-120ms הקרובים
        this.tickTimer = setInterval(() => {
            while (this.tickRate > 0 && this.nextTickTime < ctx.currentTime + 0.12) {
                this.synthTick(this.nextTickTime, this.tickIsTock);
                this.tickIsTock = !this.tickIsTock;
                this.nextTickTime += 1 / this.tickRate;
            }
        }, 25);
    }

    stopTicking() { this.setTickRate(0); }

    // ---------- אפקטים ----------
    playSfx(name) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});

        const fileBuffer = this.fileBuffers[name];
        if (fileBuffer) {
            const src = ctx.createBufferSource();
            src.buffer = fileBuffer;
            src.connect(this.buses.sfx);
            src.start();
            return;
        }

        const t = ctx.currentTime + 0.01;
        switch (name) {
            case 'lockClick': this.synthLockClick(t); break;
            case 'unlock': this.synthLockClick(t); this.synthChime(t + 0.12, [880, 1318.5], 0.35); break;
            case 'success': this.synthChime(t, [523.25, 659.25, 783.99, 1046.5], 0.5); break;
            case 'wrong': this.synthThud(t); break;
            case 'scrollOpen': this.synthRustle(t); break;
            case 'objectSlide': this.synthObjectSlide(t); break;   // חפץ עץ / אבן שנגרר (ליטושי 12ג-12ה)
            case 'flashlightOn': this.synthFlashlightOn(t); break; // מתג הפנס וזמזום הנורה (12ז)
            case 'clueGlow': this.synthClueGlow(t); break;         // רמז נסתר נדלק באור (12ז)
            case 'chestOpen': this.synthChestOpen(t); break;       // תיבת הכלים נפתחת: בריח, חריקת עץ ונקישת מכסה
            // המנעול העתיק (שלב 9, ובהמשך גם מנעולי שלב 12)
            case 'keyInsert': this.synthKeyInsert(t); break;
            case 'keyTurn': this.synthKeyTurn(t, 1); break;
            case 'shackleRelease': this.synthShackleRelease(t); break;
            case 'lockOpen': // הרצף המלא, מסונכרן לאנימציה של AntiqueLock
                this.synthKeyTurn(t + LOCK_TIMELINE.keyTurn, 1);
                this.synthShackleRelease(t + LOCK_TIMELINE.release);
                this.synthChime(t + LOCK_TIMELINE.chime, [523.25, 659.25, 783.99, 1046.5], 0.5);
                break;
            // מסך סיום חדר: צלצול לכל כוכב שנוחת (בתזמון של StarRating), ואקורד סיום
            case 'stars0': case 'stars1': case 'stars2': case 'stars3': {
                const count = Number(name.slice(-1));
                const notes = [783.99, 987.77, 1174.66];
                STAR_TIMES.slice(0, count).forEach((delay, i) => this.synthChime(t + delay, [notes[i], notes[i] * 1.5], 0.45));
                this.synthChime(t + 1.75, [523.25, 659.25, 783.99, 1046.5], 0.7);
                break;
            }
            default: break;
        }
    }

    /** טוען מראש קובצי SFX אופציונליים. אם קובץ לא קיים, נשאר הצליל המסונתז */
    preloadFiles() {
        if (!this.ctx || this.filesRequested) return;
        this.filesRequested = true;
        Object.entries(SFX_FILES).forEach(async ([name, url]) => {
            try {
                const res = await fetch(url);
                if (!res.ok || !(res.headers.get('content-type') || '').startsWith('audio')) return;
                this.fileBuffers[name] = await this.ctx.decodeAudioData(await res.arrayBuffer());
            } catch { /* אין קובץ: נשארים עם הסינתזה */ }
        });
    }

    // ---------- סינתזה ----------
    getNoiseBuffer() {
        if (this.noiseBuffer) return this.noiseBuffer;
        const length = this.ctx.sampleRate; // שנייה של רעש לבן
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buffer;
        return buffer;
    }

    envelope(gainNode, t, peak, attack, decay) {
        gainNode.gain.setValueAtTime(0.0001, t);
        gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    }

    /** תקתוק של שעון מכני: "טיק" גבוה ו"טוק" מעט נמוך יותר */
    synthTick(t, isTock) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = isTock ? 1400 : 1850;
        filter.type = 'bandpass';
        filter.frequency.value = isTock ? 1600 : 2200;
        filter.Q.value = 8;
        this.envelope(gain, t, 0.35, 0.002, 0.035);
        osc.connect(filter).connect(gain).connect(this.buses.ticking);
        osc.start(t);
        osc.stop(t + 0.06);
    }

    /** נקישה מתכתית של גלגל מנעול: רעש קצר + "פינג" מתכתי */
    synthLockClick(t) {
        const ctx = this.ctx;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 3200;
        band.Q.value = 3;
        const nGain = ctx.createGain();
        this.envelope(nGain, t, 0.6, 0.001, 0.025);
        noise.connect(band).connect(nGain).connect(this.buses.sfx);
        noise.start(t, Math.random() * 0.5, 0.05);

        const ping = ctx.createOscillator();
        ping.type = 'triangle';
        ping.frequency.setValueAtTime(2600, t);
        ping.frequency.exponentialRampToValueAtTime(1900, t + 0.08);
        const pGain = ctx.createGain();
        this.envelope(pGain, t, 0.18, 0.002, 0.09);
        ping.connect(pGain).connect(this.buses.sfx);
        ping.start(t);
        ping.stop(t + 0.12);
    }

    /** צליל פעמונים עולה (הצלחה / פתיחה) */
    synthChime(t, frequencies, decay) {
        const ctx = this.ctx;
        frequencies.forEach((freq, i) => {
            const start = t + i * 0.09;
            const osc = ctx.createOscillator();
            const overtone = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            overtone.type = 'sine';
            overtone.frequency.value = freq * 2.01;
            this.envelope(gain, start, 0.22, 0.005, decay);
            osc.connect(gain);
            overtone.connect(gain);
            gain.connect(this.buses.sfx);
            osc.start(start);
            overtone.start(start);
            osc.stop(start + decay + 0.05);
            overtone.stop(start + decay + 0.05);
        });
    }

    /** צליל עמום של טעות: "בום" נמוך שיורד */
    synthThud(t) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.35);
        this.envelope(gain, t, 0.7, 0.005, 0.4);
        osc.connect(gain).connect(this.buses.sfx);
        osc.start(t);
        osc.stop(t + 0.45);

        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const low = ctx.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.value = 400;
        const nGain = ctx.createGain();
        this.envelope(nGain, t, 0.35, 0.003, 0.15);
        noise.connect(low).connect(nGain).connect(this.buses.sfx);
        noise.start(t, 0, 0.2);
    }

    /** מפתח מחליק לתוך החור: שפשוף מתכתי (רעש שתדר המסנן שלו יורד) ונקישה קטנה בסוף */
    synthKeyInsert(t) {
        const ctx = this.ctx;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.Q.value = 6;
        band.frequency.setValueAtTime(4200, t);
        band.frequency.exponentialRampToValueAtTime(1600, t + 0.22);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.25, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        noise.connect(band).connect(gain).connect(this.buses.sfx);
        noise.start(t, Math.random() * 0.5, 0.26);
        this.synthMetalTick(t + 0.22, 3000, 0.25);
    }

    /** סיבוב המפתח: נקישה של מנגנון (רעש נמוך) עם צלצול מתכתי קצר. weight: עוצמה ועומק */
    synthKeyTurn(t, weight = 1) {
        const ctx = this.ctx;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const low = ctx.createBiquadFilter();
        low.type = 'bandpass';
        low.frequency.value = 900 / weight;
        low.Q.value = 2;
        const nGain = ctx.createGain();
        this.envelope(nGain, t, 0.55 * weight, 0.002, 0.06);
        noise.connect(low).connect(nGain).connect(this.buses.sfx);
        noise.start(t, Math.random() * 0.5, 0.1);
        this.synthMetalTick(t, 1300 / weight, 0.3 * weight);
    }

    /** הקשת משתחררת: "קלאנק" נמוך ותהודה מתכתית לא הרמונית (כמו קפיץ ופליז) */
    synthShackleRelease(t) {
        const ctx = this.ctx;
        const thump = ctx.createOscillator();
        const tGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(190, t);
        thump.frequency.exponentialRampToValueAtTime(80, t + 0.18);
        this.envelope(tGain, t, 0.6, 0.003, 0.22);
        thump.connect(tGain).connect(this.buses.sfx);
        thump.start(t);
        thump.stop(t + 0.3);

        // תדרים לא הרמוניים: זה מה שנותן צליל של מתכת ולא של כלי נגינה
        [1180, 1730, 2390, 3150].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            this.envelope(g, t + 0.01, 0.12 / (i + 1), 0.004, 0.7 - i * 0.12);
            osc.connect(g).connect(this.buses.sfx);
            osc.start(t + 0.01);
            osc.stop(t + 0.8);
        });
    }

    /** נקישה מתכתית קצרה: משמשת את המפתח ואת המנגנון */
    synthMetalTick(t, freq, peak) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.75, t + 0.06);
        this.envelope(gain, t, peak, 0.001, 0.07);
        osc.connect(gain).connect(this.buses.sfx);
        osc.start(t);
        osc.stop(t + 0.1);
    }

    /**
     * גרירה של חפץ כבד מעץ או אבן על משטח (ליטושי 12ג-12ה):
     * 1. רעש נמוך דרך מסנן lowpass, עם "גוף" של עץ (תהודה צרה סביב 210Hz).
     * 2. "היתקעות והחלקה" (stick-slip): העוצמה קופצת אקראית כל ~28ms, כמו חיכוך לא אחיד.
     * 3. "טאק" נמוך בסוף, כשהחפץ נעצר במקומו החדש.
     */
    synthObjectSlide(t) {
        const ctx = this.ctx;
        const duration = 0.75;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const low = ctx.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.setValueAtTime(520, t);
        low.frequency.linearRampToValueAtTime(950, t + duration * 0.5);
        low.frequency.linearRampToValueAtTime(420, t + duration);
        const body = ctx.createBiquadFilter();
        body.type = 'peaking';
        body.frequency.value = 210;
        body.Q.value = 3;
        body.gain.value = 9;
        const grit = ctx.createGain();
        grit.gain.setValueAtTime(0.0001, t);
        for (let x = 0; x < duration; x += 0.028) {
            const swell = Math.sin(Math.PI * (x / duration));            // מתחיל ונגמר בעדינות
            grit.gain.setTargetAtTime((0.25 + Math.random() * 0.55) * swell, t + x, 0.008);
        }
        grit.gain.setTargetAtTime(0.0001, t + duration, 0.03);
        noise.connect(low).connect(body).connect(grit).connect(this.buses.sfx);
        noise.start(t, Math.random() * 0.2, duration + 0.2);

        const thump = ctx.createOscillator();
        const tGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(110, t + duration - 0.05);
        thump.frequency.exponentialRampToValueAtTime(52, t + duration + 0.15);
        this.envelope(tGain, t + duration - 0.05, 0.45, 0.004, 0.18);
        thump.connect(tGain).connect(this.buses.sfx);
        thump.start(t + duration - 0.05);
        thump.stop(t + duration + 0.3);
    }

    /**
     * הדלקת פנס (12ז): "קליק" של מתג (רעש קצר וגבוה + נקישה מתכתית),
     * ואחריו זמזום חשמלי רך של נורה (60Hz עם הרמוניות) שדועך תוך שנייה.
     */
    synthFlashlightOn(t) {
        const ctx = this.ctx;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer();
        const band = ctx.createBiquadFilter();
        band.type = 'highpass';
        band.frequency.value = 2500;
        const nGain = ctx.createGain();
        this.envelope(nGain, t, 0.5, 0.001, 0.02);
        noise.connect(band).connect(nGain).connect(this.buses.sfx);
        noise.start(t, Math.random() * 0.5, 0.04);
        this.synthMetalTick(t + 0.005, 1700, 0.22);

        const hum = ctx.createOscillator();
        hum.type = 'sawtooth';
        hum.frequency.value = 120;
        const humFilter = ctx.createBiquadFilter();
        humFilter.type = 'lowpass';
        humFilter.frequency.value = 700;
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(0.0001, t + 0.03);
        hGain.gain.exponentialRampToValueAtTime(0.05, t + 0.12);
        hGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        hum.connect(humFilter).connect(hGain).connect(this.buses.sfx);
        hum.start(t + 0.03);
        hum.stop(t + 1.2);
    }

    /** רמז נדלק באור (12ז): נצנוץ עדין, שני צלילי פעמון גבוהים עם "שימר" (ויברטו קטן) */
    synthClueGlow(t) {
        const ctx = this.ctx;
        [1567.98, 2349.32].forEach((freq, i) => {
            const start = t + i * 0.06;
            const osc = ctx.createOscillator();
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            lfo.frequency.value = 9;
            lfoGain.gain.value = freq * 0.006;
            lfo.connect(lfoGain).connect(osc.frequency);
            this.envelope(gain, start, 0.12, 0.01, 0.7);
            osc.connect(gain).connect(this.buses.sfx);
            osc.start(start);
            lfo.start(start);
            osc.stop(start + 0.8);
            lfo.stop(start + 0.8);
        });
    }

    /**
     * פתיחת תיבת עץ (תיבת הכלים):
     * 1. "קליק" של בריח מתכת.
     * 2. חריקה של ציר עץ: גל משולש נמוך שהתדר שלו "מגמגם" (קפיצות קטנות), דרך מסנן צר — כמו עץ שמתחכך.
     * 3. "טוק" עמום כשהמכסה נעצר פתוח.
     */
    synthChestOpen(t) {
        const ctx = this.ctx;
        this.synthMetalTick(t, 2100, 0.25);
        this.synthKeyTurn(t + 0.04, 0.8);

        const creak = ctx.createOscillator();
        creak.type = 'triangle';
        const start = t + 0.12;
        const end = start + 0.55;
        creak.frequency.setValueAtTime(190, start);
        for (let x = start; x < end; x += 0.035) {
            creak.frequency.setValueAtTime(150 + Math.random() * 120, x);   // "גמגום" של ציר
        }
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 900;
        band.Q.value = 6;
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.0001, start);
        cGain.gain.exponentialRampToValueAtTime(0.22, start + 0.08);
        cGain.gain.exponentialRampToValueAtTime(0.0001, end);
        creak.connect(band).connect(cGain).connect(this.buses.sfx);
        creak.start(start);
        creak.stop(end + 0.05);

        const thump = ctx.createOscillator();
        const tGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(130, end - 0.02);
        thump.frequency.exponentialRampToValueAtTime(60, end + 0.15);
        this.envelope(tGain, end - 0.02, 0.4, 0.004, 0.18);
        thump.connect(tGain).connect(this.buses.sfx);
        thump.start(end - 0.02);
        thump.stop(end + 0.3);
    }

    /** רשרוש קלף: כמה "חריקות" רעש קצרות דרך מסנן משתנה */
    synthRustle(t) {
        const ctx = this.ctx;
        for (let i = 0; i < 6; i++) {
            const start = t + i * 0.07 + Math.random() * 0.03;
            const noise = ctx.createBufferSource();
            noise.buffer = this.getNoiseBuffer();
            const band = ctx.createBiquadFilter();
            band.type = 'bandpass';
            band.frequency.setValueAtTime(1800 + Math.random() * 2200, start);
            band.Q.value = 0.9;
            const gain = ctx.createGain();
            this.envelope(gain, start, 0.18 + Math.random() * 0.12, 0.01, 0.08 + Math.random() * 0.06);
            noise.connect(band).connect(gain).connect(this.buses.sfx);
            noise.start(start, Math.random() * 0.8, 0.2);
        }
    }
}

// ---------- הקלטות / תיבת נגינה (12ה) ----------
// קובץ השמע נטען ומפוענח ל-AudioBuffer (fetch + decodeAudioData), ומנוגן דרך מנתח התדרים.
// בזמן הניגון הפסקול והתקתוק מושתקים בהדרגה (ducking), וחוזרים בהדרגה בסוף.
// אם נבחרה מנגינת רקע להקלטה, היא מתנגנת במקביל בלולאה, בעוצמה 0.22, עם fade in ו-fade out.
Object.assign(AudioEngine.prototype, {
    async loadVoice(url) {
        const ctx = this.ensureContext();
        if (!ctx) throw new Error('הדפדפן לא תומך בשמע');
        if (this.voiceBuffers.has(url)) return this.voiceBuffers.get(url);
        const res = await fetch(url);
        if (!res.ok) throw new Error('קובץ השמע לא נמצא');
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        this.voiceBuffers.set(url, buffer);
        return buffer;
    },

    duck(on) {
        if (!this.ctx) return;
        this.rampGain(this.buses.duck.gain, on ? DUCK_LEVEL : 1, on ? 0.4 : 1.2);
    },

    /** מנגינת הרקע מתחת להקלטה: לולאה שנכנסת בהדרגה */
    startBed(buffer) {
        this.stopBed(0);
        if (!buffer) return;
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(1, ctx.currentTime + BED_FADE_IN);
        source.connect(gain).connect(this.buses.bed);
        source.start();
        this.bed = { source, gain };
    },

    /** מנגינת הרקע יוצאת בהדרגה ונעצרת */
    stopBed(fadeSeconds = BED_FADE_OUT) {
        const bed = this.bed;
        if (!bed) return;
        this.bed = null;
        const now = this.ctx.currentTime;
        bed.gain.gain.cancelScheduledValues(now);
        bed.gain.gain.setValueAtTime(bed.gain.gain.value, now);
        bed.gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.02, fadeSeconds));
        try { bed.source.stop(now + Math.max(0.02, fadeSeconds) + 0.05); } catch { /* כבר נעצר */ }
    },

    /**
     * מנגן הקלטה. onEnded נקרא כשהיא נגמרת (לא כשעוצרים אותה ידנית). מחזיר את משך ההקלטה בשניות.
     * bed: AudioBuffer של מנגינת רקע (אופציונלי) שתתנגן מתחת להקלטה
     */
    playVoice(buffer, { onEnded, bed } = {}) {
        const ctx = this.ensureContext();
        if (!ctx || !buffer) return 0;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        this.stopVoice();
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.voiceAnalyser);
        const voice = { source, onEnded };
        source.onended = () => {
            if (this.voice !== voice) return;
            this.voice = null;
            this.stopBed();
            this.duck(false);
            voice.onEnded?.();
        };
        this.voice = voice;
        this.duck(true);
        this.startBed(bed);
        // ההקלטה נכנסת אחרי שהפסקול כבר ירד ומנגינת הרקע התחילה להיכנס
        source.start(ctx.currentTime + (bed ? 0.35 : 0.1));
        return buffer.duration;
    },

    stopVoice() {
        const voice = this.voice;
        if (!voice) return;
        this.voice = null;
        try { voice.source.stop(); } catch { /* כבר נעצר */ }
        voice.source.disconnect();
        this.stopBed(0.6);
        this.duck(false);
    },

    /**
     * עוצמה (0–1) לכל עמודה בגלי הקול, מערך באורך count.
     * התדרים מחולקים בסולם לוגריתמי בין ~90Hz ל-~5kHz (הטווח של קול ומנגינות), כי רוב האנרגיה בתדרים הנמוכים.
     * חצי מהעמודות מחושבות, והחצי השני הוא תמונת מראה, כך שהגל "יוצא מהמרכז".
     */
    voiceLevels(count) {
        if (!this.voiceAnalyser) return new Array(count).fill(0);
        const data = new Uint8Array(this.voiceAnalyser.frequencyBinCount);
        this.voiceAnalyser.getByteFrequencyData(data);
        const half = Math.ceil(count / 2);
        const lo = 1, hi = 56;
        const side = Array.from({ length: half }, (_, i) => {
            const from = Math.floor(lo * Math.pow(hi / lo, i / half));
            const to = Math.max(from + 1, Math.floor(lo * Math.pow(hi / lo, (i + 1) / half)));
            let peak = 0;
            for (let b = from; b < to && b < data.length; b++) peak = Math.max(peak, data[b]);
            return Math.min(1, (peak / 255) * (1 + i / half * 0.6));   // הגברה קטנה לתדרים הגבוהים, שחלשים יותר
        });
        const levels = [...side.slice().reverse(), ...side];
        return levels.slice(0, count);
    }
});

const audioEngine = new AudioEngine();
export default audioEngine;
