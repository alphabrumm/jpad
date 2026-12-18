/**
 * Einstellungen merken, wenn JPad in pathfinder/probe eingebettet läuft (?pfapp=… &pfprefs=1).
 *
 * Safari gibt einer App, die in einem Rahmen einer anderen Adresse läuft (jpad.pandapy.de in probe.pandapy.de),
 * nur flüchtigen Speicher: localStorage ist nach dem Schließen von pathfinder leer. Deshalb hält die Seite drumherum
 * (pathfinder core/pfapp.js) die Einstellungen stellvertretend:
 *   App  → Seite  { type:'pf-app', action:'prefs-get', req }        beim Start, vor dem Aufbau der Oberfläche
 *   Seite → App   { type:'pf-app', action:'prefs', req, data:{k:v} }
 *   App  → Seite  { type:'pf-app', action:'prefs-set', data:{k:v} } bei jeder Änderung (vollständiger Stand)
 * Gespiegelt werden nur Einstellungen (jpad.*, jpadblox.*), nie Projekte – die hält die Seite selbst.
 * Ohne &pfprefs=1 (ältere Seite, Prüfung) tut dieses Modul nichts.
 */

const NOT = [/^jpad\.projects$/, /^jpad\.current$/, /^jpad\.chunkReload$/, /^jpad\.diagram\.pos\./];
const MAX = 60000;

export function pfPrefsOn(): boolean {
    try {
        const p = new URLSearchParams(location.search);
        return p.has("pfapp") && p.get("pfprefs") == "1" && window.self !== window.top;
    } catch (e) { return false; }
}

const mirrored = (k: string) => /^(jpad|jpadblox)\./.test(k) && !NOT.some(r => r.test(k));

function snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && mirrored(k)) { const v = localStorage.getItem(k); if (v != null) out[k] = v; }
        }
    } catch (e) { }
    // zu groß (viele Lernpfad-Stände): diese weglassen, Einstellungen haben Vorrang
    if (JSON.stringify(out).length > MAX) for (const k of Object.keys(out)) if (k.startsWith("jpad.lernpfad.")) delete out[k];
    return out;
}

let timer: any = null, last = "";
function send() {
    timer = null;
    const s = snapshot(), j = JSON.stringify(s);
    if (j == last || j.length > MAX) return;
    last = j;
    try { window.parent.postMessage({ type: "pf-app", action: "prefs-set", data: s }, "*"); } catch (e) { }
}
const soon = () => { if (!timer) timer = setTimeout(send, 400); };

/** Beim Start: gemerkte Einstellungen von der Seite holen (höchstens 1,5 s warten), dann Änderungen melden */
export function pfPrefsStart(): Promise<void> {
    if (!pfPrefsOn()) return Promise.resolve();
    // Änderungen mitbekommen, ohne jede Stelle in JPad anzufassen
    const proto = Storage.prototype, set = proto.setItem, rem = proto.removeItem;
    proto.setItem = function (this: Storage, k: string, v: string) { set.call(this, k, v); if (this === localStorage && mirrored(String(k))) soon(); };
    proto.removeItem = function (this: Storage, k: string) { rem.call(this, k); if (this === localStorage && mirrored(String(k))) soon(); };
    addEventListener("pagehide", () => { if (timer) { clearTimeout(timer); send(); } });
    document.addEventListener("visibilitychange", () => { if (document.hidden && timer) { clearTimeout(timer); send(); } });

    return new Promise(ok => {
        const req = "p" + Math.random().toString(36).slice(2);
        let t: any;
        const done = () => { removeEventListener("message", on); clearTimeout(t); last = JSON.stringify(snapshot()); ok(); };
        const on = (e: MessageEvent) => {
            const d = e.data;
            if (e.source !== window.parent || !d || d.type !== "pf-app" || d.action !== "prefs" || d.req !== req) return;
            const data = d.data && typeof d.data == "object" ? d.data : {};
            try {
                for (const [k, v] of Object.entries(data)) if (mirrored(k) && typeof v == "string" && v.length < MAX) set.call(localStorage, k, v);
            } catch (err) { }
            done();
        };
        addEventListener("message", on);
        t = setTimeout(done, 1500);
        try { window.parent.postMessage({ type: "pf-app", action: "prefs-get", req }, "*"); } catch (e) { done(); }
    });
}
