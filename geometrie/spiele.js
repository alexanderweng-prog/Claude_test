// GeoKubo – Lernen & Spielen
// Spielmechanik übernommen aus der eigenen MuI-Lernapp (spiel.js / app.js), umgestaltet für Geometrie mit Kubo.
// Jede richtige Antwort lädt Energie. Ist sie voll, gibt es eine Spielrunde.
//   flug      – Kubo-Flug: gedrückt halten = steigen, goldene Formen sammeln, Tintenklecksen ausweichen
//   faenger   – Formen-Fänger: nur die gesuchte Form fangen
//   jagd      – Winkel-Jagd: rechte Winkel antippen, andere Winkel nicht
//   turm      – Heft-Verteidigung: Türme bauen, Tintenkleckse aufhalten
//   sortieren – Sortier-Rennen: Begriffe in die richtige Kiste sortieren (ohne Fragen dazwischen)
//   stadt     – Kubos Stadt: ruhiges Aufbauspiel
(() => {
  "use strict";

  /* =====================================================================
     TEIL 1: Spiele (Canvas / DOM)
     ===================================================================== */
  let aktiv = null;
  function stopp() { if (aktiv) aktiv.beenden(true); }

  const bildCache = new Map();
  function ladeBild(src) {
    if (bildCache.has(src)) return bildCache.get(src);
    const pr = new Promise((resolve) => {
      if (!src) { resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    bildCache.set(src, pr);
    return pr;
  }

  // ---------- Zeichen-Hilfen ----------
  function zeichneKlecks(ctx, x, y, r, drehung, farbe) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(drehung || 0);
    ctx.fillStyle = farbe || "#2b2d6e";
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7, d = r * (0.78 + 0.22 * Math.sin(i * 2.3));
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.32 + 0.12 * Math.cos(i * 1.7)), 0, Math.PI * 2); ctx.fill();
    }
    ctx.rotate(-(drehung || 0));
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(-r * .33, -r * .12, r * .22, 0, Math.PI * 2); ctx.arc(r * .33, -r * .12, r * .22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath(); ctx.arc(-r * .28, -r * .08, r * .1, 0, Math.PI * 2); ctx.arc(r * .38, -r * .08, r * .1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1.5, r * .08);
    ctx.beginPath(); ctx.moveTo(-r * .55, -r * .45); ctx.lineTo(-r * .15, -r * .3); ctx.moveTo(r * .55, -r * .45); ctx.lineTo(r * .15, -r * .3); ctx.stroke();
    ctx.restore();
  }
  function formPfad(ctx, art, r) {
    ctx.beginPath();
    if (art === "kreis") ctx.arc(0, 0, r, 0, Math.PI * 2);
    else if (art === "oval") ctx.ellipse(0, 0, r, r * 0.58, 0, 0, Math.PI * 2);
    else if (art === "quadrat") ctx.rect(-r * .8, -r * .8, r * 1.6, r * 1.6);
    else if (art === "rechteck") ctx.rect(-r, -r * .58, r * 2, r * 1.16);
    else if (art === "raute") { ctx.moveTo(0, -r); ctx.lineTo(r * .68, 0); ctx.lineTo(0, r); ctx.lineTo(-r * .68, 0); ctx.closePath(); }
    else if (art === "trapez") { ctx.moveTo(-r, r * .6); ctx.lineTo(r, r * .6); ctx.lineTo(r * .48, -r * .6); ctx.lineTo(-r * .48, -r * .6); ctx.closePath(); }
    else if (art === "dreieckR") { ctx.moveTo(-r * .8, r * .7); ctx.lineTo(r * .85, r * .7); ctx.lineTo(-r * .8, -r * .85); ctx.closePath(); }
    else if (art === "dreieckS") { ctx.moveTo(-r, r * .55); ctx.lineTo(r, r * .55); ctx.lineTo(-r * .45, -r * .55); ctx.closePath(); }
    else {
      const n = { dreieck: 3, fuenfeck: 5, sechseck: 6 }[art] || 3;
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath();
    }
  }
  function zeichneForm(ctx, x, y, r, art, farbe, drehung) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(drehung || 0);
    formPfad(ctx, art, r);
    ctx.fillStyle = farbe; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = "#22223b"; ctx.lineJoin = "round"; ctx.stroke();
    ctx.restore();
  }
  function zeichneWinkel(ctx, x, y, L, winkel, drehung, farbe = "#22223b") {
    const a0 = drehung, a1 = drehung + winkel * Math.PI / 180;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = "rgba(255,122,47,.5)";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L * 0.32, -a1, -a0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = farbe; ctx.lineWidth = Math.max(3.5, L * 0.08); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(Math.cos(a0) * L, -Math.sin(a0) * L); ctx.lineTo(0, 0); ctx.lineTo(Math.cos(a1) * L, -Math.sin(a1) * L); ctx.stroke();
    ctx.fillStyle = farbe; ctx.beginPath(); ctx.arc(0, 0, Math.max(3, L * 0.06), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function papier(ctx, B, H, versatz = 0, farbe = "#fffdf6", linie = "#d6e2f5", raster = 24) {
    ctx.fillStyle = farbe; ctx.fillRect(0, 0, B, H);
    ctx.strokeStyle = linie; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -(versatz % raster); x < B; x += raster) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y < H; y += raster) { ctx.moveTo(0, y); ctx.lineTo(B, y); }
    ctx.stroke();
  }

  // ---------- Grundgerüst für Geschicklichkeitsspiele ----------
  function starte(container, opt, erstelle) {
    stopp();
    const { sekunden = 30, leben = 3, bild = "", titel = "Spiel", einheit = "Punkte", anleitung = [] } = opt;
    return new Promise(async (fertig) => {
      const canvas = document.createElement("canvas");
      canvas.className = "spiel-canvas";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `Spielfeld ${titel}. ${anleitung.join(". ")}`);
      canvas.tabIndex = 0;
      container.replaceChildren(canvas);
      const ctx = canvas.getContext("2d");
      const breite = container.clientWidth || 600;
      const B = Math.round(Math.max(320, Math.min(600, breite)));
      const H = B < 560 ? Math.round(B * 1.25) : Math.round(B * 2 / 3);
      canvas.style.aspectRatio = `${B} / ${H}`;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = B * dpr; canvas.height = H * dpr;
      ctx.scale(dpr, dpr);

      const figur = await ladeBild(bild);
      const figurH = 64;
      const figurB = figur ? figurH * (figur.naturalWidth / figur.naturalHeight) : 48;
      const s = { zeit: 0, rest: sekunden, punkte: 0, leben, unverwundbar: 0, countdown: 3, funken: [], blitz: 0, vorbei: false };
      const e = { halten: false, zeigerX: null, zeigerY: null, klicks: [], tasten: new Set() };
      const welt = (ev) => {
        const r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left) * B / r.width, y: (ev.clientY - r.top) * H / r.height };
      };
      const down = (ev) => {
        ev.preventDefault();
        e.halten = true;
        const p = welt(ev); e.zeigerX = p.x; e.zeigerY = p.y;
        if (s.countdown <= 0) e.klicks.push(p);
      };
      const move = (ev) => { if (ev.pointerType === "mouse" || e.halten) { const p = welt(ev); e.zeigerX = p.x; e.zeigerY = p.y; } };
      const up = () => { e.halten = false; };
      const spielTasten = ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyD"];
      const keyDown = (ev) => {
        const ziffer = /^Digit[1-9]$|^Numpad[1-9]$/.test(ev.code);
        if (!spielTasten.includes(ev.code) && !ziffer) return;
        ev.preventDefault();
        if (ev.code === "Space" || ev.code === "ArrowUp" || ev.code === "KeyW") e.halten = true;
        if (ziffer && !ev.repeat && s.countdown <= 0) e.klicks.push({ taste: Number(ev.code.slice(-1)) });
        e.tasten.add(ev.code);
        if (ev.code.startsWith("Arrow") || ev.code === "KeyA" || ev.code === "KeyD") e.zeigerX = null;
      };
      const keyUp = (ev) => {
        e.tasten.delete(ev.code);
        if (ev.code === "Space" || ev.code === "ArrowUp" || ev.code === "KeyW") e.halten = false;
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      window.addEventListener("keydown", keyDown);
      window.addEventListener("keyup", keyUp);
      canvas.focus({ preventScroll: true });

      let rafId = 0, letzte = 0;
      aktiv = {
        beenden(abbruch) {
          if (s.vorbei) return;
          s.vorbei = true;
          cancelAnimationFrame(rafId);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("keydown", keyDown);
          window.removeEventListener("keyup", keyUp);
          aktiv = null;
          fertig({ punkte: s.punkte, leben: s.leben, zeitUm: s.rest <= 0, abgebrochen: !!abbruch });
        }
      };
      const env = {
        ctx, B, H, s, e, figur, figurB, figurH,
        massstab: Math.max(0.75, B / 600),
        funken(x, y, farbe, n = 8, kraft = 240) {
          for (let i = 0; i < n; i++) s.funken.push({ x, y, vx: (Math.random() - .5) * kraft, vy: (Math.random() - .5) * kraft, t: .45, farbe });
        },
        treffer(x, y, dauer = 1.5) {
          if (s.unverwundbar > 0) return false;
          s.leben--; s.unverwundbar = dauer; s.blitz = 0.25;
          env.funken(x, y, "#ef5350", 12, 300);
          return true;
        },
        zeichneFigur(x, y, drehung = 0) {
          if (s.unverwundbar > 0 && Math.floor(s.unverwundbar * 10) % 2 === 0) return;
          ctx.save(); ctx.translate(x, y);
          const schein = ctx.createRadialGradient(0, 0, 4, 0, 0, figurH * 0.75);
          schein.addColorStop(0, "rgba(255, 193, 94, .5)"); schein.addColorStop(1, "rgba(255, 193, 94, 0)");
          ctx.fillStyle = schein; ctx.beginPath(); ctx.arc(0, 0, figurH * 0.75, 0, Math.PI * 2); ctx.fill();
          ctx.rotate(drehung);
          if (figur) ctx.drawImage(figur, -figurB / 2, -figurH / 2, figurB, figurH);
          else { ctx.fillStyle = "#ff7a2f"; ctx.fillRect(-20, -20, 40, 40); }
          ctx.restore();
        }
      };
      const spiel = erstelle(env);

      function zeichneRahmen() {
        for (const f of s.funken) { ctx.globalAlpha = Math.max(0, f.t * 2); ctx.fillStyle = f.farbe; ctx.fillRect(f.x - 2, f.y - 2, 4, 4); }
        ctx.globalAlpha = 1;
        if (s.blitz > 0) { ctx.fillStyle = `rgba(229, 57, 53, ${s.blitz})`; ctx.fillRect(0, 0, B, H); }
        ctx.fillStyle = "rgba(34,34,59,.85)"; ctx.fillRect(0, 0, B, 34);
        ctx.font = "bold 17px system-ui, sans-serif"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffc15e"; ctx.textAlign = "left"; ctx.fillText(`${einheit}: ${s.punkte}`, 12, 18);
        ctx.textAlign = "center"; ctx.fillStyle = "#ff8a80";
        ctx.fillText("♥".repeat(Math.max(0, s.leben)) + "♡".repeat(Math.max(0, leben - s.leben)), B / 2 + (B < 400 ? 20 : 0), 18);
        ctx.textAlign = "right"; ctx.fillStyle = s.rest <= 5 ? "#ff8a80" : "#ffffff";
        ctx.fillText(`${Math.ceil(s.rest)} s`, B - 12, 18);
        if (s.countdown > 0) {
          ctx.fillStyle = "rgba(34,34,59,.72)"; ctx.fillRect(0, 34, B, H - 34);
          ctx.fillStyle = "#fff"; ctx.textAlign = "center";
          ctx.font = "bold 64px system-ui, sans-serif"; ctx.fillText(String(Math.ceil(s.countdown)), B / 2, H / 2 - 30);
          ctx.font = `${B < 450 ? 15 : 18}px system-ui, sans-serif`;
          anleitung.forEach((z, i) => ctx.fillText(z, B / 2, H / 2 + 30 + i * 25));
        }
      }
      function schleife(t) {
        if (s.vorbei) return;
        if (!canvas.isConnected) { aktiv && aktiv.beenden(true); return; }
        const dt = letzte ? Math.min(0.05, (t - letzte) / 1000) : 0;
        letzte = t;
        if (s.countdown > 0) s.countdown -= dt;
        else {
          s.zeit += dt; s.rest = Math.max(0, sekunden - s.zeit);
          if (s.unverwundbar > 0) s.unverwundbar -= dt;
          if (s.blitz > 0) s.blitz = Math.max(0, s.blitz - dt);
          for (const f of s.funken) { f.x += f.vx * dt; f.y += f.vy * dt; f.t -= dt; }
          s.funken = s.funken.filter(f => f.t > 0);
          spiel.update(dt);
          e.klicks.length = 0;
        }
        spiel.zeichne();
        zeichneRahmen();
        if (s.leben <= 0 || s.rest <= 0) { aktiv && aktiv.beenden(false); return; }
        rafId = requestAnimationFrame(schleife);
      }
      rafId = requestAnimationFrame(schleife);
    });
  }

  // ---------- Spiel 1: Kubo-Flug ----------
  const FLUG_STUFEN = {
    leicht: { start: 2.4, abstand: 2.2, abstandMin: 0.95, abbau: 0.025, tempo: 170, beschl: 3, rMin: 13, rVar: 8, welle: 0.3, schutz: 2.5 },
    mittel: { start: 1.8, abstand: 1.6, abstandMin: 0.6, abbau: 0.03, tempo: 200, beschl: 5, rMin: 16, rVar: 10, welle: 0.5, schutz: 2 },
    schwer: { start: 1.2, abstand: 1.15, abstandMin: 0.42, abbau: 0.03, tempo: 245, beschl: 7, rMin: 18, rVar: 11, welle: 0.75, schutz: 1.5 }
  };
  const SAMMEL_FORMEN = ["dreieck", "quadrat", "kreis", "sechseck", "raute"];
  function flug(container, opt = {}) {
    const st = FLUG_STUFEN[opt.stufe] || FLUG_STUFEN.mittel;
    return starte(container, {
      ...opt, titel: "Kubo-Flug", einheit: "Formen",
      anleitung: ["Gedrückt halten = steigen", "Loslassen = sinken", "Goldene Formen sammeln, Klecksen ausweichen!"]
    }, (env) => {
      const { ctx, B, H, s, e, figurB, figurH, massstab } = env;
      const SCHWERKRAFT = 950, SCHUB = 1900, MAX_V = 340;
      const X = Math.round(B * 0.18);
      const z = { y: H / 2, vy: 0, kleckse: [], formen: [], naechsterKlecks: st.start, naechsteForm: 0.4, weg: 0 };
      return {
        update(dt) {
          const tempo = (st.tempo + s.zeit * st.beschl) * massstab;
          z.weg += tempo * 0.35 * dt;
          z.vy += (e.halten ? -SCHUB + SCHWERKRAFT : SCHWERKRAFT) * dt;
          z.vy = Math.max(-MAX_V, Math.min(MAX_V, z.vy));
          z.y += z.vy * dt;
          const rand = figurH / 2 + 6;
          if (z.y < rand + 34) { z.y = rand + 34; z.vy = 0; }
          if (z.y > H - rand) { z.y = H - rand; z.vy = 0; }
          z.naechsterKlecks -= dt;
          if (z.naechsterKlecks <= 0) {
            z.kleckse.push({ x: B + 40, y: 50 + Math.random() * (H - 90), r: st.rMin + Math.random() * st.rVar, phase: Math.random() * 6, welle: Math.random() < st.welle ? 25 + Math.random() * 30 : 0 });
            z.naechsterKlecks = Math.max(st.abstandMin, st.abstand - s.zeit * st.abbau) * (0.75 + Math.random() * 0.5);
          }
          z.naechsteForm -= dt;
          if (z.naechsteForm <= 0) {
            z.formen.push({ x: B + 30, y: 50 + Math.random() * (H - 85), w: 0, art: SAMMEL_FORMEN[Math.floor(Math.random() * SAMMEL_FORMEN.length)] });
            z.naechsteForm = 0.55 + Math.random() * 0.5;
          }
          for (const v of z.kleckse) { v.x -= tempo * dt; v.phase += dt * 3; }
          for (const p of z.formen) { p.x -= tempo * dt; p.w += dt * 3; }
          const gr = Math.min(figurB, figurH) * 0.38;
          for (const p of z.formen) {
            if (Math.hypot(p.x - X, p.y - z.y) < gr + 14) { p.weg = true; s.punkte++; env.funken(p.x, p.y, "#ffc15e", 6, 220); }
          }
          for (const v of z.kleckse) {
            const vy = v.y + Math.sin(v.phase) * v.welle;
            if (Math.hypot(v.x - X, vy - z.y) < gr + v.r * 0.85 && env.treffer(X, z.y, st.schutz)) { v.x = -100; break; }
          }
          z.kleckse = z.kleckse.filter(v => v.x > -50);
          z.formen = z.formen.filter(p => p.x > -40 && !p.weg);
        },
        zeichne() {
          papier(ctx, B, H, z.weg);
          for (const p of z.formen) zeichneForm(ctx, p.x, p.y, 13 + Math.sin(p.w) * 1.2, p.art, "#ffc15e", p.w * 0.4);
          for (const v of z.kleckse) zeichneKlecks(ctx, v.x, v.y + Math.sin(v.phase) * v.welle, v.r, v.phase * 0.3);
          env.zeichneFigur(X, z.y, Math.max(-0.35, Math.min(0.35, z.vy / 900)));
          if (e.halten && s.countdown <= 0 && !(s.unverwundbar > 0 && Math.floor(s.unverwundbar * 10) % 2 === 0)) {
            ctx.fillStyle = "rgba(255, 122, 47, .85)";
            ctx.beginPath(); ctx.moveTo(X - figurB / 2 + 6, z.y + figurH / 2 - 12); ctx.lineTo(X - figurB / 2 - 14 - Math.random() * 8, z.y + figurH / 2 - 4); ctx.lineTo(X - figurB / 2 + 6, z.y + figurH / 2 - 2); ctx.fill();
          }
        }
      };
    });
  }

  // ---------- Spiel 2: Formen-Fänger ----------
  const FAENGER_STUFEN = {
    leicht: { fake: 0.25, fakeMax: 0.4, fakeAnstieg: 0.004, abstand: 0.85, abstandMin: 0.5, abbau: 0.008, fall: 100, beschl: 3 },
    mittel: { fake: 0.35, fakeMax: 0.5, fakeAnstieg: 0.006, abstand: 0.7, abstandMin: 0.35, abbau: 0.01, fall: 125, beschl: 5 },
    schwer: { fake: 0.45, fakeMax: 0.6, fakeAnstieg: 0.006, abstand: 0.55, abstandMin: 0.28, abbau: 0.01, fall: 160, beschl: 7 }
  };
  const ZIELE = {
    dreieck: { name: "Dreiecke", formen: ["dreieck", "dreieckR", "dreieckS"] },
    viereck: { name: "Vierecke", formen: ["quadrat", "rechteck", "raute", "trapez"] },
    kreis: { name: "Kreise", formen: ["kreis"] }
  };
  const ALLE_FORMEN = ["dreieck", "dreieckR", "dreieckS", "quadrat", "rechteck", "raute", "trapez", "kreis", "oval", "fuenfeck", "sechseck"];
  const BUNT = ["#ff7a2f", "#5b8def", "#26a69a", "#ab47bc", "#fdd835", "#ef5350"];
  function faenger(container, opt = {}) {
    const st = FAENGER_STUFEN[opt.stufe] || FAENGER_STUFEN.mittel;
    const zielId = opt.ziel || Object.keys(ZIELE)[Math.floor(Math.random() * 3)];
    const ziel = ZIELE[zielId];
    const falsche = ALLE_FORMEN.filter(f => !ziel.formen.includes(f));
    return starte(container, {
      ...opt, titel: "Formen-Fänger", einheit: ziel.name,
      anleitung: ["Kubo mit Maus, Finger oder ← → bewegen", `Fange nur ${ziel.name}!`, "Allen anderen Formen ausweichen."]
    }, (env) => {
      const { ctx, B, H, s, e, figurB, figurH, massstab } = env;
      const Y = H - figurH / 2 - 8;
      const z = { x: B / 2, dinge: [], naechstes: 0.3 };
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      return {
        update(dt) {
          const tempo = 460 * massstab;
          if (e.tasten.has("ArrowLeft") || e.tasten.has("KeyA")) z.x -= tempo * dt;
          else if (e.tasten.has("ArrowRight") || e.tasten.has("KeyD")) z.x += tempo * dt;
          else if (e.zeigerX !== null) z.x += (e.zeigerX - z.x) * Math.min(1, dt * 14);
          z.x = Math.max(figurB / 2, Math.min(B - figurB / 2, z.x));
          z.naechstes -= dt;
          if (z.naechstes <= 0) {
            const falsch = Math.random() < Math.min(st.fakeMax, st.fake + s.zeit * st.fakeAnstieg);
            z.dinge.push({ x: 30 + Math.random() * (B - 60), y: 60, vy: (st.fall + s.zeit * st.beschl + Math.random() * 60) * massstab, falsch, art: pick(falsch ? falsche : ziel.formen), farbe: pick(BUNT), dreh: Math.random() * 6, dv: (Math.random() - .5) * 2 });
            z.naechstes = Math.max(st.abstandMin, st.abstand - s.zeit * st.abbau) * (0.7 + Math.random() * 0.6);
          }
          for (const d of z.dinge) { d.y += d.vy * dt; d.dreh += d.dv * dt; }
          const fangB = figurB * 0.5 + 16;
          for (const d of z.dinge) {
            if (d.y > Y - figurH * 0.45 && d.y < Y + figurH * 0.2 && Math.abs(d.x - z.x) < fangB) {
              d.weg = true;
              if (d.falsch) env.treffer(d.x, d.y, 1);
              else { s.punkte++; env.funken(d.x, d.y, "#ffc15e", 8, 240); }
            }
          }
          z.dinge = z.dinge.filter(d => !d.weg && d.y < H + 30);
        },
        zeichne() {
          papier(ctx, B, H, 0, "#f6f2ff", "#e3daf7", 28);
          for (const d of z.dinge) zeichneForm(ctx, d.x, d.y, 18, d.art, d.farbe, d.dreh);
          env.zeichneFigur(z.x, Y, 0);
          ctx.font = "bold 16px system-ui, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
          const t = `Fange nur: ${ziel.name}`; const w = ctx.measureText(t).width + 20;
          ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(8, 40, w, 26);
          ctx.strokeStyle = "#ff7a2f"; ctx.lineWidth = 2; ctx.strokeRect(8, 40, w, 26);
          ctx.fillStyle = "#22223b"; ctx.fillText(t, 18, 53);
        }
      };
    });
  }

  // ---------- Spiel 3: Winkel-Jagd ----------
  const JAGD_STUFEN = {
    leicht: { sp: 3, ze: 3, dauer: 2.2, dauerMin: 1.4, dauerAbbau: 0.015, abstand: 1.0, abstandMin: 0.6, abstandAbbau: 0.008, falle: 0.35, falsch: [35, 145, 45, 135, 160, 20] },
    mittel: { sp: 3, ze: 3, dauer: 1.7, dauerMin: 0.9, dauerAbbau: 0.02, abstand: 0.8, abstandMin: 0.4, abstandAbbau: 0.012, falle: 0.4, falsch: [60, 120, 70, 110, 50, 130] },
    schwer: { sp: 4, ze: 4, dauer: 1.4, dauerMin: 0.7, dauerAbbau: 0.02, abstand: 0.6, abstandMin: 0.3, abstandAbbau: 0.01, falle: 0.45, falsch: [72, 108, 76, 104, 65, 115] }
  };
  function jagd(container, opt = {}) {
    const st = JAGD_STUFEN[opt.stufe] || JAGD_STUFEN.mittel;
    const tastatur = st.sp * st.ze <= 9;
    return starte(container, {
      ...opt, titel: "Winkel-Jagd", einheit: "rechte Winkel",
      anleitung: [tastatur ? "Rechte Winkel (90°) antippen (oder Taste 1–9)" : "Rechte Winkel (90°) antippen", "Andere Winkel NICHT antippen!", "Tipp: Stell dir eine Blattecke vor."]
    }, (env) => {
      const { ctx, B, H, s, e } = env;
      const SP = st.sp, ZE = st.ze, oben = 44, rand = SP > 3 ? 9 : 12;
      const feldB = (B - rand * (SP + 1)) / SP;
      const feldH = (H - oben - rand * (ZE + 1)) / ZE;
      const felder = [];
      for (let r = 0; r < ZE; r++) for (let c = 0; c < SP; c++)
        felder.push({ x: rand + c * (feldB + rand), y: oben + rand + r * (feldH + rand), inhalt: null, rot: 0, gruen: 0 });
      const z = { naechstes: 0.4 };
      const mitte = (f) => ({ x: f.x + feldB / 2, y: f.y + feldH / 2 + feldH * 0.12 });
      function tippe(f) {
        if (!f || !f.inhalt) return;
        const m = mitte(f);
        if (f.inhalt.art === "recht") { s.punkte++; f.gruen = 0.3; env.funken(m.x, m.y, "#43a047", 10, 260); }
        else { f.rot = 0.4; env.treffer(m.x, m.y, 0.3); }
        f.inhalt = null;
      }
      return {
        update(dt) {
          for (const k of e.klicks) {
            if (k.taste) { if (tastatur) tippe(felder[k.taste - 1]); }
            else tippe(felder.find(f => k.x >= f.x && k.x <= f.x + feldB && k.y >= f.y && k.y <= f.y + feldH));
          }
          for (const f of felder) {
            if (f.rot > 0) f.rot -= dt;
            if (f.gruen > 0) f.gruen -= dt;
            if (f.inhalt) { f.inhalt.t -= dt; f.inhalt.auf = Math.min(1, f.inhalt.auf + dt * 8); if (f.inhalt.t <= 0) f.inhalt = null; }
          }
          z.naechstes -= dt;
          if (z.naechstes <= 0) {
            const frei = felder.filter(f => !f.inhalt);
            if (frei.length) {
              const f = frei[Math.floor(Math.random() * frei.length)];
              const dauer = Math.max(st.dauerMin, st.dauer - s.zeit * st.dauerAbbau);
              const falle = Math.random() < st.falle;
              f.inhalt = { art: falle ? "falsch" : "recht", winkel: falle ? st.falsch[Math.floor(Math.random() * st.falsch.length)] : 90, t: dauer, dauer, auf: 0, dreh: Math.random() * Math.PI * 2 };
            }
            z.naechstes = Math.max(st.abstandMin, st.abstand - s.zeit * st.abstandAbbau) * (0.7 + Math.random() * 0.6);
          }
        },
        zeichne() {
          ctx.fillStyle = "#efe9fb"; ctx.fillRect(0, 0, B, H);
          felder.forEach((f, i) => {
            ctx.fillStyle = f.rot > 0 ? "#fbd5d5" : f.gruen > 0 ? "#d4f1dd" : "#ffffff";
            ctx.fillRect(f.x, f.y, feldB, feldH);
            ctx.strokeStyle = "#cfc6ea"; ctx.lineWidth = 2; ctx.strokeRect(f.x, f.y, feldB, feldH);
            ctx.fillStyle = "#9b8fc4"; ctx.font = "bold 12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
            if (tastatur) ctx.fillText(String(i + 1), f.x + 7, f.y + 6);
            if (f.inhalt) {
              const L = Math.min(feldB * 0.42, feldH * 0.55) * f.inhalt.auf;
              // Scheitel so verschieben, dass der Winkel mittig im Feld liegt
              const mid = f.inhalt.dreh + f.inhalt.winkel * Math.PI / 360;
              const m = { x: f.x + feldB / 2 - Math.cos(mid) * L * 0.45, y: f.y + feldH / 2 + Math.sin(mid) * L * 0.45 };
              if (L > 2) { ctx.save(); ctx.beginPath(); ctx.rect(f.x + 2, f.y + 2, feldB - 4, feldH - 13); ctx.clip(); zeichneWinkel(ctx, m.x, m.y, L, f.inhalt.winkel, f.inhalt.dreh); ctx.restore(); }
              ctx.fillStyle = "#ff7a2f";
              ctx.fillRect(f.x + 6, f.y + feldH - 9, (feldB - 12) * Math.max(0, f.inhalt.t / f.inhalt.dauer), 4);
            }
          });
        }
      };
    });
  }

  // ---------- Spiel 4: Heft-Verteidigung (Turmverteidigung) ----------
  const TURM_TYPEN = {
    geodreieck: { name: "Geodreieck", icon: "📐", preis: 3, reichweite: 1.7, takt: 1.0, schaden: 1.1, farbe: "#ef6c00", text: "Günstig und solide" },
    zirkel: { name: "Zirkel", icon: "🧭", preis: 5, reichweite: 2.7, takt: 0.55, schaden: 2.6, farbe: "#1e66d0", text: "Grosse Reichweite, starker Schuss" },
    bleistift: { name: "Bleistift", icon: "✏️", preis: 7, reichweite: 1.5, takt: 3.2, schaden: 0.75, farbe: "#c79a00", text: "Schiesst sehr schnell" },
    lineal: { name: "Lineal-Sperre", icon: "📏", preis: 4, reichweite: 1.6, takt: 0, schaden: 0, bremse: 0.5, farbe: "#5b3fa6", text: "Bremst Kleckse in der Nähe" }
  };
  const TURM_STUFEN = {
    leicht: { leben: 15, start: 10, hp: 0.7, tempo: 0.85, anzahl: 0.8, bonus: 3 },
    mittel: { leben: 10, start: 8, hp: 1, tempo: 1, anzahl: 1, bonus: 2 },
    schwer: { leben: 8, start: 9, hp: 1.25, tempo: 1.12, anzahl: 1.15, bonus: 1 }
  };
  const GEGNER = {
    klecks: { hp: 3, v: 1.1, r: 0.27, schaden: 1, farbe: "#2b2d6e" },
    krakel: { hp: 2, v: 1.9, r: 0.21, schaden: 1, farbe: "#00897b" },
    fleck: { hp: 9, v: 0.72, r: 0.34, schaden: 2, farbe: "#6a1b9a" },
    boss: { hp: 32, v: 0.55, r: 0.44, schaden: 5, farbe: "#111111" }
  };
  const TURM_KARTEN = {
    quer: { sp: 12, ze: 7, weg: [[-1, 1], [3, 1], [3, 5], [7, 5], [7, 1], [10, 1], [10, 4], [11, 4]] },
    hoch: { sp: 7, ze: 10, weg: [[1, -1], [1, 2], [5, 2], [5, 5], [1, 5], [1, 8], [5, 8], [5, 9]] }
  };
  const turmWert = (t, key) => {
    const T = TURM_TYPEN[t.typ], s = t.stufe - 1;
    if (key === "schaden") return T.schaden * (1 + 0.6 * s);
    if (key === "reichweite") return T.reichweite * (1 + 0.12 * s);
    if (key === "takt") return T.takt * (1 + 0.25 * s);
    if (key === "bremse") return Math.max(0.3, (T.bremse || 1) - 0.08 * s);
    return 0;
  };
  const upgradePreis = (t) => t.stufe >= 3 ? null : Math.round(TURM_TYPEN[t.typ].preis * (t.stufe === 1 ? 1.2 : 1.8));
  const verkaufWert = (t) => Math.floor(t.investiert / 2);
  function wegZellen(karte) {
    const set = new Set();
    for (let i = 1; i < karte.weg.length; i++) {
      const [x1, y1] = karte.weg[i - 1], [x2, y2] = karte.weg[i];
      const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      for (let k = 0; k <= n; k++) {
        const x = x1 + Math.sign(x2 - x1) * k, y = y1 + Math.sign(y2 - y1) * k;
        if (x >= 0 && y >= 0 && x < karte.sp && y < karte.ze) set.add(x + "," + y);
      }
    }
    return set;
  }
  function neuesTurmSpiel(stufe) {
    const st = TURM_STUFEN[stufe] || TURM_STUFEN.mittel;
    return { stufe, leben: st.leben, maxLeben: st.leben, muenzen: st.start, welle: 1, tuerme: [], layout: null };
  }
  function wellenGegner(w, st) {
    const n = Math.min(40, Math.round((4 + w * 1.6) * st.anzahl));
    const liste = [];
    for (let i = 0; i < n; i++) {
      let art = "klecks";
      if (w >= 2 && i % 4 === 3) art = "krakel";
      if (w >= 3 && i % 6 === 5) art = "fleck";
      if (w % 5 === 0 && i === n - 1) art = "boss";
      const g = GEGNER[art];
      const hp = g.hp * Math.pow(1.17, w - 1) * st.hp;
      liste.push({ art, hp, max: hp, v: g.v * st.tempo, r: g.r, schaden: g.schaden, farbe: g.farbe, start: i * 0.75, dist: 0, aktiv: false, weg: false, dreh: Math.random() * 6 });
    }
    return liste;
  }
  async function turmFeld(container, spiel, bildSrc) {
    if (!spiel.layout) spiel.layout = (container.clientWidth || 600) < 560 ? "hoch" : "quer";
    const karte = TURM_KARTEN[spiel.layout];
    const breite = Math.max(280, Math.min(720, container.clientWidth || 600));
    const oben = 34;
    const maxHoehe = Math.max(260, Math.round((window.innerHeight || 800) * 0.55)) - oben;
    const zelle = Math.max(26, Math.floor(Math.min(breite / karte.sp, maxHoehe / karte.ze)));
    const B = zelle * karte.sp, H = zelle * karte.ze + oben;
    const canvas = document.createElement("canvas");
    canvas.className = "spiel-canvas turm-canvas";
    canvas.style.aspectRatio = `${B} / ${H}`;
    canvas.style.width = `${B}px`;
    canvas.style.touchAction = "manipulation";
    canvas.tabIndex = 0;
    container.replaceChildren(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = B * dpr; canvas.height = H * dpr; ctx.scale(dpr, dpr);
    const figur = await ladeBild(bildSrc);
    const wege = wegZellen(karte);
    const px = (cx) => (cx + 0.5) * zelle;
    const py = (cy) => oben + (cy + 0.5) * zelle;
    const abschnitte = [];
    let gesamt = 0;
    for (let i = 1; i < karte.weg.length; i++) {
      const a = karte.weg[i - 1], b = karte.weg[i];
      const l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      abschnitte.push({ a, b, l, ab: gesamt }); gesamt += l;
    }
    const position = (dist) => {
      for (const s of abschnitte) {
        if (dist <= s.ab + s.l) {
          const t = s.l ? (dist - s.ab) / s.l : 0;
          return { x: s.a[0] + (s.b[0] - s.a[0]) * t, y: s.a[1] + (s.b[1] - s.a[1]) * t };
        }
      }
      const z = karte.weg[karte.weg.length - 1]; return { x: z[0], y: z[1] };
    };
    const ziel = karte.weg[karte.weg.length - 1];

    function zeichneTurm(t, schiesst) {
      const T = TURM_TYPEN[t.typ];
      const x = px(t.sp), y = py(t.ze), r = zelle * 0.42;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeStyle = T.farbe; ctx.lineWidth = 2.5; ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (t.typ === "geodreieck") {
        ctx.fillStyle = "rgba(239,108,0,.35)"; ctx.strokeStyle = T.farbe; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-r * .7, r * .5); ctx.lineTo(r * .7, r * .5); ctx.lineTo(0, -r * .65); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(i * r * .25, r * .5); ctx.lineTo(i * r * .25, r * .3); } ctx.stroke();
      } else if (t.typ === "zirkel") {
        ctx.strokeStyle = T.farbe; ctx.lineWidth = Math.max(2, r * .16);
        ctx.beginPath(); ctx.moveTo(0, -r * .45); ctx.lineTo(-r * .45, r * .65); ctx.moveTo(0, -r * .45); ctx.lineTo(r * .45, r * .65); ctx.stroke();
        ctx.fillStyle = T.farbe; ctx.beginPath(); ctx.arc(0, -r * .55, r * .17, 0, Math.PI * 2); ctx.fill();
      } else if (t.typ === "bleistift") {
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = "#fdd835"; ctx.fillRect(-r * .2, -r * .7, r * .4, r * 1.05);
        ctx.fillStyle = "#f8c9a0"; ctx.beginPath(); ctx.moveTo(-r * .2, r * .35); ctx.lineTo(r * .2, r * .35); ctx.lineTo(0, r * .75); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#22223b"; ctx.beginPath(); ctx.moveTo(-r * .07, r * .61); ctx.lineTo(r * .07, r * .61); ctx.lineTo(0, r * .75); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#e57373"; ctx.fillRect(-r * .2, -r * .82, r * .4, r * .14);
      } else {
        ctx.fillStyle = "rgba(91,63,166,.25)"; ctx.fillRect(-r * .8, -r * .25, r * 1.6, r * .5);
        ctx.strokeStyle = T.farbe; ctx.lineWidth = 2; ctx.strokeRect(-r * .8, -r * .25, r * 1.6, r * .5);
        ctx.beginPath(); for (let i = 0; i <= 6; i++) { const xx = -r * .8 + i * r * 1.6 / 6; ctx.moveTo(xx, -r * .25); ctx.lineTo(xx, i % 2 ? -r * .05 : r * .05); } ctx.stroke();
      }
      ctx.restore(); ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = "#22223b";
      for (let i = 0; i < t.stufe; i++) { ctx.beginPath(); ctx.arc(-r + 5 + i * 7, r - 5, 2.4, 0, Math.PI * 2); ctx.fill(); }
      if (schiesst) { ctx.fillStyle = "rgba(255,193,94,.35)"; ctx.fillRect(-r, -r, r * 2, r * 2); }
      ctx.restore();
    }
    function zeichneFeld({ gegner = [], schuesse = [], auswahl = null, vorschau = null, bremsZeit = 0, text = "" }) {
      ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, B, H);
      ctx.strokeStyle = "#dce6f6"; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 0; x <= karte.sp; x++) { ctx.moveTo(x * zelle, oben); ctx.lineTo(x * zelle, H); }
      for (let y = 0; y <= karte.ze; y++) { ctx.moveTo(0, oben + y * zelle); ctx.lineTo(B, oben + y * zelle); }
      ctx.stroke();
      // Weg der Kleckse
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = "#e7ddff"; ctx.lineWidth = zelle * 0.86;
      ctx.beginPath(); karte.weg.forEach(([x, y], i) => i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))); ctx.stroke();
      ctx.strokeStyle = "rgba(91,63,166,.45)"; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
      ctx.beginPath(); karte.weg.forEach(([x, y], i) => i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))); ctx.stroke();
      ctx.setLineDash([]);
      // Ziel: Kubos Heft
      const zx = px(ziel[0]), zy = py(ziel[1]), m = zelle * 0.42;
      ctx.fillStyle = "#ff7a2f"; ctx.fillRect(zx - m, zy - m, m * 1.6, m * 2);
      ctx.fillStyle = "#fff"; ctx.fillRect(zx - m + 4, zy - m + 4, m * 1.6 - 8, m * 2 - 8);
      ctx.strokeStyle = "#c9d3ea"; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 1; i < 5; i++) { ctx.moveTo(zx - m + 6, zy - m + 4 + i * m * 0.38); ctx.lineTo(zx + m * 0.6 - 6, zy - m + 4 + i * m * 0.38); }
      ctx.stroke();
      if (figur) {
        const fh = zelle * 0.95, fb = fh * figur.naturalWidth / figur.naturalHeight;
        const gx = ziel[0] > 0 ? zx - zelle * 0.8 : zx + zelle * 0.8;
        ctx.drawImage(figur, gx - fb / 2, zy - fh / 2, fb, fh);
      }
      const ring = (t) => {
        ctx.fillStyle = "rgba(91,63,166,.08)"; ctx.strokeStyle = "rgba(91,63,166,.6)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px(t.sp), py(t.ze), turmWert(t, "reichweite") * zelle, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      };
      if (auswahl) ring(auswahl);
      if (vorschau) ring(vorschau);
      for (const t of spiel.tuerme) if (t.typ === "lineal" && bremsZeit) {
        const p = (bremsZeit * 1.5) % 1;
        ctx.strokeStyle = `rgba(91,63,166, ${0.5 - 0.4 * p})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px(t.sp), py(t.ze), turmWert(t, "reichweite") * zelle * (0.6 + 0.4 * p), 0, Math.PI * 2); ctx.stroke();
      }
      for (const t of spiel.tuerme) zeichneTurm(t, t.blitz > 0);
      for (const g of gegner) {
        if (!g.aktiv || g.weg) continue;
        const p = position(g.dist), x = px(p.x), y = py(p.y), r = g.r * zelle;
        zeichneKlecks(ctx, x, y, r, g.dreh, g.farbe);
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x - r, y - r - 10, r * 2, 4);
        ctx.fillStyle = g.gebremst ? "#9575cd" : "#43a047"; ctx.fillRect(x - r, y - r - 10, r * 2 * Math.max(0, g.hp / g.max), 4);
      }
      for (const s of schuesse) {
        ctx.strokeStyle = s.farbe; ctx.globalAlpha = Math.min(1, s.t * 10); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(34,34,59,.88)"; ctx.fillRect(0, 0, B, oben);
      const schmal = B < 360;
      ctx.font = `bold ${schmal ? 14 : 16}px system-ui, sans-serif`; ctx.textBaseline = "middle";
      ctx.textAlign = "left"; ctx.fillStyle = "#c6b8ff"; ctx.fillText(`Welle ${spiel.welle}`, 8, 18);
      ctx.textAlign = "center"; ctx.fillStyle = "#ff8a80"; ctx.fillText(`♥ ${Math.max(0, spiel.leben)}`, B * (schmal ? 0.47 : 0.5), 18);
      ctx.textAlign = "right"; ctx.fillStyle = "#ffc15e";
      ctx.fillText(text || `Münzen: ${spiel.muenzen}`, B - 8, 18);
    }
    const zelleBei = (ev) => {
      const r = canvas.getBoundingClientRect();
      const x = (ev.clientX - r.left) * B / r.width, y = (ev.clientY - r.top) * H / r.height - oben;
      if (y < 0) return null;
      return { sp: Math.floor(x / zelle), ze: Math.floor(y / zelle) };
    };
    const frei = (sp, ze) => sp >= 0 && ze >= 0 && sp < karte.sp && ze < karte.ze && !wege.has(sp + "," + ze) &&
      !(sp === ziel[0] && ze === ziel[1]) && !spiel.tuerme.some(t => t.sp === sp && t.ze === ze);
    return { canvas, ctx, karte, zelle, B, H, px, py, position, gesamt, zeichneFeld, zelleBei, frei };
  }
  async function turmBau(container, spiel, { bild = "", onKlick, auswahl, typ } = {}) {
    stopp();
    const f = await turmFeld(container, spiel, bild);
    let vorschau = null;
    const neu = () => f.zeichneFeld({ auswahl: auswahl ? auswahl() : null, vorschau });
    f.canvas.addEventListener("pointermove", (ev) => {
      const z = f.zelleBei(ev); const gew = typ ? typ() : null;
      vorschau = z && gew && f.frei(z.sp, z.ze) ? { typ: gew, stufe: 1, sp: z.sp, ze: z.ze } : null;
      neu();
    });
    f.canvas.addEventListener("pointerleave", () => { vorschau = null; neu(); });
    f.canvas.addEventListener("click", (ev) => {
      const z = f.zelleBei(ev); if (!z || !onKlick) return;
      const turm = spiel.tuerme.find(t => t.sp === z.sp && t.ze === z.ze) || null;
      onKlick({ sp: z.sp, ze: z.ze, turm, frei: f.frei(z.sp, z.ze) });
    });
    neu();
    return { neu };
  }
  function turmWelle(container, spiel, { bild = "", tempo = () => 1 } = {}) {
    stopp();
    return new Promise(async (fertig) => {
      const f = await turmFeld(container, spiel, bild);
      const st = TURM_STUFEN[spiel.stufe] || TURM_STUFEN.mittel;
      const gegner = wellenGegner(spiel.welle, st);
      let schuesse = [], zeit = 0, rafId = 0, letzte = 0, vorbei = false, besiegt = 0;
      const lebenVorher = spiel.leben;
      for (const t of spiel.tuerme) t.abkuehlung = 0.2;
      aktiv = {
        beenden(abbruch) {
          if (vorbei) return; vorbei = true; cancelAnimationFrame(rafId); aktiv = null;
          fertig({ abgebrochen: !!abbruch, verloren: lebenVorher - spiel.leben, besiegt, ueberlebt: spiel.leben > 0 });
        }
      };
      function update(dt) {
        zeit += dt;
        for (const g of gegner) g.gebremst = false;
        for (const t of spiel.tuerme) if (t.typ === "lineal") {
          const rw = turmWert(t, "reichweite");
          for (const g of gegner) if (g.aktiv && !g.weg) {
            const p = f.position(g.dist);
            if (Math.hypot(p.x - t.sp, p.y - t.ze) <= rw) g.gebremst = Math.min(g.gebremst || 1, turmWert(t, "bremse"));
          }
        }
        for (const g of gegner) {
          if (g.weg) continue;
          if (!g.aktiv) { if (zeit >= g.start) g.aktiv = true; else continue; }
          g.dist += g.v * (g.gebremst || 1) * dt; g.dreh += dt * 2;
          if (g.dist >= f.gesamt) { g.weg = true; spiel.leben -= g.schaden; }
        }
        for (const t of spiel.tuerme) {
          if (t.blitz > 0) t.blitz -= dt;
          if (t.typ === "lineal") continue;
          t.abkuehlung -= dt;
          if (t.abkuehlung > 0) continue;
          const rw = turmWert(t, "reichweite");
          let ziel = null;
          for (const g of gegner) {
            if (!g.aktiv || g.weg) continue;
            const p = f.position(g.dist);
            if (Math.hypot(p.x - t.sp, p.y - t.ze) <= rw && (!ziel || g.dist > ziel.dist)) ziel = g;
          }
          if (!ziel) continue;
          t.abkuehlung = 1 / turmWert(t, "takt"); t.blitz = 0.08;
          ziel.hp -= turmWert(t, "schaden");
          const p = f.position(ziel.dist);
          schuesse.push({ x1: f.px(t.sp), y1: f.py(t.ze), x2: f.px(p.x), y2: f.py(p.y), t: 0.1, farbe: TURM_TYPEN[t.typ].farbe });
          if (ziel.hp <= 0) { ziel.weg = true; besiegt++; }
        }
        for (const s of schuesse) s.t -= dt;
        schuesse = schuesse.filter(s => s.t > 0);
      }
      function schleife(t) {
        if (vorbei) return;
        if (!f.canvas.isConnected) { aktiv && aktiv.beenden(true); return; }
        const dt = letzte ? Math.min(0.05, (t - letzte) / 1000) : 0; letzte = t;
        const faktor = tempo();
        for (let i = 0; i < faktor; i++) update(dt);
        const rest = gegner.filter(g => !g.weg).length;
        f.zeichneFeld({ gegner, schuesse, bremsZeit: zeit, text: `Kleckse: ${rest}` });
        if (spiel.leben <= 0 || rest === 0) { aktiv && aktiv.beenden(false); return; }
        rafId = requestAnimationFrame(schleife);
      }
      rafId = requestAnimationFrame(schleife);
    });
  }
  const TD = {
    TYPEN: TURM_TYPEN, STUFEN: TURM_STUFEN,
    neuesSpiel: neuesTurmSpiel, bau: turmBau, welle: turmWelle, upgradePreis, verkaufWert,
    wellenBonus: (spiel) => (TURM_STUFEN[spiel.stufe] || TURM_STUFEN.mittel).bonus
  };

  // ---------- Spiel 5: Sortier-Rennen ----------
  const SORT_STUFEN = {
    leicht: { dauer: 7.5, min: 4.5, leben: 5 },
    mittel: { dauer: 5.5, min: 3.0, leben: 3 },
    schwer: { dauer: 3.8, min: 2.2, leben: 3 }
  };
  function sortieren(container, { satz, stufe = "mittel" } = {}) {
    stopp();
    return new Promise((fertig) => {
      const st = SORT_STUFEN[stufe] || SORT_STUFEN.mittel;
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
      const kats = satz.kategorien.map(k => k.name);
      const karten = satz.kategorien.flatMap((k, i) => k.begriffe.map(text => ({ text, kat: i })));
      for (let i = karten.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [karten[i], karten[j]] = [karten[j], karten[i]]; }
      const s = { i: 0, y: 0, dauer: st.dauer, leben: st.leben, punkte: 0, serie: 0, besteSerie: 0, pause: 3, start: true, fehler: [], vorbei: false };
      const kopf = el("div", "sort-kopf");
      const anzeigePunkte = el("span", "sort-punkte"), anzeigeLeben = el("span", "sort-leben"), anzeigeFortschritt = el("span", "sort-fortschritt");
      kopf.append(anzeigePunkte, anzeigeLeben, anzeigeFortschritt);
      const arena = el("div", "sort-arena");
      const karte = el("div", "sort-karte");
      karte.setAttribute("aria-live", "polite");
      const hinweis = el("div", "sort-hinweis");
      arena.append(karte, hinweis);
      const kisten = el("div", "sort-kisten");
      kisten.style.gridTemplateColumns = `repeat(${kats.length}, minmax(0, 1fr))`;
      const knoepfe = kats.map((name, i) => {
        const b = el("button", "sort-kiste");
        b.type = "button";
        b.append(el("span", "sort-nr", String(i + 1)), el("span", "sort-name", name));
        b.addEventListener("click", () => waehle(i));
        kisten.append(b);
        return b;
      });
      container.replaceChildren(kopf, arena, kisten);
      function anzeigen() {
        anzeigePunkte.textContent = `✔ ${s.punkte}${s.serie >= 3 ? `  🔥 ${s.serie}` : ""}`;
        anzeigeLeben.textContent = "♥".repeat(Math.max(0, s.leben)) + "♡".repeat(Math.max(0, st.leben - s.leben));
        anzeigeFortschritt.textContent = `Karte ${Math.min(s.i + 1, karten.length)} / ${karten.length}`;
      }
      function zeigeKarte() {
        karte.className = "sort-karte";
        karte.textContent = karten[s.i].text;
        karte.style.setProperty("--py", "0px");
        hinweis.textContent = "";
        knoepfe.forEach(b => b.classList.remove("richtig", "falsch"));
        s.y = 0;
      }
      function waehle(k) {
        if (s.vorbei || s.pause > 0 || s.i >= karten.length) return;
        const c = karten[s.i];
        if (k === c.kat) {
          s.punkte++; s.serie++; s.besteSerie = Math.max(s.besteSerie, s.serie);
          s.dauer = Math.max(st.min, s.dauer * 0.95);
          karte.classList.add("ok"); knoepfe[k].classList.add("richtig");
          s.pause = 0.45;
        } else fehler(k);
        anzeigen();
      }
      function fehler(gewaehlt) {
        const c = karten[s.i];
        s.leben--; s.serie = 0;
        s.fehler.push({ text: c.text, richtig: kats[c.kat], gewaehlt: gewaehlt === null ? null : kats[gewaehlt] });
        karte.classList.add("nok");
        knoepfe[c.kat].classList.add("richtig");
        if (gewaehlt !== null) knoepfe[gewaehlt].classList.add("falsch");
        hinweis.textContent = (gewaehlt === null ? "Zu spät! " : "") + `Richtig: ${kats[c.kat]}`;
        s.pause = 1.8;
      }
      const tasten = (ev) => {
        let k = -1;
        if (/^(Digit|Numpad)[1-4]$/.test(ev.code)) k = Number(ev.code.slice(-1)) - 1;
        else if (ev.code === "ArrowLeft") k = 0;
        else if (ev.code === "ArrowRight") k = kats.length - 1;
        if (k < 0 || k >= kats.length) return;
        ev.preventDefault(); waehle(k);
      };
      window.addEventListener("keydown", tasten);
      let rafId = 0, letzte = 0;
      aktiv = {
        beenden(abbruch) {
          if (s.vorbei) return; s.vorbei = true; cancelAnimationFrame(rafId);
          window.removeEventListener("keydown", tasten); aktiv = null;
          fertig({ abgebrochen: !!abbruch, punkte: s.punkte, max: karten.length, fehler: s.fehler, leben: s.leben, besteSerie: s.besteSerie });
        }
      };
      function schleife(t) {
        if (s.vorbei) return;
        if (!arena.isConnected) { aktiv && aktiv.beenden(true); return; }
        const dt = letzte ? Math.min(0.05, (t - letzte) / 1000) : 0; letzte = t;
        if (s.pause > 0) {
          s.pause -= dt;
          if (s.start) karte.textContent = s.pause > 0 ? `${Math.ceil(s.pause)}` : "";
          if (s.pause <= 0) {
            if (s.start) { s.start = false; karte.classList.remove("start"); }
            else s.i++;
            if (s.leben <= 0 || s.i >= karten.length) { anzeigen(); aktiv && aktiv.beenden(false); return; }
            zeigeKarte(); anzeigen();
          }
        } else {
          s.y += dt / s.dauer;
          const weg = Math.max(0, arena.clientHeight - karte.offsetHeight - 52);
          karte.style.setProperty("--py", `${Math.round(Math.min(1, s.y) * weg)}px`);
          if (s.y >= 1) { fehler(null); anzeigen(); }
        }
        rafId = requestAnimationFrame(schleife);
      }
      karte.classList.add("start");
      hinweis.textContent = `Sortiere jede Karte in die richtige Kiste, bevor sie unten ankommt. Tippen oder Tasten 1–${kats.length}.`;
      anzeigen();
      rafId = requestAnimationFrame(schleife);
    });
  }

  // Sortieraufgaben zur Geometrie
  function winkelSatz() {
    const z = (a, b, n) => { const s = new Set(); while (s.size < n) s.add(a + Math.floor(Math.random() * (b - a + 1))); return [...s].map(x => x + "°"); };
    return { titel: "Winkelarten", kategorien: [
      { name: "spitz", begriffe: z(5, 85, 4) }, { name: "recht", begriffe: ["90°", "ein Viertel einer Drehung", "Ecke eines Blattes"] },
      { name: "stumpf", begriffe: z(95, 175, 4) }, { name: "überstumpf", begriffe: z(185, 355, 3) }] };
  }
  const SORTIER_SAETZE = [
    { id: "winkel", erzeuge: winkelSatz, titel: "Winkelarten", text: "spitz · recht · stumpf · überstumpf" },
    { id: "lage", titel: "Parallel oder senkrecht?", kategorien: [
      { name: "parallel", begriffe: ["Eisenbahnschienen", "Notenlinien", "Linien im Heft", "Leitersprossen", "Streifen am Fussgängerstreifen", "linker und rechter Rand eines Blattes", "Saiten einer Gitarre"] },
      { name: "senkrecht", begriffe: ["Fahnenmast und Boden", "Kreuz in der Schweizer Fahne", "Uhrzeiger um 3 Uhr", "Fensterkreuz", "Tischbein und Tischplatte", "Hausmauer und Boden", "Ecke eines Blattes"] }] },
    { id: "umfang", titel: "Umfang oder Fläche?", kategorien: [
      { name: "Umfang", begriffe: ["Zaun um den Garten", "Rahmen um ein Bild", "Lichterkette ums Fenster", "eine Runde um den Sportplatz", "Bordüre an der Zimmerwand", "Band um einen Kuchen", "Kantenschutz am Tisch"] },
      { name: "Fläche", begriffe: ["Teppich für das Zimmer", "Rasen säen", "Wand streichen", "Plättli am Boden", "Tischtuch", "Geschenkpapier", "Solarzellen auf dem Dach"] }] },
    { id: "koerper", titel: "Körper im Alltag", kategorien: [
      { name: "Würfel", begriffe: ["Spielwürfel", "Zuckerwürfel", "Bouillonwürfel", "Zauberwürfel", "Eiswürfel"] },
      { name: "Quader", begriffe: ["Schuhschachtel", "Ziegelstein", "Buch", "Milchpackung", "Kleiderschrank", "Radiergummi"] },
      { name: "Zylinder", begriffe: ["Konservendose", "Kerze", "Trinkhalm", "WC-Rolle", "Baumstamm", "Batterie"] },
      { name: "Kegel", begriffe: ["Eistüte", "Partyhut", "Verkehrshütchen", "Zipfelmütze", "Trichter"] }] },
    { id: "buchstaben", titel: "Symmetrieachsen bei Buchstaben", kategorien: [
      { name: "senkrechte Achse", begriffe: ["A", "M", "T", "U", "V", "W", "Y"] },
      { name: "waagrechte Achse", begriffe: ["B", "C", "D", "E", "K"] },
      { name: "beide Achsen", begriffe: ["H", "I", "O", "X"] },
      { name: "keine Achse", begriffe: ["F", "G", "J", "L", "N", "P", "R", "S", "Z"] }] },
    { id: "vielecke", titel: "Wie viele Ecken?", kategorien: [
      { name: "3 Ecken", begriffe: ["Dreieck", "Verkehrsschild «Kein Vortritt»", "Geodreieck", "Warndreieck"] },
      { name: "4 Ecken", begriffe: ["Quadrat", "Rechteck", "Rhombus", "Parallelogramm", "Trapez", "Drachenviereck"] },
      { name: "5 Ecken", begriffe: ["Fünfeck", "Pentagon", "Haus-Umriss (Rechteck mit Dach)"] },
      { name: "6 Ecken", begriffe: ["Sechseck", "Bienenwabe", "Schraubenmutter"] }] }
  ];
  const satzVon = (x) => x.erzeuge ? x.erzeuge() : x;

  /* =====================================================================
     TEIL 2: Ablauf (Energie, Spielwahl, Stadt, Verteidigung)
     ===================================================================== */
  const SK = "geokubo-spiele-v1";
  let SPS = {};
  try { SPS = JSON.parse(localStorage.getItem(SK) || "{}") || {}; } catch (e) { SPS = {}; }
  const sichern = () => { try { localStorage.setItem(SK, JSON.stringify(SPS)); } catch (e) { /* ohne Speicher */ } };

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "html") e.innerHTML = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else e.setAttribute(k, v);
    }
    const add = (c) => { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) c.forEach(add); else e.append(c.nodeType ? c : document.createTextNode(String(c))); };
    kids.forEach(add);
    return e;
  }
  function zeige(...knoten) { const app = document.getElementById("app"); app.replaceChildren(h("div", { class: "stack" }, ...knoten)); window.scrollTo(0, 0); }
  function blase(text, { hopp = false } = {}) {
    return h("div", { class: "hello" + (hopp ? " hopp" : "") }, h("span", { html: kubo(64, hopp ? "wow" : "happy") }), h("div", { class: "bubble" }, text));
  }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mischen = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const lob = () => pick(["Super!", "Stark!", "Genau so!", "Toll gemacht!", "Bravo!"]);
  const trost = () => pick(["Nicht schlimm – schau dir die Lösung an.", "Fast! Beim nächsten Mal klappt's.", "Aus Fehlern lernt man. Weiter geht's!"]);

  let figurCache = "";
  function figurQuelle() {
    return figurCache || (figurCache = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(kubo(100, "happy").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')));
  }

  const SPIELE = {
    flug: { name: "Kubo-Flug", icon: "🚀", art: "Geschicklichkeit", einheit: "Formen", text: "Gedrückt halten zum Steigen. Goldene Formen sammeln, Tintenklecksen ausweichen." },
    faenger: { name: "Formen-Fänger", icon: "🔺", art: "Geschicklichkeit", einheit: "Formen", text: "Fange nur die gesuchte Form (Dreiecke, Vierecke oder Kreise). Allen anderen ausweichen." },
    jagd: { name: "Winkel-Jagd", icon: "📐", art: "Reaktion", einheit: "rechte Winkel", text: "Tippe schnell alle rechten Winkel an. Andere Winkel sind Fallen!" },
    turm: { name: "Heft-Verteidigung", icon: "🏰", art: "Strategie", einheit: "Wellen", text: "Baue Geodreieck, Zirkel, Bleistift und Lineal auf und schütze Kubos Heft vor Tintenklecksen." },
    sortieren: { name: "Sortier-Rennen", icon: "🗂️", art: "Lernspiel – ohne Fragen dazwischen", einheit: "% richtig", text: "Begriffe fallen herunter: Sortiere sie schnell in die richtige Kiste." },
    stadt: { name: "Kubos Stadt", icon: "🏗️", art: "Ruhig, ohne Zeitdruck", einheit: "Gold", text: "Baue ein Dorf: Holz, Nahrung und Gold, später Stein, Lehm und Ziegel. Es bleibt gespeichert." }
  };
  const RES = {
    gold: { icon: "🪙", name: "Gold" }, holz: { icon: "🪵", name: "Holz" }, nahrung: { icon: "🌾", name: "Nahrung" },
    stein: { icon: "🪨", name: "Stein" }, lehm: { icon: "🟫", name: "Lehm" }, ziegel: { icon: "🧱", name: "Ziegel" }
  };
  const SIEDLUNG = [{ name: "Siedlung", ab: 0, neu: "" }, { name: "Dorf", ab: 4, neu: "Stein" }, { name: "Stadt", ab: 8, neu: "Lehm und Ziegel" }];
  const GEBAEUDE = [
    ["holzfaeller", "🪓", "Holzfäller", 1, { gold: 3 }, { holz: 2 }],
    ["feld", "🌾", "Feld", 1, { gold: 2, holz: 2 }, { nahrung: 2 }],
    ["haus", "🏠", "Haus", 1, { holz: 3, nahrung: 2 }, {}, 2],
    ["laden", "🏪", "Laden", 1, { holz: 4, nahrung: 2 }, { gold: 1 }],
    ["baum", "🌳", "Baum", 1, { gold: 1 }], ["blumen", "🌷", "Blumen", 1, { gold: 1 }],
    ["steinbruch", "⛏️", "Steinbruch", 2, { holz: 5, gold: 3 }, { stein: 2 }],
    ["brunnen", "⛲", "Brunnen", 2, { stein: 3 }], ["spielplatz", "🎠", "Spielplatz", 2, { holz: 6, gold: 4 }],
    ["turnhalle", "🏐", "Turnhalle", 2, { stein: 4, gold: 4 }],
    ["lehmgrube", "🟫", "Lehmgrube", 3, { holz: 4, stein: 3 }, { lehm: 2 }],
    ["ziegelei", "🧱", "Ziegelei", 3, { stein: 4, lehm: 3 }, { ziegel: 1 }],
    ["schule", "🏫", "Schule", 3, { ziegel: 4, gold: 5 }], ["spital", "🏥", "Spital", 3, { ziegel: 6, gold: 6 }],
    ["bibliothek", "📚", "Bibliothek", 3, { ziegel: 8, gold: 10 }], ["stadion", "🏟️", "Stadion", 3, { ziegel: 12, gold: 15 }],
    ["schloss", "🏰", "Schloss", 3, { ziegel: 20, stein: 10, gold: 20 }]
  ].map(([id, icon, name, stufe, kosten, ertrag = {}, einwohner = 0]) => ({ id, icon, name, stufe, kosten, ertrag, einwohner }));
  function lohnFuer(st, schwere) {
    const lohn = { gold: schwere };
    const knapp = vorrat(st, "holz") <= vorrat(st, "nahrung") ? "holz" : "nahrung";
    if (schwere >= 2) lohn[knapp] = 1;
    if (schwere >= 3) { const edel = st.stufe >= 3 ? "ziegel" : st.stufe >= 2 ? "stein" : knapp; lohn[edel] = (lohn[edel] || 0) + 1; }
    return lohn;
  }
  const gewinnText = (obj) => Object.entries(obj).map(([r, n]) => `+${n} ${RES[r].icon}`).join(" ");
  const kostenText = (obj) => Object.entries(obj).map(([r, n]) => `${RES[r].icon}${n}`).join(" ");
  const STADT_FELDER = 30;
  const STUFEN = { leicht: { name: "Leicht", icon: "🟢" }, mittel: { name: "Mittel", icon: "🟡" }, schwer: { name: "Schwer", icon: "🔴" } };
  const STUFEN_TEXT = {
    flug: { leicht: "Langsam, wenige und kleine Kleckse. Nach einem Treffer länger geschützt.", mittel: "Normales Tempo, mehr Kleckse, einige bewegen sich auf und ab.", schwer: "Schnell, viele grosse Kleckse, die meisten bewegen sich." },
    faenger: { leicht: "Langsam fallende Formen, wenige falsche.", mittel: "Schneller und mehr falsche Formen.", schwer: "Sehr schnell, fast jede zweite Form ist falsch." },
    jagd: { leicht: "Die falschen Winkel sind deutlich anders als 90°.", mittel: "Schneller, die falschen Winkel sind näher bei 90°.", schwer: "16 Felder, sehr schnell, falsche Winkel nur knapp neben 90°." },
    turm: { leicht: "Mehr Leben und Startmünzen, schwächere Kleckse.", mittel: "Ausgeglichen: Plane deine Türme gut.", schwer: "Wenig Leben, zähe und schnelle Kleckse." },
    sortieren: { leicht: "Karten fallen langsam, 5 Leben.", mittel: "Schneller, 3 Leben.", schwer: "Sehr schnell, 3 Leben." }
  };
  const MIT_STUFEN = Object.keys(STUFEN_TEXT);
  const FRAGEN_PRO_RUNDE = 3, SEKUNDEN = 30, MUENZEN_PRO_ANTWORT = 2;

  function spielStand(id) { SPS.spiele = SPS.spiele || {}; return (SPS.spiele[id] = SPS.spiele[id] || { rekord: 0, total: 0, runden: 0 }); }
  function stadtStand() {
    const st = (SPS.stadt = SPS.stadt || { muenzen: 0, felder: [] });
    st.vorrat = st.vorrat || {}; st.stufe = st.stufe || 1;
    while (st.felder.length < STADT_FELDER) st.felder.push(null);
    return st;
  }
  const vorrat = (st, r) => r === "gold" ? st.muenzen : (st.vorrat[r] || 0);
  const vorratAendern = (st, r, n) => { if (r === "gold") st.muenzen += n; else st.vorrat[r] = (st.vorrat[r] || 0) + n; };
  const kannBezahlen = (st, kosten) => Object.entries(kosten).every(([r, n]) => vorrat(st, r) >= n);
  const bauInfo = (id) => GEBAEUDE.find(g => g.id === id);
  const einwohner = (st) => st.felder.reduce((s, id) => s + ((bauInfo(id) || {}).einwohner || 0), 0);
  function ertragProRunde(st) {
    const summe = {};
    for (const id of st.felder) for (const [r, n] of Object.entries((bauInfo(id) || {}).ertrag || {})) summe[r] = (summe[r] || 0) + n;
    return summe;
  }
  function stufePruefen(st) {
    const neu = SIEDLUNG.reduce((s, x, i) => einwohner(st) >= x.ab ? i + 1 : s, 1);
    if (neu <= st.stufe) return "";
    st.stufe = neu; sichern();
    return `Neue Stufe: ${SIEDLUNG[neu - 1].name}! Neue Gebäude und ${SIEDLUNG[neu - 1].neu} sind freigeschaltet. `;
  }
  const antworten = (n) => n === 1 ? "1 richtige Antwort" : `${n} richtige Antworten`;

  // Welche Themen liefern die Fragen?
  const aktiveThemen = () => {
    const ids = Array.isArray(SPS.themen) ? SPS.themen.filter(id => TOPICS.some(t => t.id === id)) : [];
    return ids.length ? TOPICS.filter(t => ids.includes(t.id)) : TOPICS;
  };
  function themenWahl() {
    const an = new Set(aktiveThemen().map(t => t.id));
    return h("div", { class: "card stack-s" },
      h("strong", {}, "Fragen aus diesen Themen:"),
      h("div", { class: "chips" }, TOPICS.map(t => h("button", {
        type: "button", class: "chip" + (an.has(t.id) ? " on" : ""), "aria-pressed": String(an.has(t.id)),
        onclick: (ev) => {
          if (an.has(t.id)) { if (an.size === 1) return; an.delete(t.id); } else an.add(t.id);
          SPS.themen = [...an]; sichern();
          ev.currentTarget.classList.toggle("on", an.has(t.id)); ev.currentTarget.setAttribute("aria-pressed", String(an.has(t.id)));
        }
      }, t.name))));
  }

  function spielStart() {
    stopp();
    const karten = Object.keys(SPIELE).map(id => {
      const sp = SPIELE[id];
      const stadt = id === "stadt" ? stadtStand() : null;
      const stufenRekorde = MIT_STUFEN.includes(id) ? Object.keys(STUFEN).filter(k => spielStand(`${id}-${k}`).runden).map(k => `${STUFEN[k].name} ${spielStand(`${id}-${k}`).rekord}${id === "sortieren" ? " %" : ""}`) : [];
      const info = stufenRekorde.length ? `Rekord: ${stufenRekorde.join(" · ")}` :
        stadt && stadt.felder.some(Boolean) ? `${stadt.felder.filter(Boolean).length} Gebäude gebaut` : "Noch nicht gespielt";
      return h("button", { class: "spiel-wahl" + (SPS.letztesSpiel === id ? " zuletzt" : ""), type: "button", onclick: () => { SPS.letztesSpiel = id; sichern(); spielSitzung(id); } },
        h("span", { class: "spiel-wahl-icon", "aria-hidden": "true" }, sp.icon),
        h("span", { class: "spiel-wahl-name" }, sp.name),
        h("span", { class: "spiel-wahl-art" }, sp.art),
        h("span", { class: "spiel-wahl-text" }, sp.text),
        h("span", { class: "spiel-wahl-info" }, info));
    });
    zeige(
      h("div", { class: "thead" }, h("button", { class: "btn", type: "button", onclick: () => renderHome() }, "← Alle Themen"), h("h1", {}, "Lernen & Spielen")),
      blase(`Beantworte Geometrie-Fragen und lade so Energie auf. Für jede Spielrunde brauchst du ${antworten(FRAGEN_PRO_RUNDE)}. Welches Spiel möchtest du spielen?`, { hopp: true }),
      themenWahl(),
      h("div", { class: "spiel-wahl-raster" }, karten));
  }

  function spielSitzung(id) {
    const sp = SPIELE[id];
    const istStadt = id === "stadt", istTurm = id === "turm";
    let td = null;
    const sitzung = { energie: 0, richtig: 0, beantwortet: 0, punkte: 0, runden: 0 };
    const hatStufen = MIT_STUFEN.includes(id);
    const gemerkt = (SPS.stufen || {})[id];
    let stufe = STUFEN[gemerkt] ? gemerkt : "mittel";
    const rekordId = () => hatStufen ? `${id}-${stufe}` : id;
    let reihe = [];
    function naechsteAufgabe() {
      if (!reihe.length) reihe = mischen(aktiveThemen().flatMap(t => t.tasks.map(g => ({ t, g }))));
      return reihe.shift();
    }

    function stufenWahl(danach) {
      zeige(
        h("div", { class: "thead" }, h("button", { class: "btn", type: "button", onclick: spielStart }, "← Spiel wählen"), h("h1", {}, `${sp.icon} ${sp.name}`)),
        blase(`Wie schwer soll «${sp.name}» sein? Du kannst die Stufe später wieder ändern.`),
        h("div", { class: "spiel-wahl-raster" }, Object.entries(STUFEN).map(([k, v]) => {
          const r = spielStand(`${id}-${k}`);
          return h("button", { class: "spiel-wahl" + (k === stufe ? " zuletzt" : ""), type: "button",
            onclick: () => { stufe = k; SPS.stufen = Object.assign({}, SPS.stufen, { [id]: k }); sichern(); danach(); } },
            h("span", { class: "spiel-wahl-icon", "aria-hidden": "true" }, v.icon),
            h("span", { class: "spiel-wahl-name" }, v.name),
            h("span", { class: "spiel-wahl-text" }, STUFEN_TEXT[id][k]),
            h("span", { class: "spiel-wahl-info" }, r.runden ? `Rekord: ${r.rekord} ${sp.einheit}` : "Noch nicht gespielt"));
        })));
    }
    function energieAnzeige() {
      const n = FRAGEN_PRO_RUNDE;
      return h("div", { class: "energie", role: "group", "aria-label": `Energie ${sitzung.energie} von ${n}` },
        h("span", { class: "energie-label" }, "⚡ Energie"),
        h("div", { class: "energie-zellen" }, Array.from({ length: n }, (_, i) => h("span", { class: i < sitzung.energie ? "voll" : "" }))),
        h("span", { class: "muted" }, istStadt ? `🪙 ${stadtStand().muenzen} Gold` :
          istTurm ? `🪙 ${td.muenzen} · ♥ ${Math.max(0, td.leben)} · Welle ${td.welle}` : `${sp.icon} ${sitzung.punkte} ${sp.einheit}`));
    }
    function kopf(text) {
      return h("div", { class: "thead" }, h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "← Beenden"), h("span", { class: "muted" }, text));
    }

    function frage() {
      stopp();
      const { t, g } = naechsteAufgabe();
      const task = g.make();
      const fb = h("div", { class: "fb" });
      const blaseBox = h("div", {});
      const energieBox = h("div", {}, energieAnzeige());
      const koerper = h("div", { class: "aufgabe" }, task.el);
      const weiter = h("button", { class: "btn main", type: "button", hidden: true }, "Weiter");
      const tipp = h("button", { class: "btn", type: "button", onclick: () => { fb.className = "fb show info"; fb.replaceChildren(h("span", { html: kubo(44, "think") }), h("div", {}, "💡 " + task.hint)); } }, "Tipp 💡");
      const pruefen = h("button", { class: "btn main", type: "button", onclick: () => {
        const r = task.check();
        if (r.empty) { fb.className = "fb show info"; fb.replaceChildren(h("span", { html: kubo(44, "think") }), h("div", {}, r.msg)); return; }
        pruefen.hidden = true; tipp.hidden = true; koerper.classList.add("gesperrt");
        sitzung.beantwortet++;
        let lohn = null;
        if (r.ok) {
          sitzung.richtig++; sitzung.energie++;
          prog[t.id] = (prog[t.id] || 0) + 1; saveProg();
          if (istStadt) { lohn = lohnFuer(stadtStand(), g.schwere || 1); for (const [k, n] of Object.entries(lohn)) vorratAendern(stadtStand(), k, n); sitzung.punkte += lohn.gold; sichern(); }
          if (istTurm) td.muenzen += MUENZEN_PRO_ANTWORT;
        } else task.solve();
        energieBox.replaceChildren(energieAnzeige());
        const belohnung = istStadt ? `${gewinnText(lohn || {})} ` : istTurm ? `+${MUENZEN_PRO_ANTWORT} Münzen 🪙 ` : "+1 Energie ⚡ ";
        fb.className = "fb show " + (r.ok ? "ok" : "bad");
        fb.replaceChildren(h("span", { html: kubo(44, r.ok ? "wow" : "sad") }),
          h("div", {}, h("b", {}, r.ok ? "Richtig! " + belohnung : "Leider nicht. "), r.ok ? (r.msg || "") : `${r.msg || ""} So wäre es richtig – schau es dir an.`));
        const bereit = sitzung.energie >= FRAGEN_PRO_RUNDE;
        blaseBox.replaceChildren(blase(bereit ? (istStadt ? "Energie voll! Zeit zum Bauen!" : "Energie voll! Bereit zum Spielen?") : (r.ok ? lob() : trost()), { hopp: r.ok }));
        weiter.textContent = bereit ? `${sp.icon} ${istStadt ? "Zur Stadt" : istTurm ? "Zur Verteidigung" : sp.name + " starten"}!` : "Nächste Frage →";
        weiter.onclick = bereit ? (istStadt ? zurStadt : istTurm ? () => verteidigung() : runde) : frage;
        weiter.hidden = false; weiter.focus();
      } }, "Prüfen ✔");
      zeige(
        kopf(`${sp.icon} ${sp.name} · ${sitzung.richtig} von ${sitzung.beantwortet} richtig`),
        energieBox,
        h("div", { class: "card" }, h("div", { class: "muted" }, `${t.name} · ${task.title}`), h("div", { class: "q", html: task.q }), koerper,
          h("div", { class: "btns" }, pruefen, tipp, weiter), fb),
        blaseBox);
    }

    function runde() {
      sitzung.energie -= FRAGEN_PRO_RUNDE;
      const buehne = h("div", { class: "spiel-buehne" });
      const hilfe = { flug: "Maus, Finger oder Leertaste gedrückt halten = steigen, loslassen = sinken.",
        faenger: "Kubo mit Maus oder Finger führen, oder mit den Pfeiltasten ← → bewegen.",
        jagd: stufe === "schwer" ? "Rechte Winkel antippen oder anklicken." : "Rechte Winkel antippen oder anklicken. Mit der Tastatur: Ziffern 1–9." }[id];
      zeige(kopf(`${sp.name} · Stufe ${STUFEN[stufe].name}`), buehne, h("p", { class: "muted spiel-hilfe" }, hilfe));
      window.GeoSpiele[id](buehne, { sekunden: SEKUNDEN, bild: figurQuelle(), stufe }).then(res => {
        if (res.abgebrochen) return;
        sitzung.punkte += res.punkte; sitzung.runden++;
        const st = spielStand(rekordId());
        const neuerRekord = res.punkte > st.rekord && st.runden > 0;
        st.rekord = Math.max(st.rekord, res.punkte); st.total += res.punkte; st.runden++;
        sichern();
        const text = neuerRekord ? `Neuer Rekord: ${res.punkte} ${sp.einheit}! Unglaublich!` :
          res.leben <= 0 ? `Oh nein, keine Leben mehr! Trotzdem ${res.punkte} ${sp.einheit}.` : `Geschafft! ${res.punkte} ${sp.einheit}.`;
        zeige(
          blase(text + " Jetzt wieder Energie sammeln!", { hopp: true }),
          h("div", { class: "card resultat" },
            h("p", { class: "muted" }, "Diese Runde"),
            h("div", { class: "note-gross" }, `${sp.icon} ${res.punkte}`),
            h("p", {}, `Stufe ${STUFEN[stufe].name} · Rekord: ${st.rekord} · in diesem Spiel total: ${sitzung.punkte} ${sp.einheit}`)),
          h("div", { class: "btns" },
            h("button", { class: "btn main", type: "button", onclick: frage }, "Weiter Fragen beantworten"),
            h("button", { class: "btn", type: "button", onclick: () => stufenWahl(frage) }, `Stufe ändern (jetzt: ${STUFEN[stufe].name})`),
            h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "Spiel beenden")));
      });
    }

    // Kubos Stadt
    let gewaehlt = null, stadtHinweis = "";
    function zurStadt() {
      const st = stadtStand();
      const ertrag = ertragProRunde(st);
      for (const [r, n] of Object.entries(ertrag)) vorratAendern(st, r, n);
      sichern();
      const teile = Object.entries(ertrag).map(([r, n]) => `+${n} ${RES[r].icon}`);
      stadtHinweis = (teile.length ? `Ernte: ${teile.join(" ")}. ` : "") + stufePruefen(st);
      stadt();
    }
    function stadt() {
      sitzung.energie = 0; sitzung.runden++;
      const st = stadtStand();
      const wert = st.felder.reduce((s, x) => s + Object.values((bauInfo(x) || {}).kosten || {}).reduce((a, b) => a + b, 0), 0);
      const sichtbar = ["gold", "holz", "nahrung", ...(st.stufe >= 2 ? ["stein"] : []), ...(st.stufe >= 3 ? ["lehm", "ziegel"] : [])];
      const ertrag = ertragProRunde(st);
      const naechste = SIEDLUNG[st.stufe];
      const meldung = h("p", { class: "muted", role: "status" },
        gewaehlt === "abriss" ? "Tippe auf ein Gebäude, um es abzureissen (ohne Rückgabe der Rohstoffe)." :
        gewaehlt ? `Tippe auf ein freies Feld, um ${bauInfo(gewaehlt).name} zu bauen.` : "Wähle unten ein Gebäude.");
      const shop = h("div", { class: "stadt-shop", role: "group", "aria-label": "Gebäude wählen" },
        GEBAEUDE.filter(g => g.stufe <= st.stufe).map(g => h("button", {
          type: "button", class: "stadt-gebaeude" + (gewaehlt === g.id ? " aktiv" : ""), disabled: !kannBezahlen(st, g.kosten),
          "aria-pressed": String(gewaehlt === g.id), onclick: () => { gewaehlt = g.id; stadtNeu(); }
        }, h("span", { class: "stadt-icon", "aria-hidden": "true" }, g.icon), h("span", {}, g.name), h("span", { class: "stadt-preis" }, kostenText(g.kosten)),
          Object.keys(g.ertrag).length ? h("span", { class: "stadt-preis" }, `Ertrag ${kostenText(g.ertrag)}`) : null,
          g.einwohner ? h("span", { class: "stadt-preis" }, `👥 ${g.einwohner}`) : null)),
        h("button", { type: "button", class: "stadt-gebaeude" + (gewaehlt === "abriss" ? " aktiv" : ""), "aria-pressed": String(gewaehlt === "abriss"),
          onclick: () => { gewaehlt = "abriss"; stadtNeu(); } }, h("span", { class: "stadt-icon", "aria-hidden": "true" }, "🧹"), h("span", {}, "Abreissen"), h("span", { class: "stadt-preis" }, "gratis")));
      const raster = h("div", { class: "stadt-raster" }, st.felder.map((idx, i) => {
        const g = bauInfo(idx);
        return h("button", { type: "button", class: "stadt-feld" + (g ? " bebaut" : ""), "aria-label": `Feld ${i + 1}: ${g ? g.name : "frei"}`,
          onclick: () => {
            if (gewaehlt === "abriss") { if (g) { st.felder[i] = null; sichern(); stadtHinweis = ""; stadtNeu(); } return; }
            const neu = bauInfo(gewaehlt);
            if (!neu || g || !kannBezahlen(st, neu.kosten)) return;
            for (const [r, n] of Object.entries(neu.kosten)) vorratAendern(st, r, -n);
            st.felder[i] = neu.id;
            stadtHinweis = stufePruefen(st); sichern();
            if (!kannBezahlen(st, neu.kosten)) gewaehlt = null;
            stadtNeu();
          } }, g ? g.icon : "");
      }));
      zeige(
        kopf("Kubos Stadt"),
        blase(stadtHinweis || (st.felder.every(Boolean) ? "Wow, alles ist bebaut! Du kannst Gebäude abreissen und neu planen." : "Was bauen wir?"), { hopp: !!stadtHinweis }),
        h("div", { class: "vorrat" }, sichtbar.map(r => h("strong", {}, `${RES[r].icon} ${vorrat(st, r)}`))),
        h("div", { class: "row-between" },
          h("span", {}, `${SIEDLUNG[st.stufe - 1].name} · 👥 ${einwohner(st)}`),
          h("span", { class: "muted" }, naechste ? `Nächste Stufe ab 👥 ${naechste.ab}` : `Wert: ${wert}`)),
        h("p", { class: "muted" }, Object.keys(ertrag).length ? `Ertrag pro Runde: ${kostenText(ertrag)}` : "Baue einen Holzfäller und ein Feld, dann gibt es jede Runde Rohstoffe."),
        h("div", { class: "card stadt-karte" }, raster),
        meldung, shop,
        h("div", { class: "btns" },
          h("button", { class: "btn main", type: "button", onclick: () => { gewaehlt = null; stadtHinweis = ""; frage(); } }, "Weiter Fragen beantworten"),
          h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "Spiel beenden")));
    }
    function stadtNeu() { const y = window.scrollY; sitzung.runden--; stadt(); window.scrollTo(0, y); }

    // Heft-Verteidigung
    let gewaehltTyp = null, gewaehlterTurm = null, tempo = 1;
    const turmName = (k) => TD.TYPEN[k].name;
    function verteidigungNeu(text) { const y = window.scrollY; verteidigung(text); window.scrollTo(0, y); }
    function verteidigung(text) {
      const buehne = h("div", { class: "spiel-buehne turm" });
      const n = FRAGEN_PRO_RUNDE, bereit = sitzung.energie >= n;
      const meldung = h("p", { class: "muted", role: "status" }, text ||
        (gewaehltTyp ? `Tippe auf ein freies Feld neben dem Weg, um «${turmName(gewaehltTyp)}» zu bauen.` :
          gewaehlterTurm ? "" : "Wähle unten einen Turm und tippe auf ein freies Feld. Tippe auf einen Turm, um ihn zu verbessern."));
      let info = null;
      if (gewaehlterTurm) {
        const t = gewaehlterTurm, up = TD.upgradePreis(t), wert = TD.verkaufWert(t);
        info = h("div", { class: "card turm-info" },
          h("strong", {}, `${TD.TYPEN[t.typ].icon} ${turmName(t.typ)} · Stufe ${t.stufe} von 3`),
          h("div", { class: "btns" },
            up ? h("button", { class: "btn main", type: "button", disabled: td.muenzen < up, onclick: () => {
              td.muenzen -= up; t.investiert += up; t.stufe++; verteidigungNeu(`${turmName(t.typ)} ist jetzt auf Stufe ${t.stufe}.`);
            } }, `⬆️ Verbessern (🪙 ${up})`) : h("span", { class: "muted" }, "Höchste Stufe erreicht"),
            h("button", { class: "btn", type: "button", onclick: () => {
              td.muenzen += wert; td.tuerme = td.tuerme.filter(x => x !== t); gewaehlterTurm = null;
              verteidigungNeu(`Verkauft: +${wert} ${wert === 1 ? "Münze" : "Münzen"}.`);
            } }, `Verkaufen (+🪙 ${wert})`),
            h("button", { class: "btn", type: "button", onclick: () => { gewaehlterTurm = null; verteidigungNeu(); } }, "Schliessen")));
      }
      const shop = h("div", { class: "stadt-shop turm-shop", role: "group", "aria-label": "Turm wählen" },
        Object.entries(TD.TYPEN).map(([k, v]) => h("button", {
          type: "button", class: "stadt-gebaeude" + (gewaehltTyp === k ? " aktiv" : ""), disabled: td.muenzen < v.preis,
          "aria-pressed": String(gewaehltTyp === k),
          onclick: () => {
            gewaehltTyp = gewaehltTyp === k ? null : k; gewaehlterTurm = null; verteidigungNeu();
            const feld = document.querySelector(".spiel-buehne");
            if (gewaehltTyp && feld && feld.getBoundingClientRect().top < 70) feld.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        }, h("span", { class: "stadt-icon", "aria-hidden": "true" }, v.icon), h("span", {}, turmName(k)),
          h("span", { class: "stadt-preis" }, `🪙 ${v.preis}`), h("span", { class: "turm-text" }, v.text))));
      zeige(
        kopf(`🏰 Heft-Verteidigung · Stufe ${STUFEN[stufe].name}`),
        h("div", { class: "row-between" }, h("strong", {}, `🪙 ${td.muenzen} Münzen`), h("span", { class: "muted" }, `♥ ${Math.max(0, td.leben)} · nächste: Welle ${td.welle}`)),
        buehne, meldung, info, shop,
        h("div", { class: "btns" },
          h("button", { class: "btn main", type: "button", disabled: !bereit, onclick: welleStarten },
            bereit ? `🌊 Welle ${td.welle} starten` : `🌊 Noch ${n - sitzung.energie} richtige Antwort(en) bis zur Welle`),
          h("button", { class: "btn", type: "button", onclick: () => { gewaehltTyp = null; gewaehlterTurm = null; frage(); } }, "Fragen beantworten (mehr Münzen)")));
      TD.bau(buehne, td, {
        bild: figurQuelle(), typ: () => gewaehltTyp, auswahl: () => gewaehlterTurm,
        onKlick: ({ sp: x, ze: y, turm, frei }) => {
          if (turm) { gewaehlterTurm = turm; gewaehltTyp = null; verteidigungNeu(); return; }
          if (gewaehltTyp && frei) {
            const v = TD.TYPEN[gewaehltTyp];
            if (td.muenzen < v.preis) return;
            td.muenzen -= v.preis;
            td.tuerme.push({ typ: gewaehltTyp, sp: x, ze: y, stufe: 1, investiert: v.preis });
            const gebaut = turmName(gewaehltTyp);
            if (td.muenzen < v.preis) gewaehltTyp = null;
            verteidigungNeu(`«${gebaut}» gebaut.`);
          } else if (gewaehltTyp && !frei) verteidigungNeu("Hier kann man nicht bauen. Wähle ein freies Feld neben dem Weg.");
          else if (gewaehlterTurm) { gewaehlterTurm = null; verteidigungNeu(); }
        }
      });
    }
    function welleStarten() {
      sitzung.energie = 0; gewaehltTyp = null; gewaehlterTurm = null;
      const buehne = h("div", { class: "spiel-buehne turm" });
      const tempoBtn = h("button", { class: "btn", type: "button", onclick: () => {
        tempo = tempo === 1 ? 2 : 1; tempoBtn.textContent = tempo === 1 ? "⏩ Schneller" : "▶️ Normales Tempo";
      } }, tempo === 1 ? "⏩ Schneller" : "▶️ Normales Tempo");
      zeige(kopf(`🌊 Welle ${td.welle} läuft …`), buehne,
        h("div", { class: "row-between" }, h("span", { class: "muted" }, "Die Türme schiessen automatisch."), tempoBtn));
      TD.welle(buehne, td, { bild: figurQuelle(), tempo: () => tempo }).then(res => {
        if (res.abgebrochen) return;
        const st = spielStand(rekordId());
        if (res.ueberlebt) {
          const geschafft = td.welle; td.welle++;
          const bonus = TD.wellenBonus(td); td.muenzen += bonus;
          const neuerRekord = geschafft > st.rekord && st.runden > 0;
          sitzung.punkte = geschafft; sitzung.runden++;
          st.rekord = Math.max(st.rekord, geschafft); st.total = Math.max(st.total, geschafft); st.runden++;
          sichern();
          zeige(
            blase(`${neuerRekord ? "Neuer Rekord! " : ""}Welle ${geschafft} abgewehrt! ` +
              (res.verloren ? `${res.verloren} Leben verloren. ` : "Kein einziger Klecks ist durchgekommen! ") + `+${bonus} Bonus-Münzen.`, { hopp: true }),
            h("div", { class: "card resultat" },
              h("p", { class: "muted" }, `Stufe ${STUFEN[stufe].name}`),
              h("div", { class: "note-gross" }, `🏰 ${geschafft}`),
              h("p", {}, `${geschafft === 1 ? "Welle" : "Wellen"} abgewehrt · ♥ ${td.leben} · 🪙 ${td.muenzen} · Rekord: ${st.rekord}`)),
            h("div", { class: "btns" },
              h("button", { class: "btn main", type: "button", onclick: frage }, "Weiter Fragen beantworten"),
              h("button", { class: "btn", type: "button", onclick: () => verteidigung() }, "Türme ansehen"),
              h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "Spiel beenden")));
        } else {
          const geschafft = td.welle - 1;
          const neuerRekord = geschafft > st.rekord && st.runden > 0;
          st.rekord = Math.max(st.rekord, geschafft); st.runden++; sichern();
          sitzung.punkte = geschafft;
          zeige(
            blase(`Oh nein, die Kleckse haben Kubos Heft erreicht! ${geschafft ? `Du hast ${geschafft} ${geschafft === 1 ? "Welle" : "Wellen"} abgewehrt.` : ""}${neuerRekord ? " Das ist ein neuer Rekord!" : ""}`),
            h("div", { class: "card resultat" },
              h("p", { class: "muted" }, `Spiel vorbei · Stufe ${STUFEN[stufe].name}`),
              h("div", { class: "note-gross" }, `🏰 ${geschafft}`),
              h("p", {}, `Rekord: ${st.rekord} ${st.rekord === 1 ? "Welle" : "Wellen"}`)),
            h("div", { class: "btns" },
              h("button", { class: "btn main", type: "button", onclick: () => stufenWahl(neuesTurmSpiel) }, "Neues Spiel"),
              h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "Spiel beenden")));
        }
      });
    }
    function neuesTurmSpiel() { td = TD.neuesSpiel(stufe); sitzung.energie = 0; frage(); }

    // Sortier-Rennen
    let satzInfo = null, satz = null;
    function satzWahl() {
      zeige(
        h("div", { class: "thead" }, h("button", { class: "btn", type: "button", onclick: spielStart }, "← Spiel wählen"), h("h1", {}, `${sp.icon} ${sp.name}`)),
        blase("Was möchtest du sortieren?"),
        h("div", { class: "spiel-wahl-raster" }, SORTIER_SAETZE.map(x => {
          const text = x.text || x.kategorien.map(k => k.name).join(" · ");
          return h("button", { class: "spiel-wahl" + (satzInfo === x ? " zuletzt" : ""), type: "button", onclick: () => { satzInfo = x; stufenWahl(sortierRunde); } },
            h("span", { class: "spiel-wahl-name" }, x.titel),
            h("span", { class: "spiel-wahl-text" }, text));
        })));
    }
    function sortierRunde() {
      satz = satzVon(satzInfo);
      const buehne = h("div", { class: "sort-buehne" });
      zeige(kopf(`${sp.icon} ${satz.titel} · ${STUFEN[stufe].name}`), buehne);
      sortieren(buehne, { satz, stufe }).then(res => {
        if (res.abgebrochen) return;
        const quote = Math.round(100 * res.punkte / Math.max(1, res.max));
        sitzung.runden++; sitzung.punkte += res.punkte; sitzung.richtig += res.punkte; sitzung.beantwortet += res.punkte + res.fehler.length;
        const st = spielStand(rekordId());
        const neuerRekord = quote > st.rekord && st.runden > 0;
        st.rekord = Math.max(st.rekord, quote); st.total += res.punkte; st.runden++;
        sichern();
        const text = res.fehler.length === 0 ? "Perfekt! Alles richtig sortiert." :
          res.leben <= 0 ? "Keine Leben mehr. Schau dir die Liste unten an und versuch es nochmals!" :
          quote >= 75 ? "Gut sortiert! Schau dir die paar Fehler unten nochmals an." : "Das braucht noch Übung. Lies die Fehler unten genau durch.";
        const liste = res.fehler.length ? h("div", { class: "card" },
          h("h2", {}, "Das solltest du nochmals anschauen"),
          h("ul", { class: "sort-fehler" }, res.fehler.map(f => h("li", {},
            h("strong", {}, `«${f.text}»`), " gehört zu ", h("strong", { class: "sort-richtig" }, f.richtig),
            h("span", { class: "muted" }, f.gewaehlt ? ` (du: ${f.gewaehlt})` : " (zu spät)"))))) : null;
        zeige(
          blase((neuerRekord ? "Neuer Rekord! " : "") + text, { hopp: quote >= 75 }),
          h("div", { class: "card resultat" },
            h("p", { class: "muted" }, `${satz.titel} · Stufe ${STUFEN[stufe].name}`),
            h("div", { class: "note-gross" }, `${res.punkte} / ${res.max}`),
            h("p", {}, `richtig sortiert (${quote} %) · beste Serie: ${res.besteSerie} · Rekord: ${st.rekord} %`)),
          liste,
          h("div", { class: "btns" },
            h("button", { class: "btn main", type: "button", onclick: sortierRunde }, "Nochmals"),
            h("button", { class: "btn", type: "button", onclick: satzWahl }, "Andere Sortieraufgabe"),
            h("button", { class: "btn", type: "button", onclick: () => stufenWahl(sortierRunde) }, `Stufe ändern (jetzt: ${STUFEN[stufe].name})`),
            h("button", { class: "btn", type: "button", onclick: sitzungEnde }, "Spiel beenden")));
      });
    }

    function sitzungEnde() {
      stopp();
      const quote = sitzung.beantwortet ? Math.round(100 * sitzung.richtig / sitzung.beantwortet) : 0;
      zeige(
        blase(sitzung.beantwortet ? `Gut gespielt! Du hast ${sitzung.richtig} von ${sitzung.beantwortet} Aufgaben richtig gelöst (${quote} %).` : "Schade, dass du schon gehst. Bis zum nächsten Mal!", { hopp: true }),
        h("div", { class: "card resultat" },
          h("p", { class: "muted" }, `${sp.icon} ${sp.name}`),
          h("div", { class: "note-gross" }, istStadt ? `🪙 ${sitzung.punkte}` : `${sp.icon} ${sitzung.punkte}`),
          h("p", {}, istStadt ? `${sitzung.punkte} Gold verdient` : istTurm ? `${sitzung.punkte} ${sitzung.punkte === 1 ? "Welle" : "Wellen"} abgewehrt · ${sitzung.richtig} richtige Antworten` : `${sitzung.runden} ${sitzung.runden === 1 ? "Runde" : "Runden"} · ${sitzung.richtig} richtige Antworten`)),
        h("div", { class: "btns" },
          h("button", { class: "btn main", type: "button", onclick: spielStart }, "Anderes Spiel wählen"),
          h("button", { class: "btn", type: "button", onclick: () => renderHome() }, "Zu den Themen")));
    }

    if (id === "sortieren") satzWahl();
    else if (istTurm) stufenWahl(neuesTurmSpiel);
    else if (hatStufen) stufenWahl(frage); else frage();
  }

  window.GeoSpiele = { flug, faenger, jagd, turm: TD, sortieren, stopp, start: spielStart, _saetze: SORTIER_SAETZE, _satzVon: satzVon };
})();
