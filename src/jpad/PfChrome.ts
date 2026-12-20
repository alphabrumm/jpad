/**
 * Eingebettet in pathfinder/probe (?pfapp): Farben der eigenen Kopfleiste an die Seite melden, damit Statusleisten-Streifen
 * und App-Leiste von pathfinder wie ein Band in derselben Farbe wirken – bei jedem Theme (hell, dunkel, Hacker, Pink …).
 *   App → Seite  { type:'pf-app', action:'chrome', bg:'rgb(…)', fg:'rgb(…)' }
 * beim Start und bei jedem Wechsel von Theme, Skin oder Systemdarstellung. Ohne ?pfapp tut das Modul nichts.
 */

function solid(el: Element | null): string {
    // erste nicht durchsichtige Hintergrundfarbe von der Kopfleiste nach außen
    for (let e = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        if (c && !/^rgba\(.*,\s*0\)$/.test(c) && c != "transparent") return c;
    }
    return "";
}

export function pfChromeStart() {
    let embedded = false;
    try { embedded = window.self !== window.top && new URLSearchParams(location.search).has("pfapp"); } catch (e) { embedded = true; }
    if (!embedded) return;
    let last = "", t: any = null;
    const send = () => {
        t = null;
        const bar = document.querySelector(".jp-topbar");
        if (!bar) return;
        const bg = solid(bar), fg = getComputedStyle(bar).color;
        const key = bg + "|" + fg;
        if (!bg || key == last) return;
        last = key;
        try { window.parent.postMessage({ type: "pf-app", action: "chrome", bg, fg }, "*"); } catch (e) { }
    };
    const soon = () => { if (!t) t = setTimeout(send, 60); };
    new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-effective", "data-skin", "data-tiny", "class", "style"] });
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", soon);
    addEventListener("message", e => { // nach jedem „load“ noch einmal (die Seite setzt beim Öffnen zurück)
        const d = e.data;
        if (e.source === window.parent && d && d.type === "pf-app" && d.action === "load") { last = ""; setTimeout(send, 30); }
    });
    send();
    setTimeout(soon, 500); // Schriften/Skin-Stile nachgeladen
}
