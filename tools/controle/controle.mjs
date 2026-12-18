// Contrôle automatique de index.html (robot GitHub Actions, voir .github/workflows/controle.yml).
// 1) syntaxe JS et noms déclarés deux fois ; 2) l'app s'ouvre sans erreur avec un carnet d'essai :
// calendrier, journée, fiche de chasse, BANG, statistiques, favoris, trophées.
// Lancer en local : node tools/controle/controle.mjs  (Playwright requis : npm i --no-save playwright)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";

const ROOT = process.env.CL_ROOT || new URL("../../", import.meta.url).pathname;
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const err = [];

// 1) syntaxe et doublons
const js = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n;\n");
const f = join(mkdtempSync(join(tmpdir(), "cl-")), "app.js");
writeFileSync(f, js);
try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); } catch (e) { err.push("Syntaxe JS : " + String(e.stderr).split("\n").slice(0, 5).join(" ")); }
const seen = {};
for (const m of js.matchAll(/^(?:function\s+([\w$]+)|(?:const|let)\s+([\w$]+)\s*=)/gm)) { const n = m[1] || m[2]; seen[n] = (seen[n] || 0) + 1; }
const dup = Object.keys(seen).filter(n => seen[n] > 1);
if (dup.length) err.push("Noms déclarés deux fois : " + dup.join(", "));
const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
if (!/APP_V="\d{4}-\d{2}-\d{2}[a-z]"/.test(html)) err.push("APP_V introuvable dans index.html");
if (!/const V = "carnet-v\d+[^"]*"/.test(sw)) err.push("Version du cache introuvable dans sw.js");

// 2) l'app dans un navigateur
const { chromium } = await import("playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const srv = createServer((q, r) => { try { const p = join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html")); r.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => srv.listen(0, ok));
const URL0 = "http://localhost:" + srv.address().port;
const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const tir = (id, sp, r) => ({ id, sp, u: "b", r, k: 1, n: 1, h: r == "b" ? 1 : 0, p: r == "p" ? 1 : 0, m: r == "m" ? 1 : 0, loc: null, ok: true, sx: null, w: [], c: [], gun: null, poste: null });
const S = { setupDone: true, reg: "be", theme: "light", phAsk: 1, ph: 0, me: "Test", onb: 1, custom: ["Canard pilet"],
  ev: { a1: { id: "a1", date: d(-3), time: "08:30", title: "Chasse d'essai", mode: "Battue", gp: "g", role: "part", guests: [], place: { name: "Bois", lat: 50.2, lng: 4.2 },
    fiche: { tirs: [tir("t1", "Sanglier", "p"), tir("t2", "Chevreuil", "m")], photos: [], notes: "", tab: null, tabPhotos: [] }, closed: true },
    a2: { id: "a2", date: d(0), time: "08:30", title: "Chasse du jour", mode: "Battue", gp: "g", role: "part", guests: [], place: { name: "Bois", lat: 50.2, lng: 4.2 }, ivt: { id: "abcd1234", to: "Luc", f: "Test", at: Date.now(), st: "w" } } } };
const b = await chromium.launch(process.env.CL_CHROME ? { executablePath: process.env.CL_CHROME, args: ["--no-sandbox"] } : {});
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-BE", timezoneId: "Europe/Brussels", serviceWorkers: "block" });
await ctx.addInitScript(s => { if (!sessionStorage.getItem("cl")) { localStorage.setItem("carnet2", s); sessionStorage.setItem("cl", "1"); } }, JSON.stringify(S));
await ctx.route(u => !u.href.startsWith(URL0), r => r.abort());
const pg = await ctx.newPage();
pg.on("pageerror", e => err.push("Erreur JS : " + e.message));
pg.on("dialog", x => x.accept());
const step = async (nom, code, attendu) => {
  try { await pg.evaluate(code); await pg.waitForTimeout(500); if (attendu && !(await pg.$(attendu))) err.push(nom + " : « " + attendu + " » absent"); }
  catch (e) { err.push(nom + " : " + e.message.split("\n")[0]); }
};
await pg.goto(URL0 + "/index.html");
await pg.waitForTimeout(1500);
if (!(await pg.$("#app .vp"))) err.push("Calendrier : non affiché");
await step("Journée", "openEv('a2')", "#mo [data-ivo]");
await step("Fiche de chasse", "closeM();openFicheId('a1')", "#app #f-po");
await step("BANG", "pickCtx={mode:'fiche'};go('pick')", "#app [data-pk]");
await step("Résultat du tir", "document.querySelector('[data-pk]').click()", "#app .rt svg");
await step("Statistiques", "go('stats')", "#app h1");
await step("Favoris", "favTab='sp';go('fav')", "#app [data-fs]");
await step("Trophées", "go('tro')", "#app h1");
await step("Barre d'onglets", "go('cal')", "#tbar [data-tb=plus]");
await step("Mois complet", "calFull=true;render()", "#app .vp .dc u.ev");
await step("Mois compact", "calFull=false;render()", "#app #ag");
await step("Onglet Plus", "go('plus')", "#app .pls [data-pm=m-ar]");
await step("Gestionnaire", "typeof rGm=='function'?go('gm'):0", null);
await step("Retour au calendrier", "go('cal')", "#app .vp");
await b.close(); srv.close();

if (err.length) { console.error("Contrôle ÉCHOUÉ :\n- " + err.join("\n- ")); process.exit(1); }
console.log("Contrôle réussi : syntaxe, noms uniques, calendrier, journée, fiche, BANG, statistiques, favoris, trophées, barre d'onglets, onglet Plus.");
