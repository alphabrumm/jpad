/**
 * Eingebettet in pathfinder/probe (?pfapp): Farben der eigenen Kopfleiste an die Seite melden, damit Statusleisten-Streifen
 * und App-Leiste von pathfinder wie ein Band in derselben Farbe wirken – bei jedem Theme (hell, dunkel, Hacker, Pink …).
 *   App → Seite  { type:'pf-app', action:'chrome', bg:'rgb(…)', fg:'rgb(…)', btn:{ bg, fg, bd, bw, r, ff, fw } }
 * btn = Aussehen des Knopfs „Schritt“ – pathfinder gibt „‹ zum Kurs“ damit den Stil des Themes.
 * beim Start und bei jedem Wechsel von Theme, Skin oder Systemdarstellung. Ohne ?pfapp tut das Modul nichts.
 * Dazu der freie Bereich der Kopfleiste (zwischen Menü-Knopf und Werkzeugen), in Pixeln des Rahmens:
 *   App → Seite  { type:'pf-app', action:'slots', top, h, left, right, w, off }   (off: Menü offen → Leiste ausblenden)
 * Im Unterricht legt pathfinder dort „‹ Übersicht“ und Stand/Fortschritt hinein und spart seine eigene Zeile.
 */

function solid(el: Element | null): string {
    // erste nicht durchsichtige Hintergrundfarbe von der Kopfleiste nach außen
    for (let e = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        if (c && !/^rgba\(.*,\s*0\)$/.test(c) && c != "transparent") return c;
    }
    return "";
}

function slots() {
    const bar = document.querySelector<HTMLElement>(".jp-topbar");
    if (!bar) return null;
    const r = bar.getBoundingClientRect(), sp = bar.querySelector(".jp-topbar-spacer");
    const vis = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility != "hidden" ? b : null; };
    let left = r.left, right = r.right, after = false;
    for (const el of Array.from(bar.children)) {
        if (el === sp) { after = true; continue; }
        const b = vis(el); if (!b) continue;
        if (!after) left = Math.max(left, b.right); else right = Math.min(right, b.left);
    }
    const drawer = document.querySelector(".jp-drawer"), off = !!drawer && !drawer.hasAttribute("inert"); // Menü offen: Leiste von pathfinder ausblenden
    return { top: Math.round(r.top), h: Math.round(r.height), left: Math.round(left + 6), right: Math.round(right - 6), w: innerWidth, off };
}

export function pfChromeStart() {
    let embedded = false;
    try { embedded = window.self !== window.top && new URLSearchParams(location.search).has("pfapp"); } catch (e) { embedded = true; }
    if (!embedded) return;
    let last = "", t: any = null;
    const send = () => {
        t = null;
        const drawer = document.querySelector(".jp-drawer");
    if (drawer) new MutationObserver(() => { clearTimeout(t); t = null; send(); }).observe(drawer, { attributes: true, attributeFilter: ["inert"] });
    const bar = document.querySelector(".jp-topbar");
        if (!bar) return;
        const bg = solid(bar), fg = getComputedStyle(bar).color;
        const sb = document.querySelector(".jp-stepbtn") || document.querySelector(".jp-topbar .jp-iconbtn");
        let btn: any = null;
        if (sb) {
            const c = getComputedStyle(sb);
            btn = { bg: c.backgroundColor, fg: c.color, bd: c.borderTopColor, bw: c.borderTopWidth, r: c.borderTopLeftRadius, ff: c.fontFamily, fw: c.fontWeight };
        }
        const sl = slots(), key = bg + "|" + fg + "|" + JSON.stringify(sl) + JSON.stringify(btn);
        if (!bg || key == last) return;
        last = key;
        try {
            window.parent.postMessage({ type: "pf-app", action: "chrome", bg, fg, btn }, "*");
            if (sl) window.parent.postMessage({ type: "pf-app", action: "slots", ...sl }, "*");
        } catch (e) { }
    };
    const soon = () => { if (!t) t = setTimeout(send, 60); };
    new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-effective", "data-skin", "data-tiny", "class", "style"] });
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", soon);
    addEventListener("resize", soon);
    const bar = document.querySelector(".jp-topbar");
    if (bar && "ResizeObserver" in window) { const ro = new ResizeObserver(soon); ro.observe(bar); Array.from(bar.children).forEach(c => ro.observe(c)); }
    addEventListener("message", e => { // nach jedem „load“ noch einmal (die Seite setzt beim Öffnen zurück)
        const d = e.data;
        if (e.source === window.parent && d && d.type === "pf-app" && d.action === "load") { last = ""; setTimeout(send, 30); }
    });
    send();
    setTimeout(soon, 500); // Schriften/Skin-Stile nachgeladen
}
