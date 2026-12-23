/* Shared, offline-capable animation layer. No application or database writes. */
(() => {
  "use strict";
  const base = new URL(".", document.currentScript?.src || document.baseURI);
  const asset = name => window.DORA_INLINE_ASSETS?.[name] || new URL("art/" + name, base).href;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const art = (name, cls = "", alt = "") => '<img draggable="false" class="' + cls + '" src="' + asset(name) + '" alt="' + alt + '">';
  const cues = {
    welcome: { character: "Doraemon", image: "waving.png", jp: "こんにちは！", heading: "Hey, future inventor!", text: "Welcome to Dora-Code. Ready to make something amazing?", priority: 3 },
    mission: { character: "Dorami", image: "dorami.png", jp: "新しいミッション", heading: "New mission!", text: "Your next mission has arrived!", priority: 4 },
    start: { character: "Doraemon", image: "flying.png", jp: "ミッション開始！", heading: "Mission start!", text: "Read it through, then build.", priority: 2 },
    submitted: { character: "Nobita", image: "nobita.png", jp: "やった！", heading: "Mission submitted!", text: "Mission submitted! Nicely done!", priority: 4 },
    approved: { character: "Dorami", image: "dorami.png", jp: "ミッション達成！", heading: "Mission complete!", text: "Your work has been marked. Take a look!", priority: 5 },
    reward: { character: "Doraemon", image: "reward.png", jp: "すごい！", heading: "Doracakes earned!", text: "You've earned yourself a Doracake!", priority: 1 },
    surprise: { character: "Gian", image: "gian.png", jp: "ドーン！", heading: "Surprise challenge!", text: "Surprise! It's my turn now!", priority: 6 },
    rank: { character: "Suneo", image: "suneo.png", jp: "すごい！", heading: "Rank up!", text: "Not bad! You're climbing the ranks!", priority: 2 },
    encourage: { character: "Shizuka", image: "shizuka.png", jp: "がんばって！", heading: "Keep going!", text: "You're doing great. Keep going!", priority: 1 },
    guide: { character: "Shizuka", image: "shizuka.png", jp: "ようこそ！", heading: "Let's get started!", text: "Check today's timeline and get ready for the next mission!", priority: 1 },
    session: { character: "Shizuka", image: "shizuka.png", jp: "はじまるよ！", heading: "Session begins!", text: "The next session is starting. Let's learn something new together!", priority: 3 },
    badge: { character: "Shizuka", image: "shizuka.png", jp: "おめでとう！", heading: "New badge unlocked!", text: "You earned a new badge. That's something to be proud of!", priority: 4 },
    announcement: { character: "Suneo", image: "suneo.png", jp: "おしらせ！", heading: "News from HQ!", text: "Hey, there's a new announcement. Better check it out!", priority: 3 },
    theme: { character: "Suneo", image: "suneo.png", jp: "じゃーん！", heading: "Style unlocked!", text: "Your design theme is ready. Make it look amazing!", priority: 3 },
    help: { character: "Shizuka", image: "shizuka.png", jp: "だいじょうぶ！", heading: "Help is on the way!", text: "Your request is in the queue. Take a breath; you've got this.", priority: 2 },
    helped: { character: "Dorami", image: "dorami.png", jp: "よかった！", heading: "Help received!", text: "Your help request has been resolved. Ready to get back to it?", priority: 3 },
    checkin: { character: "Doraemon", image: "waving.png", jp: "ようこそ！", heading: "You're checked in!", text: "Welcome aboard! Your adventure is officially underway.", priority: 3 },
    closed: { character: "Nobita", image: "nobita.png", jp: "おつかれ！", heading: "Mission closed!", text: "Time to take a breath. Check the next event update!", priority: 3 },
    finale: { character: "The gang", image: "gang.png", jp: "またね！", heading: "See you in the future!", text: "See you in the future!", priority: 7 }
  };
  const bubble = (name, line, cls = "") => '<div class="dc-dialogue ' + cls + '"><strong>' + name + '</strong><p>' + line + '</p></div>';
  // One preference for both tracks; autoplay is attempted, then retried on the first
  // trusted interaction if a browser requires activation. Muting never triggers a retry.
  const MUSIC_KEY = "dc_music_enabled";
  let musicPreference = true;
  const readMusicPreference = () => {
    try { const value = localStorage.getItem(MUSIC_KEY); if (value !== null) musicPreference = value !== "off"; } catch {}
    return musicPreference;
  };
  const saveMusicPreference = value => {
    musicPreference = value;
    try { localStorage.setItem(MUSIC_KEY, value ? "on" : "off"); } catch {}
  };
  function musicControl(button, source, volume, loop, onBlocked) {
    const track = typeof Audio === "function" ? new Audio(source) : null;
    let wanted = readMusicPreference(), playing = false, pending = false, disposed = false, leaving = false, attempt = 0, ramps = [], blocked = false;
    if (track) { track.preload = "auto"; track.loop = loop; track.volume = volume; }
    const paint = () => {
      const label = playing ? "Mute music" : wanted ? "Start music" : "Unmute music";
      button.textContent = loop ? (playing ? "♫ On" : wanted ? "♫ Play" : "♫ Off") : "♫ " + label;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(playing));
      button.title = wanted && !playing ? "Music is enabled. Tap anywhere to start, or use this button." : label;
      onBlocked?.(blocked && wanted && !playing); // only while the browser is holding back music the viewer wants
    };
    function cancelRamp() { ramps.forEach(clearTimeout); ramps = []; }
    function ramp(from, to, ms, done) {
      cancelRamp();
      if (!track) { done?.(); return; }
      for (let i = 1; i <= 12; i++) ramps.push(setTimeout(() => {
        if (disposed) return;
        track.volume = i === 12 ? to : from + (to - from) * i / 12;
        if (i === 12) { ramps = []; done?.(); }
      }, ms * i / 12));
    }
    function pause() {
      ++attempt; pending = false; playing = false;
      cancelRamp(); track?.pause(); paint();
    }
    function play(fromGesture = false) {
      if (!track || disposed || leaving || !wanted || (!fromGesture && pending) || (playing && !track.paused)) return;
      // A trusted gesture may arrive before a blocked autoplay promise settles.
      // Retry directly in that gesture instead of waiting for another click.
      const id = ++attempt; pending = true;
      // Soft fade into the looping background rather than a sudden jump.
      track.volume = loop ? volume * .65 : volume;
      const denied = error => {
        if (disposed || id !== attempt) return;
        blocked = error?.name === "NotAllowedError"; // autoplay refused, not a missing file
        pending = false; playing = false; paint();
      };
      try {
        Promise.resolve(track.play()).then(() => {
          if (disposed || leaving || !wanted) { track.pause(); return; }
          if (id !== attempt) return;
          pending = false; playing = true; blocked = false; paint();
          if (loop) ramp(track.volume, volume, 250);
        }).catch(denied);
      } catch (error) { denied(error); }
    }
    function toggle() {
      if (disposed || leaving) return;
      if (playing && !track?.paused) { wanted = false; saveMusicPreference(false); pause(); }
      else { wanted = true; saveMusicPreference(true); play(true); paint(); }
    }
    function unlock(event) {
      if (event.target === button || button.contains?.(event.target)) return;
      if (wanted && (!playing || track?.paused)) play(true);
    }
    const gestures = ["pointerdown", "pointerup", "click", "keydown"];
    gestures.forEach(type => document.addEventListener(type, unlock, true));
    button.addEventListener("click", toggle);
    track?.addEventListener("pause", () => { if (!disposed && !leaving && !pending && track.paused) { playing = false; paint(); } });
    track?.addEventListener("ended", () => { if (!loop && !disposed) { playing = false; wanted = false; paint(); } });
    paint(); play();
    return {
      playing: () => playing,
      fadeOut() {
        leaving = true; button.disabled = true;
        if (track && playing) ramp(track.volume, 0, 1200, pause);
        else pause();
      },
      dispose() {
        if (disposed) return;
        disposed = true; pause();
        gestures.forEach(type => document.removeEventListener(type, unlock, true));
        button.removeEventListener?.("click", toggle);
        if (track) { try { track.currentTime = 0; } catch {} track.removeAttribute("src"); track.load(); }
      }
    };
  }
  function mountBackground(host) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dc-bgm";
    host.append(button);
    const music = musicControl(button, window.DORA_INLINE_CHILL || new URL("chill.mp3?v=2", base).href, .32, true);
    return () => { music.dispose(); button.remove(); };
  }
  function mountOpening(host, onDone) {
    const oldFocus = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const stage = document.createElement("section");
    stage.className = "dc-opening";
    stage.setAttribute("role", "dialog");
    stage.setAttribute("aria-modal", "true");
    stage.setAttribute("aria-label", "Dora-Code opening animation");
    stage.dataset.phase = "town";
    stage.innerHTML = `
      <div class="dc-backdrop"></div>
      <div class="dc-grain"></div>
      <header class="dc-stage-top"><div class="dc-studiomark"><span>ACCELERATE</span><small>RVCE • DORA-CODE</small></div><button type="button" class="dc-skip">Skip intro <span>›</span></button></header>
      <div class="dc-scene dc-town">
        <div class="dc-chapter"><div class="dc-chapter-tag">第1話 <span>EPISODE ONE</span></div><h2 lang="ja">未来への扉</h2><p>The Door to the Future</p><div class="dc-chapter-rule"></div><small>Somewhere in Japan…</small></div>
        <span class="dc-town-corner">今日の冒険 <i></i> Today's adventure</span>
      </div>
      <div class="dc-scene dc-greeting">
        <div class="dc-flying">${art("flying.png", "", "Doraemon flying")}</div>
        <div class="dc-landing">${art("waving.png", "", "Doraemon waving")}</div>
        <div class="dc-greet-sfx" lang="ja">やあ！</div>
        ${bubble("Doraemon", "Hey! You've finally arrived!<br>Ready to build something from the future?", "dc-greet-bubble")}
      </div>
      <div class="dc-scene dc-interrupt">
        <div class="dc-comic-back"></div><div class="dc-speedlines"></div>
        <div class="dc-gian">${art("gian.png", "", "Gian singing")}</div>
        <div class="dc-dora-reaction">${art("startled.png", "", "Doraemon looking startled by Gian")}</div>
        <div class="dc-impact" lang="ja">ドーン！</div>
        ${bubble("Gian", "Before we start… how about a song?", "dc-gian-bubble")}
        ${bubble("Doraemon", "NOOO! Quick, get the door!", "dc-reaction-bubble")}
      </div>
      <div class="dc-scene dc-rescue">
        <div class="dc-rescue-panel"></div>
        <div class="dc-dorami">${art("dorami.png", "", "Dorami flying")}</div>
        <div class="dc-sparkle-text" lang="ja">キラキラ</div>
        ${bubble("Dorami", "Leave the technology to me!", "dc-tech-bubble")}
      </div>
      <div class="dc-scene dc-final">
        <div class="dc-final-content">
          <div class="dc-title-block">
            <div class="dc-chapter-tag">未来への扉 <span>THE DOOR TO THE FUTURE</span></div>
            <h1><span>DORA</span><i>-</i><span>CODE</span></h1>
            <div class="dc-title-sub" lang="ja">未来をつくろう！</div>
            <p>Open the door.<br>Build the future.</p>
            <button type="button" class="dc-enter">Enter Event <span>↗</span></button>
          </div>
          <div class="dc-door-zone">
            <div class="dc-door-glow"></div>
            <button type="button" class="dc-door" aria-label="Open the door"><span class="dc-door-base"></span><span class="dc-portal"><span></span></span><span class="dc-door-leaf"></span></button>
            <div class="dc-door-label">CLICK THE DOOR <b>↑</b></div>
            ${art("waving.png", "dc-final-dora", "Doraemon")}
            <div class="dc-final-mini">See you inside!</div>
          </div>
        </div>
      </div>
      <div class="dc-warp"></div>
      <div class="dc-episode-progress" aria-hidden="true"><span></span></div>
      <button class="dc-sound" type="button" aria-pressed="false">♫ Play music</button>
      <div class="dc-sound-hint" aria-hidden="true">Tap to experience with sound ♫</div>
    `;
    host.append(stage);
    let finished = false, entering = false, audio, timers = [];
    const soundButton = stage.querySelector(".dc-sound");
    const soundHint = stage.querySelector(".dc-sound-hint");
    const music = musicControl(soundButton, window.DORA_INLINE_MUSIC || new URL("intro-theme.mp3", base).href, .45, false, show => soundHint?.classList.toggle("dc-show", show));
    const later = (fn, ms) => { const t = setTimeout(() => { if (!finished) fn(); }, ms); timers.push(t); };
    const note = (freq, delay = 0, duration = .13) => {
      if (!music.playing()) return;
      try {
        audio ||= new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === "suspended") audio.resume().catch(() => {});
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
        o.type = "triangle"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.25, t + duration);
        g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.052,t+.025); g.gain.exponentialRampToValueAtTime(.0001,t+duration);
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t+duration+.02);
      } catch { /* Audio is optional. */ }
    };
    const phase = (p, tone) => { stage.dataset.phase = p; if (tone) note(tone); };
    const cleanup = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout); timers = [];
      music.dispose();
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
      stage.remove();
      if (audio) audio.close().catch(() => {});
      if (oldFocus instanceof HTMLElement && oldFocus.isConnected) oldFocus.focus({preventScroll:true});
    };
    const done = () => { if (finished) return; cleanup(); onDone(); };
    const enter = () => {
      if (entering || finished || stage.dataset.phase !== "final") return;
      entering = true;
      if (reduce()) return done();
      stage.classList.add("dc-entering"); note(440); note(660, .2); note(880, .4);
      music.fadeOut();
      later(done, 1500);
    };
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); done(); }
      if (e.key === "Tab") {
        const buttons = Array.from(stage.querySelectorAll("button")).filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden");
        if (!buttons.length) return;
        if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === buttons.at(-1)) { e.preventDefault(); buttons[0].focus(); }
      }
    }
    stage.querySelector(".dc-skip").addEventListener("click", done);
    stage.querySelector(".dc-door").addEventListener("click", enter);
    stage.querySelector(".dc-enter").addEventListener("click", enter);
    document.addEventListener("keydown", onKey);
    stage.querySelector(".dc-skip").focus({preventScroll:true});
    if (reduce()) phase("final");
    else {
      later(() => phase("greeting", 550), 1900);
      later(() => phase("interrupt", 180), 5400);
      later(() => phase("rescue", 680), 8050);
      later(() => phase("final", 880), 10000);
    }
    return cleanup;
  }
  function mountCue(host, name) {
    const c = cues[name];
    if (!c) return () => {};
    const el = document.createElement("aside");
    el.className = "dc-toast dc-cue-" + name;
    el.dataset.testid = "cue";
    el.setAttribute("role", "status");
    el.innerHTML = '<div class="dc-toast-art"><div class="dc-toast-burst"></div>' + art(c.image, "", c.character) + '</div><div class="dc-toast-copy"><span class="dc-toast-jp" lang="ja">' + c.jp + '</span><h3>' + c.heading + '</h3><p><b>' + c.character + ':</b> ' + c.text + '</p></div><div class="dc-toast-progress"></div>';
    host.append(el);
    return () => el.remove();
  }
  window.DoraExperience = { mountOpening, mountCue, mountBackground, cues };
})();
