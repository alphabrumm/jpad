import { EditorState, Extension, StateField, Text, countColumn } from "@codemirror/state";
import { EditorView, layer, RectangleMarker } from "@codemirror/view";

/**
 * Farbige Blöcke im Editor: Hinter jedem Block { … } liegt ein abgerundetes Rechteck, verschachtelte
 * Blöcke liegen sichtbar ineinander.
 *
 * Die Rechtecke sind eine eigene Ebene hinter dem Text (wie die Hervorhebung der Cursorzeile) und verändern
 * das contenteditable-Element nicht – Textauswahl und Tastatur am iPad bleiben davon unberührt.
 *
 * Farben: je Verschachtelungstiefe reihum die drei Gruppenfarben der Bausteine (--g aus [data-group]);
 * dadurch passen sie automatisch zu jedem Theme, hell wie dunkel.
 */

export type CodeBlock = {
    /** Textposition in der ersten Zeile (Kopf des Blocks) und der schließenden Klammer */
    from: number, to: number,
    /** Verschachtelungstiefe, 0 = ganz außen */
    depth: number,
    /** Einrückung des Kopfs in Spalten */
    col: number
};

const GROUPS = ["klasse", "daten", "ablauf"];

/**
 * Zusammengehörige geschweifte Klammern suchen. Klammern in Texten, Zeichen und Kommentaren zählen nicht,
 * Array-Werte wie {1, 2, 3} sind keine Blöcke. Ohne schließende Klammer gibt es kein Rechteck.
 */
export function findBlocks(doc: Text, tabSize: number = 3): CodeBlock[] {
    const s = doc.toString();
    const open: { pos: number, isBlock: boolean }[] = [];
    const pairs: { open: number, close: number }[] = [];
    let last = "";   // letztes Zeichen, das kein Leerraum und kein Kommentar ist
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c == "/" && s[i + 1] == "/") {
            const e = s.indexOf("\n", i);
            if (e < 0) break;
            i = e;
            continue;
        }
        if (c == "/" && s[i + 1] == "*") {
            const e = s.indexOf("*/", i + 2);
            if (e < 0) break;
            i = e + 1;
            continue;
        }
        if (c == '"' && s.startsWith('"""', i)) {
            let e = i + 3;
            while (e < s.length && !s.startsWith('"""', e)) e += s[e] == "\\" ? 2 : 1;
            i = e + 2;
            last = c;
            continue;
        }
        if (c == '"' || c == "'") {
            // endet spätestens am Zeilenende (beim Tippen fehlt oft noch das schließende Zeichen)
            let e = i + 1;
            while (e < s.length && s[e] != c && s[e] != "\n") e += s[e] == "\\" && s[e + 1] != "\n" ? 2 : 1;
            i = e;
            last = c;
            continue;
        }
        if (c == "{") {
            const inArray = open.length > 0 && !open[open.length - 1].isBlock;
            open.push({ pos: i, isBlock: !inArray && !"=],(".includes(last || " ") });
        } else if (c == "}") {
            const o = open.pop();
            if (o?.isBlock) pairs.push({ open: o.pos, close: i });
        }
        if (c.trim()) last = c;
    }

    pairs.sort((a, b) => a.open - b.open);
    const blocks: CodeBlock[] = [];
    const parents: CodeBlock[] = [];
    for (const p of pairs) {
        while (parents.length && parents[parents.length - 1].to < p.open) parents.pop();
        const parent = parents[parents.length - 1];
        let line = doc.lineAt(p.open);
        // Klammer allein am Zeilenanfang: Der Kopf (z. B. "void laufe()") steht in der Zeile darüber
        if (!line.text.slice(0, p.open - line.from).trim() && line.number > 1) {
            const above = doc.line(line.number - 1);
            const text = above.text.replace(/\/\/.*$/, "").trim();
            if (text && !/[;{}]$/.test(text) && (!parent || above.from > parent.from)) line = above;
        }
        const indent = /^\s*/.exec(line.text)![0];
        const block: CodeBlock = {
            from: line.from, to: p.close, depth: parents.length,
            col: Math.max(countColumn(indent, tabSize), parent?.col ?? 0)
        };
        blocks.push(block);
        parents.push(block);
    }
    return blocks;
}

const blockField = StateField.define<CodeBlock[]>({
    create: (state: EditorState) => findBlocks(state.doc, state.tabSize),
    update: (value, tr) => tr.docChanged ? findBlocks(tr.state.doc, tr.state.tabSize) : value
});

/**
 * Rechteck, das bis zum rechten Rand des Editors reicht. Die Breite wird nicht gemessen, sondern per CSS an die Ebene
 * (so breit wie der sichtbare Editor) gebunden und folgt damit jeder Layoutänderung sofort. Eine gemessene Breite war
 * beim Öffnen auf dem iPad teils veraltet: Das Rechteck stand über, und der Editor ließ sich waagrecht verschieben.
 * Nur wenn eine lange Zeile breiter ist als der Editor (overflow), gilt die gemessene Textbreite.
 */
export class WideMarker extends RectangleMarker {
    private wide: string;
    constructor(cls: string, private group: string, left: number, top: number, height: number, inset: number, overflow: number | null) {
        super(cls, left, top, null, height);
        this.wide = overflow == null ? `calc(100% - ${left + inset}px)` : Math.max(0, overflow - left - inset) + "px";
    }
    draw() {
        const el = super.draw();
        if (this.group) el.dataset.group = this.group;   // liefert die Themefarbe --g
        el.style.width = this.wide;
        return el;
    }
    update(el: HTMLElement, prev: WideMarker) {
        if (prev.group != this.group || !super.update(el, prev)) return false;
        el.style.width = this.wide;
        return true;
    }
    eq(other: WideMarker) { return super.eq(other) && other.group == this.group && other.wide == this.wide; }
}

/** Rechter Textrand, wenn der Text breiter ist als der sichtbare Editor, sonst null */
export function overflowRight(view: EditorView, contentRight: number): number | null {
    return contentRight > view.scrollDOM.clientWidth + 1 ? contentRight : null;
}

/** Abstand des Rechtecks links vom Text bzw. Einzug rechts je Tiefe (px) */
const PAD_LEFT = 5, INSET_RIGHT = 5;

const blockLayer = layer({
    above: false,
    class: "jp-codeblock-layer",
    update: (u) => u.docChanged || u.viewportChanged || u.geometryChanged,
    markers: (view) => {
        const { from, to } = view.viewport;
        const visible = view.state.field(blockField).filter(b => b.to >= from && b.from <= to);
        if (!visible.length) return [];
        const scroller = view.scrollDOM.getBoundingClientRect();
        const content = view.contentDOM.getBoundingClientRect();
        const baseLeft = scroller.left - view.scrollDOM.scrollLeft * view.scaleX;
        const baseTop = scroller.top - view.scrollDOM.scrollTop * view.scaleY;
        const contentLeft = (content.left - baseLeft) / view.scaleX;
        const contentRight = contentLeft + content.width / view.scaleX;
        const docTop = (view.documentTop - baseTop) / view.scaleY;
        const line = view.contentDOM.querySelector(".cm-line");
        const overflow = overflowRight(view, contentRight);
        const textLeft = contentLeft + (line ? parseFloat(getComputedStyle(line).paddingLeft) || 0 : 0);
        return visible.map(b => {
            const top = view.lineBlockAt(b.from).top, bottom = view.lineBlockAt(b.to).bottom;
            const left = textLeft + b.col * view.defaultCharacterWidth - PAD_LEFT;
            const group = GROUPS[b.depth % GROUPS.length];
            return new WideMarker("jp-codeblock is-" + group, group, left, docTop + top + 0.5, bottom - top - 1,
                4 + b.depth * INSET_RIGHT, overflow);
        });
    }
});

/** In der Liste der Erweiterungen ganz hinten einsetzen: frühere Ebenen (Cursorzeile, Markierung) liegen darüber. */
export const blockBackground: Extension = [blockField, blockLayer];
