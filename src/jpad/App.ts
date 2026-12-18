import { createConditionField } from "./ConditionField.js";
import jQuery from "jquery";
import * as monaco from 'monaco-editor';
import { JPadMain } from "./JPadMain.js";
import { TouchEditor } from "./TouchEditor.js";
import { LanguageBridge, escapeHtml } from "./LanguageBridge.js";
import { ProjectInfo, ProjectStore, STARTER_FILES, ProjectFile } from "./ProjectStore.js";
import { jcodeOfUrl } from "./JCode.js";
import { icon } from "./Icons.js";
import { OwnNames, ownNames, declaredMembers } from "./CompletionOrder.js";
import { Dialogs } from "./Dialogs.js";
import { KeyBar } from "./KeyBar.js";
import { blockPanelHtml, wireBlockPanel, BlockContext } from "./Blocks.js";
import { DiagramView } from "./Diagram.js";
import { TouchTips } from "./TouchTips.js";
import { ThemeManager } from "../client/main/gui/ThemeManager.js";
import { GUIFile } from "../client/workspace/File.js";
import { TokenType } from "../compiler/java/TokenType.js";
import { JavaLanguage } from "../compiler/java/JavaLanguage.js";
import { SchedulerState } from "../compiler/common/interpreter/SchedulerState.js";
import { WorkspaceExporter } from "../client/workspace/WorkspaceImporterExporter.js";
import { JCM } from "../compiler/java/language/JavaCompilerMessages.js";
import { SpritesheetData } from "../client/spritemanager/SpritesheetData.js";
import { bytesToBase64, base64ToBytes } from "../tools/Base64.js";

/**
 * Bei einem fehlenden Semikolon meldet der Compiler zwei Fehler: „Strichpunkt hier einfügen“
 * (Hilfsmarkierung für die automatische Korrektur) und „Erwartet wird ein Strichpunkt …“.
 * Für Schüler ist das ein Fehler – die Hilfsmarkierung zählen und listen wir deshalb nicht.
 */
function isHelperMarker(m: monaco.editor.IMarker): boolean {
    return m.message.startsWith(JCM.insertSemicolonHere());
}

type View = "code" | "lernpfad" | "output" | "variables" | "diagram" | "problems";
type SideView = "lernpfad" | "output" | "variables" | "diagram" | "problems";
type ThemeChoice = "auto" | "light" | "dark";
type Skin = "default" | "flat" | "hacker" | "pink" | "hund" | "schaf";

/** Schriften der Spaß-Themes (nur online; ohne Netz greifen die Ersatzschriften). */
function loadSkinFonts() {
    if (document.getElementById("jp-skin-fonts")) return;
    const link = document.createElement("link");
    link.id = "jp-skin-fonts";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600&family=Share+Tech+Mono"
        + "&family=Atkinson+Hyperlegible:wght@400;700&family=Pixelify+Sans:wght@500;700&display=swap";
    document.head.appendChild(link);
}

/** JPadBlox: Themes für die Auswahl im Menü (bg/fg: Farben des kleinen Vorschau-Felds) */
/** PathFinder-Dokument aus einem eingebetteten Lernpfad (zum Weiterbearbeiten im Editor) */
function pathfinderDoc(html: string | null | undefined): any {
    // ohne regulären Ausdruck über die ganze Seite: Lernpfade können mehrere MB groß sein (Safari bricht dann ab)
    const s = String(html || "");
    for (const id of ["pf-doc-app", "pf-doc"]) {
        const tag = `<script type="application/json" id="${id}">`, a = s.indexOf(tag);
        if (a < 0) continue;
        const b = s.indexOf("</script>", a + tag.length);
        if (b < 0) continue;
        try { return JSON.parse(s.slice(a + tag.length, b)); } catch (e) { }
    }
    return null;
}

/** Lernpfad-Seite mit Stationen (<section class="station">), die PathFinder im Originaldesign öffnen kann */
function importableLernpfad(html: string | null | undefined): boolean {
    return /<section\b[^>]*class="[^"]*\bstation\b/.test(String(html || ""));
}

const SKINS: { id: string, label: string, icon: string, tip: string, bg: string, fg: string }[] = [
    { id: "default", label: "Standard", icon: "palette", tip: "Standard-Aussehen von JPad", bg: "#F3F5F9", fg: "#3157F5" },
    { id: "hund", label: "Hund", icon: "dog", tip: "Hund: Farben des Demo-Lernpfads „Bello lernt Java“", bg: "#e5f3ea", fg: "#1f8a6a" },
    { id: "schaf", label: "Schaf", icon: "sheep", tip: "Schaf: Farben des Lernpfads „Der Schaf-Konstruktor“", bg: "#fdebdd", fg: "#e05d26" },
    { id: "flat", label: "Flach", icon: "hacker", tip: "Flaches Theme: klare Linien in Weiß und Blau", bg: "#FFFFFF", fg: "#0050F0" },
    { id: "hacker", label: "Hacker", icon: "hacker", tip: "Hacker-Theme: Neon-Grün, feine Linien, spitze Ecken", bg: "#FFFFFF", fg: "#00B86E" },
    { id: "pink", label: "Pink", icon: "hacker", tip: "Pink-Hacker-Theme: wie Hacker, aber in Pink", bg: "#FFFFFF", fg: "#E0109F" },
];

/**
 * JPadBlox: ganz breite Bausteinleiste (Knopf „Vergrößern“ im Kopf „Bausteine“). Derzeit abgeschaltet: Die Leiste
 * hat nur noch zwei Breiten, normal (Namen) und zugeklappt (Symbole), umgeschaltet mit dem gelben Pfeil.
 */
const BLOCKS_WIDE_ENABLED = false;

/** JPadBlox: Aufteilung der drei Spalten (siehe applyLayout) */
type ViewMode = "normal" | "editorWide" | "editorFull" | "infoWide" | "infoFull";
type ViewState = { mode: ViewMode, blocksWide: boolean, before?: { mode: ViewMode, blocksWide: boolean } };

const SPEEDS: { label: string, value: number | "max" }[] = [
    { label: "Zeitlupe", value: 2 },
    { label: "Langsam", value: 20 },
    { label: "Schnell", value: 5000 },
    { label: "Maximal", value: "max" },
];

declare var APP_VERSION: string;

/**
 * Die Oberfläche von JPad: Kopfzeile, Dateireiter, Editor, Ausgabe, Achtung (Fehler),
 * Menü und Tastatur-Hilfsleiste.
 */
export class App {

    store = new ProjectStore();
    project!: ProjectInfo;
    main!: JPadMain;
    editor!: TouchEditor;
    bridge!: LanguageBridge;
    dialogs!: Dialogs;
    keyBar!: KeyBar;
    tips = new TouchTips();
    diagram!: DiagramView;

    root: HTMLElement;
    el: Record<string, HTMLElement> = {};

    view: View = "code";
    sideView: SideView = "output";
    lernpfadHtml: string | null = null;
    private applyLayout: () => void = () => { };
    private lernpfadMessageHandler: ((ev: MessageEvent) => void) | null = null;
    /** Lernpfad-Dokument (PathFinder) des geöffneten Lernpfads – für den Fortschritt, den probe anzeigt */
    private lpDoc: any = null;
    /** Fortschritt im Lernpfad wie PathFinder ihn meldet ({ pct, solved, total, mins, st }) und der zuletzt an probe gemeldete */
    private lpProgress: any = null;
    private pfLastProgress = "";
    /** Lernpfad-Editor PathFinder im Lernpfad-Bereich geöffnet? */
    private editorOpen = false;
    private lpBridgeReady = false;
    errorCount = 0;
    modifiedSaveTimer: any;

    /** Prüfungsmodus (?pfapp): JPad läuft in einer Prüfung (Probe/PathFinder), siehe startPfApp() */
    pfApp = false;
    /** Unterricht (?pfapp=unterricht, Modul Unterricht in Probe): wie der Prüfungsmodus, aber mit Lernpfad, Glühbirne und Cheat Sheet */
    pfLearn = false;
    /** Probe, „JPad-Lernumgebung“ (?pfapp=autor): Lehrkraft baut Startcode und Lernpfad; Stand samt Lernpfad geht an Probe */
    pfAuthor = false;
    private pfAuthorDoc: any = null;
    private pfLastLp = "";
    private pfLpTitle = "";
    private pfLpWait: (() => void) | null = null;
    /** Live-Ansicht der Lehrkraft: Editor gesperrt, Dateien kommen laufend per „files“ */
    private pfObserve = false;
    /** Unterricht: Kommentare der Lehrkraft (Datei, Zeile, Text; snip = Zeilentext zum Wiederfinden) */
    private pfComments: { id: string, file: string, line: number, text: string, snip?: string }[] = [];
    /** Unterricht: Text, solange die Lehrkraft den Code bearbeitet (Editor gesperrt) */
    private pfLockText = "";
    private pfPendingComments: { task: string, list: any } | null = null;
    private pfLinked = new Map<string, Promise<{ files: { name: string, text: string }[], lernpfadHtml?: string, spritesheetBase64?: string }>>();
    private pfTask: string | null = null;
    private pfReadonly = false;
    private pfOrigin: string | null = null;
    private pfLast = "";
    private pfTimer: any;
    private pfReadyTimer: any;
    private pfLoading = false;
    /** nach jedem Programmlauf (Ausgabe mitgeschrieben in ensureLernpfadBridge) */
    private onProgramEnd: ((output: string, error: boolean) => void) | null = null;

    constructor(root: HTMLElement) {
        this.root = root;
    }

    // =====================================================================
    // Start
    // =====================================================================

    async start() {
        this.applyTheme(this.getThemeChoice());
        matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.applyTheme(this.getThemeChoice()));

        await this.store.open();
        // Lehrkraft-Modus (?lehrkraft): gilt für diesen Tab, Parameter verschwindet aus der Adresszeile
        const startParams = new URLSearchParams(location.search);
        // Prüfungsmodus: nur eingebettet (iframe) – eigenes, verstecktes Arbeitsprojekt, der Stand kommt von der Prüfung
        this.pfApp = startParams.has("pfapp") && window.parent !== window;
        document.documentElement.classList.toggle("is-pfapp", this.pfApp);
        this.pfAuthor = this.pfApp && startParams.get("pfapp") == "autor";
        this.pfLearn = this.pfApp && (startParams.get("pfapp") == "unterricht" || this.pfAuthor);
        let pfBefore: string | null = null;
        if (this.pfApp) {
            pfBefore = this.store.getCurrentId();
            let p = this.store.list().find(x => x.source == "pfapp");
            if (!p) {
                p = this.store.createInfo(this.pfLearn ? "Unterricht" : "Prüfung");
                this.store.update(p.id, { source: "pfapp" });
                await this.store.writeFiles(p.id, STARTER_FILES);
            }
            this.store.setCurrentId(p.id);
        }
        const teacherStart = !this.pfApp && startParams.has("lehrkraft");
        if (teacherStart) {
            try { sessionStorage.setItem("jpad.lehrkraft", "1"); } catch (e) { }
            startParams.delete("lehrkraft");
            const q = startParams.toString();
            try { history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash); } catch (e) { }
        }
        // Allererster Start (noch kein Projekt, noch nie begrüßt): Demo-Lernpfad öffnen und Willkommen zeigen
        let firstRun = false;
        try { firstRun = !this.pfApp && !teacherStart && !localStorage.getItem("jpadblox.welcomed") && this.store.list().length == 0; } catch (e) { }
        let linkMessage = this.pfApp ? undefined : await this.openFromLink(firstRun && !/[?&](projekt|lernpfad)=/.test(location.search)
            ? { projekt: null, lernpfad: "learn/demo/Lernpfad-Bello.html" } : undefined);
        if (firstRun) linkMessage = linkMessage?.error ? linkMessage : undefined;   // statt „geöffnet“ kommt das Willkommen
        this.project = this.store.ensureCurrent();
        // Das Arbeitsprojekt der Prüfung wird nie zum „aktuellen Projekt“ von JPad außerhalb der Prüfung
        if (this.pfApp && pfBefore && pfBefore != this.project.id) this.store.setCurrentId(pfBefore);

        this.buildShell();
        this.dialogs = new Dialogs(this.root);

        // Die IDE-Logik (Compiler, Interpreter, Ausgabe) der Online-IDE
        const $ideDiv = jQuery('<div class="jp-ide joeCssFence notranslate"></div>');
        this.el.outputHost.appendChild($ideDiv[0]);
        new ThemeManager(<HTMLDivElement>$ideDiv[0]).switchTheme(this.effectiveTheme());

        this.main = new JPadMain($ideDiv, ProjectStore.scriptIdFor(this.project.id));

        const starterScripts = STARTER_FILES.map(f => ({ title: f.name, text: f.text }));
        // Liegt das Projekt schon in der Datenbank, lädt MainEmbedded es von dort.
        await this.main.init(starterScripts);
        await this.applyUserSprites(await this.store.readSpritesheet(this.project.id).catch(() => null));

        this.setupVariablesView();
        this.diagram = new DiagramView(this.el.diagram, this.main, () => this.project.id, (file, line, column) => {
            this.main.setFileActive(file);
            if (this.root.dataset.layout == "tabs") this.setView("code");
            this.editor.revealLine(line, column, true);
        });

        this.bridge = new LanguageBridge(<JavaLanguage>this.main.getCurrentProgrammingLanguage(),
            () => this.main.getActiveFile()?.getMonacoModel());
        this.bridge.onAfterCompletion = () => this.updateSignatureSoon();
        // JPadBlox: eigene Symbole zuerst, Bibliothek und Geerbtes zugeklappt (CompletionOrder.ts)
        let ownCache: { at: number, names: OwnNames } | null = null;
        this.bridge.ordering = {
            ownNames: () => {
                if (!ownCache || Date.now() - ownCache.at > 1500) ownCache = { at: Date.now(), names: ownNames(this.main) };
                return ownCache.names;
            },
            declaredMembers: (model, dotOffset) => declaredMembers(this.main, model, dotOffset)
        };

        this.editor = new TouchEditor(this.el.editorHost, this.bridge, {
            onCursorActivity: () => this.updateSignatureSoon(),
            onDocChanged: () => this.markModified(),
            onFocusChanged: (focused) => {
                this.keyBar.setEditorFocused(focused);
                // Tastatur doch zugeklappt (oder anderswo getippt): geparkten Editor wieder normal ausblenden
                if (!focused && this.root.dataset.kbhold == "true") this.unparkEditor();
            },
            onHistoryChanged: (canUndo, canRedo) => {
                this.el.undo.toggleAttribute("disabled", !canUndo);
                this.el.redo.toggleAttribute("disabled", !canRedo);
            }
        }, this.getFontSize());

        // Für Fehlersuche in der Browser-Konsole
        (window as any).jpad = this;
        // Diagnose-Protokoll für Fehlersuche auf echten Geräten: jpad…/?debug
        if (/[?&]debug\b/.test(location.search)) import("./DebugLog.js").then(m => m.startDebugLog(this.editor.view));

        this.keyBar = new KeyBar(this.root, this.editor, this.bridge, (html) => this.showInfo(html));
        this.keyBar.onKeyboardOpen = () => this.maybeRotateHint();
        const blockContext: BlockContext = {
            view: this.editor.view,
            dialogs: this.dialogs,
            projectTypes: () => this.projectTypes(),
            constructors: (type) => this.constructorsOf(type),
            format: () => this.formatAfterBlock(),
            constructorSuggestion: (offset) => this.bridge.constructorSuggestion(offset),
            createFile: (name, text, cursor) => {
                const file = this.main.createFile(name + ".java", text);
                this.main.setFileActive(file);
                this.setView("code");
                setTimeout(() => {
                    const v = this.editor.view;
                    v.dispatch({ selection: { anchor: Math.min(cursor, v.state.doc.length) }, scrollIntoView: true });
                    v.focus();
                }, 50);
            },
            fileExists: (name) => this.main.getFiles().some(f => f.name.toLowerCase() == (name + ".java").toLowerCase()),
            hint: (text) => this.hint(text),
            surroundFromMark: () => this.editor.selectMarkedLines(),
            conditionField: (host, f) => {
                // Es gilt, was am Anfang der Cursorzeile sichtbar ist (dort bzw. darunter landet der Baustein)
                const v = this.editor.view, line = v.state.doc.lineAt(v.state.selection.main.head);
                const anchor = line.from + /^\s*/.exec(line.text)![0].length;
                // Die Hilfsleiste schreibt in das Feld, solange der Dialog offen ist (zuletzt benutztes Feld)
                const h = createConditionField(host, { ...f, source: this.bridge.fieldCompletionSource(anchor), onFocus: (fv) => this.keyBar.setField(fv) });
                const destroy = h.destroy;
                h.destroy = () => { if (h.view) this.keyBar.clearField(h.view); destroy(); };
                return h;
            },
        };
        wireBlockPanel(this.el.blockPanel, blockContext);
        this.keyBar.blockContext = blockContext;
        this.editor.onToggleBreakpoint = (line) => this.toggleBreakpoint(line);
        this.editor.onCommentClick = (line) => this.showCommentsAt(line);
        this.placeKeyBar();

        this.wireMain();
        this.wireRunButtons();

        const first = this.main.getActiveFile() || this.main.getFiles()[0];
        if (first) this.main.setFileActive(first);

        this.renderFileTabs();
        this.renderProjectTitle();
        this.setView("code");
        // Projekt mit eingebettetem Lernpfad: startet mit dem Lernpfad in der Seitenleiste
        this.showLernpfad(await this.store.readLernpfad(this.project.id).catch(() => null));
        if (this.lernpfadHtml) {
            this.setSideView("lernpfad");
            this.showLernpfadLayout();
        }
        this.root.removeAttribute("aria-busy");
        this.root.querySelector(".jp-boot")?.remove();
        if (firstRun) this.showWelcome();
        if (linkMessage?.error) this.dialogs.alert({ title: "Lernpfad lässt sich nicht öffnen", text: linkMessage.error });
        else if (linkMessage?.info) this.toast(linkMessage.info, "check", 5000);
        if (teacherStart) this.openTeacherList();
        if (this.pfApp) this.startPfApp();

        this.main.programControlButtons?.speedControl.setSpeedInStepsPerSecond(this.getSpeed());

        // Vor dem Schließen/Wechseln der App alles sichern
        const flush = () => this.main.flush();
        window.addEventListener("pagehide", flush);
        document.addEventListener("visibilitychange", () => { if (document.visibilityState == "hidden") flush(); });
    }

    // =====================================================================
    // Grundgerüst
    // =====================================================================

    /**
     * Die Hilfsleiste sitzt auf allen Touch-Geräten (iPad wie iPhone) unten: bei offener Tastatur
     * schwebt sie über der Tastatur, sonst steht sie am unteren Bildschirmrand (Klasse „tablet“).
     * Die Klasse „phone“ kennzeichnet zusätzlich Handys (kürzere Bildschirmseite unter 600 px,
     * im Hoch- wie im Querformat; das kleinste iPad hat 744 px) – dort fehlt z. B. die Glühbirne.
     */
    private placeKeyBar() {
        const coarse = matchMedia("(pointer: coarse)");
        const update = () => {
            const phone = coarse.matches && Math.min(screen.width, screen.height) < 600;
            document.documentElement.classList.toggle("phone", phone);
            // Touch-Gerät. maxTouchPoints zusätzlich, weil Safari bei angeschlossenem
            // Trackpad (Magic Keyboard) keinen groben Zeiger mehr meldet.
            const touch = coarse.matches || navigator.maxTouchPoints > 1;
            document.documentElement.classList.toggle("touch", touch);
            // JPadBlox: Die Hilfsleiste steht auf allen Geräten dauerhaft unten – auch an PC und Mac
            // (die Klasse „tablet“ steuert genau das: Leiste immer sichtbar, Platz dafür reserviert)
            document.documentElement.classList.toggle("tablet", true);
            const bar = this.keyBar.el;
            if (bar.parentElement != this.root) this.root.appendChild(bar);
        };
        coarse.addEventListener?.("change", update);
        window.addEventListener("resize", update);
        update();
    }

    private buildShell() {
        this.root.insertAdjacentHTML("beforeend", `
        <header class="jp-topbar">
            <button class="jp-iconbtn" data-ref="menuBtn" aria-label="Menü öffnen" data-tip="Menü: Projekte, Darstellung, Ausführungstempo und Nachschlagen">${icon("menu")}</button>
            <button class="jp-project" data-ref="projectBtn" aria-label="Projekt umbenennen" data-tip="Name des Projekts – antippen, um es umzubenennen">
                <span class="jp-project-name" data-ref="projectName"></span>
                <span class="jp-project-state" data-ref="projectState"></span>
            </button>
            <span class="jp-jcode-badge" data-ref="jcodeBadge" hidden></span>
            <div class="jp-topbar-spacer"></div>
            <div class="jp-bulbgroup" data-ref="bulbGroup">
                <div class="jp-toolgroup jp-edit-tools" data-ref="editTools">
                    <button class="jp-iconbtn" data-ref="copyAllBtn" data-tip="Code aller Dateien in die Zwischenablage kopieren" aria-label="Code aller Dateien kopieren" title="Code aller Dateien kopieren">${icon("copyAll")}</button>
                    <button class="jp-iconbtn" data-ref="copyFileBtn" data-tip="Code der geöffneten Datei in die Zwischenablage kopieren" aria-label="Code dieser Datei kopieren" title="Code dieser Datei kopieren">${icon("copyFile")}</button>
                    <button class="jp-iconbtn" data-ref="refactorBtn" data-tip="Umbenennen: eine Variable, Methode oder Klasse überall im Projekt umbenennen" aria-label="Umbenennen" title="Umbenennen">${icon("refactor")}</button>
                    <button class="jp-iconbtn" data-ref="undo" data-tip="Rückgängig: letzte Änderung zurücknehmen" aria-label="Rückgängig" title="Rückgängig">${icon("undo")}</button>
                    <button class="jp-iconbtn" data-ref="redo" data-tip="Wiederholen: zurückgenommene Änderung wiederherstellen" aria-label="Wiederholen" title="Wiederholen">${icon("redo")}</button>
                    <button class="jp-iconbtn" data-ref="formatBtn" data-tip="Code formatieren: Einrückungen und Abstände ordnen" aria-label="Code formatieren" title="Code formatieren">${icon("format")}</button>
                    <button class="jp-iconbtn" data-ref="saveBtn" data-tip="Projekt als Datei sichern. Ein Punkt zeigt Änderungen, die noch nicht gesichert sind." aria-label="Projekt als Datei sichern" title="Projekt als Datei sichern">${icon("save")}<span class="jp-dot"></span></button>
                </div>
                <span class="jp-topbar-sep" aria-hidden="true"></span>
                <button class="jp-iconbtn jp-bulb" data-ref="bulbBtn" aria-label="Tipp: Hilfe zu den Buttons" data-tip="Tipp: So bekommst Du Hilfe zu jedem Button">${icon("lightbulb")}</button>
            </div>
            <div class="jp-foldgroup" data-ref="foldGroup">
                <button class="jp-run jo_active jp-foldbtn jp-collapsebtn" data-ref="collapseBtn"></button>
            </div>
            <div class="jp-toolgroup jp-run-tools" data-ref="runTools">
                <button class="jp-iconbtn jp-step jp-step-more" data-ref="stepOver" data-help="stepOver" data-tip="Methode überspringen: führt einen Methodenaufruf in einem Schritt aus" aria-label="Methode überspringen" title="Methode überspringen">${icon("stepOver")}</button>
                <button class="jp-iconbtn jp-step jp-step-more jp-wide-only" data-ref="stepOut" data-help="stepOut" data-tip="Methode verlassen: läuft bis zum Ende der aktuellen Methode" aria-label="Methode verlassen" title="Methode verlassen">${icon("stepOut")}</button>
                <button class="jp-stepbtn" data-ref="stepInto" data-help="step" data-tip="Schritt: führt die nächste Zeile aus – die aktuelle Zeile ist im Code gelb markiert" aria-label="Schritt: nächste Zeile ausführen" title="Schritt: nächste Zeile ausführen">${icon("stepInto")}<span>Schritt</span></button>
                <button class="jp-iconbtn jp-stop" data-ref="stopBtn" data-tip="Programm beenden" aria-label="Programm anhalten">${icon("stop")}</button>
                <button class="jp-run" data-ref="pauseBtn" data-tip="Programm anhalten (Pause)" aria-label="Pause">${icon("pause")}</button>
                <button class="jp-run" data-ref="runBtn" data-help="run" data-tip="Programm starten" aria-label="Programm starten">${icon("play")}</button>
            </div>
        </header>

        <main class="jp-main">
            <section class="jp-pane jp-pane-blocks" aria-label="Bausteine">
                <div class="jp-panehead">
                    <span class="jp-panehead-title">Bausteine</span>
                    <button class="jp-iconbtn jp-layoutbtn" data-ref="blocksLayoutBtn"></button>
                    <button class="jp-run jo_active jp-blocks-fold" data-ref="blocksFoldBtn" data-tip="Bausteinleiste zuklappen: Symbole statt Namen, mehr Platz für den Code" aria-label="Bausteinleiste zuklappen">${icon("foldLeft")}</button>
                </div>
                <button class="jp-run jo_active jp-blocks-restore" data-ref="blocksRestoreBtn" data-tip="Bausteinleiste wieder in normaler Breite (mit Namen) anzeigen" aria-label="Bausteinleiste normal breit">${icon("foldRight")}</button>
                <div class="jp-blockpanel" data-ref="blockPanel">${blockPanelHtml()}</div>
            </section>
            <section class="jp-pane jp-pane-code" aria-label="Quelltext">
                <div class="jp-filebar" data-ref="filebar">
                    <nav class="jp-filetabs" data-ref="fileTabs" aria-label="Dateien"></nav>
                    <div class="jp-filebar-actions">
                        <button class="jp-filetab-add" data-ref="newFileBtn" data-tip="Neue Datei (Klasse) anlegen" aria-label="Neue Datei" title="Neue Datei">${icon("plus")}</button>
                    </div>
                    <button class="jp-iconbtn jp-layoutbtn" data-ref="editorFullBtn"></button>
                    <button class="jp-iconbtn jp-layoutbtn" data-ref="layoutBtn"></button>
                </div>
                <div class="jp-editor" data-ref="editorHost"></div>
                <div class="jp-signature" data-ref="signature" hidden></div>
            </section>
            <section class="jp-pane jp-pane-side">
                <div class="jp-sidehead">
                <div class="jp-segmented jp-side-switch" role="tablist">
                    <button role="tab" data-side="lernpfad" class="jp-lernpfad-tab" data-tip="Lernpfad: Anleitung und Aufgaben zu diesem Projekt" aria-label="Lernpfad" title="Lernpfad">${icon("lernpfad")}</button>
                    <button role="tab" data-side="output" data-tip="Ausgabe: Text und Grafik deines Programms">${icon("output")}<span>Ausgabe</span></button>
                    <button role="tab" data-side="variables" data-tip="Variablen und ihre Werte beim schrittweisen Ausführen">${icon("variables")}<span>Variablen</span></button>
                    <button role="tab" data-side="diagram" data-tip="Diagramm: Klassen und Objekte">${icon("diagram")}<span>Diagramm</span></button>
                    <button role="tab" data-side="problems" data-tip="Achtung: Fehler im Code und Kommentare deiner Lehrkraft">${icon("problems")}<span>Achtung</span><span class="jp-badge" data-ref="sideBadge"></span></button>
                </div>
                <button class="jp-iconbtn jp-layoutbtn" data-ref="sideFullBtn"></button>
                <button class="jp-iconbtn jp-layoutbtn" data-ref="sideLayoutBtn"></button>
                </div>
                <div class="jp-lernpfad" data-ref="lernpfad"></div>
                <div class="jp-output" data-ref="outputHost"></div>
                <div class="jp-variables joeCssFence" data-ref="variables"></div>
                <div class="jp-diagram" data-ref="diagram"></div>
                <div class="jp-problems" data-ref="problems"></div>
            </section>
            <div class="jp-split-handle" data-ref="splitHandle" role="separator" aria-orientation="vertical" aria-label="Breite der Ansicht ändern" data-tip="Ziehen: Breite der Ansicht ändern · Doppeltippen: Standardbreite" hidden><span></span></div>
        </main>

        <nav class="jp-bottomnav" aria-label="Ansicht">
            <button data-view="lernpfad" class="jp-lernpfad-tab" data-tip="Lernpfad: Anleitung und Aufgaben zu diesem Projekt">${icon("lernpfad")}<span>Lernpfad</span></button>
            <button data-view="code" data-tip="Code: der Editor mit deinen Dateien">${icon("code")}<span>Code</span></button>
            <button data-view="output" data-tip="Ausgabe: Text und Grafik deines Programms">${icon("output")}<span>Ausgabe</span></button>
            <button data-view="variables" data-tip="Variablen und ihre Werte beim schrittweisen Ausführen">${icon("variables")}<span>Variablen</span></button>
            <button data-view="diagram" data-tip="Diagramm: Klassen und Objekte">${icon("diagram")}<span>Diagramm</span></button>
            <button data-view="problems" data-tip="Achtung: Fehler im Code und Kommentare deiner Lehrkraft">${icon("problems")}<span>Achtung</span><span class="jp-badge" data-ref="navBadge"></span></button>
        </nav>

        <div class="jp-drawer-backdrop" data-ref="drawerBackdrop"></div>
        <aside class="jp-drawer" data-ref="drawer" aria-label="Menü" inert>
            <div class="jp-drawer-head">
                <div class="jp-brand"><span class="jp-brand-mark">J</span>JPad</div>
                <button class="jp-iconbtn" data-ref="drawerClose" data-tip="Menü schließen" aria-label="Menü schließen">${icon("close")}</button>
            </div>
            <div class="jp-drawer-body">
                <h2>Projekte</h2>
                <div class="jp-menu-actions">
                    <button data-ref="newProjectBtn" data-tip="Neues, leeres Projekt anlegen">${icon("plus")}<span>Neues Projekt</span></button>
                    <button data-ref="openFileBtn" data-tip="Projekt aus einer Datei öffnen (z. B. aus ByCS Drive)">${icon("open")}<span>Projekt aus Datei öffnen</span></button>
                    <button data-ref="jcodeBtn" data-tip="Lernprojekt mit dem kurzen Code öffnen, den deine Lehrkraft dir gibt (z. B. H88HF)">${icon("jcode")}<span>Projekt über JCode öffnen</span></button>
                    <button data-ref="saveFileBtn" data-tip="Projekt als Datei sichern">${icon("save")}<span>Projekt als Datei sichern</span></button>
                </div>
                <div class="jp-menu-actions jp-menu-group">
                    <button data-ref="teacherBtn" hidden data-tip="Lehrkraft: alle Lernpfade und Projekte mit JCode, Link und Öffnen-Knopf">${icon("jcode")}<span>Lehrkraft: alle Lernpfade</span></button>
                    <button data-ref="demoBtn" data-tip="Neues Projekt mit einer frischen Kopie des Demo-Lernpfads: JPad kennenlernen und die Klasse Hund bauen">${icon("lernpfad")}<span>Demo laden</span></button>
                    <button data-ref="lernpfadAddBtn" data-tip="Eine HTML-Seite oder ein ZIP (index.html mit Bildern) als Lernpfad in dieses Projekt einbetten">${icon("lernpfad")}<span>Lernpfad einbetten</span></button>
                    <button data-ref="lernpfadEditBtn" hidden data-tip="Lernpfade mit dem Editor PathFinder bauen oder den Lernpfad dieses Projekts bearbeiten – mit Code-Aufgaben, die JPad selbst prüft">${icon("lernpfad")}<span>Lernpfad-Editor (PathFinder)</span></button>
                    <button data-ref="lernpfadRemoveBtn" data-tip="Den eingebetteten Lernpfad aus diesem Projekt entfernen">${icon("trash")}<span>Lernpfad entfernen</span></button>
                </div>
                <ul class="jp-projectlist jp-menu-group" data-ref="projectList"></ul>

                <h2>Grafik</h2>
                <div class="jp-menu-actions">
                    <button data-ref="userSpritesBtn" data-tip="Eigene Bilder als Sprites zum Projekt hinzufügen">${icon("imagePlus")}<span>Eigene Sprites</span></button>
                    <button data-ref="spritesBtn" data-tip="Alle eingebauten Sprites mit ihren Nummern ansehen">${icon("image")}<span>Sprite Bibliothek</span></button>
                </div>

                <h2>Darstellung</h2>
                <div class="jp-segmented" data-ref="themeSwitch">
                    <button data-theme-choice="light" data-tip="Helle Darstellung">${icon("sun")}<span>Hell</span></button>
                    <button data-theme-choice="dark" data-tip="Dunkle Darstellung">${icon("moon")}<span>Dunkel</span></button>
                    <button data-theme-choice="auto" data-tip="Darstellung wie in der Systemeinstellung des Geräts">${icon("auto")}<span>System</span></button>
                </div>
                <div class="jp-skin-picker" data-ref="skinPicker" role="group" aria-label="Theme">
                    ${SKINS.map(k => `<button data-skin-choice="${k.id}" data-tip="${k.tip}" aria-label="Theme ${k.label}" title="${k.label}" style="--sw-bg:${k.bg};--sw-fg:${k.fg}"><span class="jp-skin-swatch">${icon(k.icon)}</span></button>`).join("")}
                </div>
                <button class="jp-mirror-switch" data-ref="tinySwitch" role="switch" aria-checked="false"
                    data-tip="Tiny: kleine Knöpfe, Reiter, Bausteine und Leisten – mehr Platz für den Code. Gilt für jedes Theme; auf kleinen iPads von Anfang an an">
                    ${icon("tiny")}<span class="jp-mirror-text"><span>Tiny</span><small>Kleine Knöpfe – mehr Platz für den Code</small></span><span class="jp-switch-knob" aria-hidden="true"></span>
                </button>
                <button class="jp-mirror-switch" data-ref="mirrorSwitch" role="switch" aria-checked="false"
                    data-tip="Lefty (für Linkshänder): Bausteine am linken Rand, Code daneben, Lernpfad, Ausgabe und Diagramm rechts">
                    ${icon("mirror")}<span class="jp-mirror-text"><span>Lefty</span><small>Gespiegelt für Bedienung mit links</small></span><span class="jp-switch-knob" aria-hidden="true"></span>
                </button>
                <button class="jp-mirror-switch" data-ref="blockBgSwitch" role="switch" aria-checked="true"
                    data-tip="Farbige Blöcke: Alles zwischen { und } liegt im Editor auf einer eigenen Farbfläche">
                    ${icon("codeBlocks")}<span class="jp-mirror-text"><span>Farbige Blöcke</span><small>Zeigt, was zwischen { und } zusammengehört</small></span><span class="jp-switch-knob" aria-hidden="true"></span>
                </button>
                <div class="jp-setting-row">
                    <span>Schriftgröße</span>
                    <div class="jp-stepper">
                        <button data-ref="fontSmaller" data-tip="Schrift im Editor kleiner" aria-label="Schrift kleiner">A−</button>
                        <span data-ref="fontSizeLabel"></span>
                        <button data-ref="fontBigger" data-tip="Schrift im Editor größer" aria-label="Schrift größer">A+</button>
                    </div>
                </div>

                <h2>Ausführungstempo</h2>
                <div class="jp-segmented jp-speed" data-ref="speedSwitch">
                    ${SPEEDS.map((s, i) => `<button data-speed="${i}" data-tip="Ausführungstempo: ${s.label}"><span>${s.label}</span></button>`).join("")}
                </div>
                <p class="jp-hint">In der Zeitlupe siehst du im Code, welche Zeile gerade ausgeführt wird.</p>

                <h2>Nachschlagen</h2>
                <div class="jp-menu-actions">
                    <button data-ref="colorsBtn" data-tip="Alle Farben der Klasse Color nachschlagen">${icon("palette")}<span>Color Handbuch</span></button>
                    <button data-ref="handbookBtn" data-tip="Klassen und Methoden der Online-IDE nachschlagen">${icon("book")}<span>Class Handbuch</span></button>
                </div>

                <h2>Über JPad</h2>
                <p class="jp-about">JPad ist eine Oberfläche mit Code-Bausteinen zum Antippen für Tablets und Handys auf Basis der
                <a href="https://www.online-ide.de" target="_blank" rel="noopener">Online-IDE</a> von Martin Pabst.
                Compiler und Programmiersprache stammen unverändert aus der Online-IDE.
                Deine Projekte bleiben auf diesem Gerät, bis du sie als Datei sicherst.
                Lizenz: GNU GPL v3 · <a href="https://github.com/alphabrumm/jpad" target="_blank" rel="noopener">Quellcode</a></p>
                <p class="jp-version">Version ${typeof APP_VERSION != "undefined" ? APP_VERSION : ""}</p>
            </div>
        </aside>
        <input type="file" accept=".json,application/json,text/plain" data-ref="fileInput" hidden>
        <input type="file" accept=".html,.htm,.zip,text/html,application/zip" data-ref="lernpfadInput" hidden>
        `);

        this.root.querySelectorAll<HTMLElement>("[data-ref]").forEach(e => this.el[e.dataset.ref!] = e);

        // ----- Kopfzeile -----
        this.el.menuBtn.addEventListener("click", () => this.openDrawer());
        this.el.drawerClose.addEventListener("click", () => this.closeDrawer());
        this.el.drawerBackdrop.addEventListener("click", () => this.closeDrawer());
        this.el.projectBtn.addEventListener("click", () => this.renameProject());
        this.tips.onCheatSheet = () => this.openCheatSheet();
        this.el.bulbBtn.addEventListener("click", () => this.tips.toggleInfo(this.el.bulbBtn));
        this.el.newFileBtn.addEventListener("click", () => this.newFile());
        // JPadBlox: Knopf „Zwischenablage in neue Datei“ entfällt
        this.el.copyAllBtn.addEventListener("click", () => this.copyCode(true));
        this.el.copyFileBtn.addEventListener("click", () => this.copyCode(false));
        this.el.undo.addEventListener("click", () => this.editor.undo());
        this.el.redo.addEventListener("click", () => this.editor.redo());
        this.el.formatBtn.addEventListener("click", () => this.formatCode());
        this.el.saveBtn.addEventListener("click", () => this.exportProject());
        // Themes: Auswahl im Menü unter „Darstellung“
        this.el.skinPicker.querySelectorAll<HTMLElement>("[data-skin-choice]").forEach(b =>
            b.addEventListener("click", () => this.setSkin(<Skin>b.dataset.skinChoice)));
        this.el.collapseBtn.addEventListener("pointerdown", e => e.preventDefault());
        this.el.collapseBtn.addEventListener("click", () => this.setCompact(this.root.dataset.compact != "true"));
        this.setCompact(this.loadCompact());
        this.el.refactorBtn.addEventListener("click", () => this.renameDialog());
        this.el.demoBtn.addEventListener("click", () => this.openDemo());
        this.el.jcodeBtn.addEventListener("click", () => this.openJCode());
        this.el.teacherBtn.hidden = !this.isTeacher;
        this.el.lernpfadEditBtn.hidden = !this.isTeacher;
        this.el.teacherBtn.addEventListener("click", () => { this.closeDrawer(); this.openTeacherList(); });
        this.renderSkinButton();

        // Kopfzeilen-Knöpfe sollen dem Editor den Fokus nicht wegnehmen (sonst klappt die Tastatur zu)
        this.root.querySelectorAll<HTMLElement>(".jp-topbar button.jp-iconbtn:not([data-ref=menuBtn]):not([data-ref=saveBtn])")
            .forEach(b => b.addEventListener("pointerdown", e => e.preventDefault()));

        // Dateireiter: Ein Tipp auf einen anderen Reiter nimmt dem Editor den Fokus nicht weg – die Bildschirm-
        // tastatur bleibt offen. Wischen zum Scrollen der Reiterleiste bleibt erhalten (nur ein echter Tipp zählt).
        {
            const tabs = this.el.fileTabs;
            for (const ev of ["pointerdown", "mousedown"]) tabs.addEventListener(ev, e => {
                if ((<HTMLElement>e.target).closest(".jp-filetab")) e.preventDefault();
            });
            let tap: { b: HTMLElement, x: number, y: number, moved: boolean } | null = null;
            tabs.addEventListener("touchstart", e => {
                const b = (<HTMLElement>e.target).closest<HTMLElement>(".jp-filetab");
                tap = b && e.touches.length == 1 ? { b, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false } : null;
            }, { passive: true });
            tabs.addEventListener("touchmove", e => {
                const t = e.touches[0];
                if (tap && t && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10) tap.moved = true;
            }, { passive: true });
            tabs.addEventListener("touchend", e => {
                const t = tap; tap = null;
                if (!t || t.moved) return;
                e.preventDefault();   // keine nachgereichten Maus-Ereignisse, kein Fokuswechsel
                t.b.click();
            }, { passive: false });
        }

        // ----- Ansichten -----
        this.root.querySelectorAll<HTMLElement>(".jp-bottomnav [data-view]").forEach(b => {
            b.addEventListener("click", () => { this.setView(<View>b.dataset.view); if (b.dataset.view == "problems") this.commentsShown(); });
            // Fokus im Editor lassen (sonst klappt die Bildschirmtastatur beim Ansichtswechsel zu)
            for (const ev of ["pointerdown", "mousedown"]) b.addEventListener(ev, e => e.preventDefault());
            b.addEventListener("touchend", e => { e.preventDefault(); b.click(); }, { passive: false });
        });
        this.root.querySelectorAll<HTMLElement>(".jp-side-switch [data-side]").forEach(b =>
            b.addEventListener("click", () => { this.setSideView(<any>b.dataset.side); if (b.dataset.side == "problems") this.commentsShown(); }));

        // ----- Menü -----
        this.el.newProjectBtn.addEventListener("click", () => this.newProject());
        this.el.openFileBtn.addEventListener("click", () => { (<HTMLInputElement>this.el.fileInput).value = ""; this.el.fileInput.click(); });
        this.el.fileInput.addEventListener("change", () => {
            const f = (<HTMLInputElement>this.el.fileInput).files?.[0];
            if (f) this.importProject(f);
        });
        this.el.lernpfadAddBtn.addEventListener("click", () => { (<HTMLInputElement>this.el.lernpfadInput).value = ""; this.el.lernpfadInput.click(); });
        this.el.lernpfadInput.addEventListener("change", () => {
            const f = (<HTMLInputElement>this.el.lernpfadInput).files?.[0];
            if (f) this.embedLernpfad(f);
        });
        this.el.lernpfadRemoveBtn.addEventListener("click", () => this.removeLernpfad());
        this.el.lernpfadEditBtn.addEventListener("click", () => { this.closeDrawer(); this.toggleLernpfadEditor(); });
        this.el.handbookBtn.addEventListener("click", async () => {
            this.closeDrawer();
            const { openHandbook } = await this.chunk(() => import("./Handbook.js"));
            openHandbook(this.root);
        });
        this.el.colorsBtn.addEventListener("click", async () => {
            this.closeDrawer();
            const { openColorBook } = await this.chunk(() => import("./ColorBook.js"));
            openColorBook(this.root, (t, i) => this.toast(t, i));
        });
        this.el.userSpritesBtn.addEventListener("click", async () => {
            this.closeDrawer();
            const { openUserSprites } = await this.chunk(() => import("./UserSprites.js"));
            openUserSprites(this.root, {
                dialogs: this.dialogs,
                toast: (t, i) => this.toast(t, i),
                load: () => this.store.readSpritesheet(this.project.id),
                save: async (zip) => {
                    await this.store.writeSpritesheet(this.project.id, zip);
                    await this.applyUserSprites(zip);
                    this.markModified();
                }
            });
        });
        this.el.spritesBtn.addEventListener("click", async () => {
            this.closeDrawer();
            const { openSpriteLibrary } = await this.chunk(() => import("./SpriteLibraryView.js"));
            openSpriteLibrary(this.root, (t, i) => this.toast(t, i));
        });
        this.el.saveFileBtn.addEventListener("click", () => { this.closeDrawer(); this.exportProject(); });

        this.el.themeSwitch.querySelectorAll<HTMLElement>("[data-theme-choice]").forEach(b =>
            b.addEventListener("click", () => this.setThemeChoice(<ThemeChoice>b.dataset.themeChoice)));
        this.el.mirrorSwitch.addEventListener("click", () => this.setMirror(!this.mirrored()));
        this.el.blockBgSwitch.addEventListener("click", () => this.setBlockBg(!this.blockBg()));
        this.el.tinySwitch.addEventListener("click", () => this.setTiny(!this.tiny()));
        this.applyTiny();
        this.setBlockBg(this.blockBg());
        this.root.dataset.mirror = String(this.mirrored());
        this.el.fontSmaller.addEventListener("click", () => this.changeFontSize(-1));
        this.el.fontBigger.addEventListener("click", () => this.changeFontSize(+1));
        this.el.speedSwitch.querySelectorAll<HTMLElement>("[data-speed]").forEach(b =>
            b.addEventListener("click", () => this.setSpeedIndex(parseInt(b.dataset.speed!))));
        this.renderSettings();

        this.watchWindowControls();

        // Breites Layout (iPad quer, Laptop) oder Reiter-Layout (Handy, iPad hoch)
        const mq = matchMedia("(min-width: 900px) and (min-aspect-ratio: 1/1)");
        /*
         * JPadBlox: drei Spalten (Bausteine | Editor | Ansicht rechts).
         *
         * Bausteinleiste: Knopf wechselt nur zwischen schmal (12,5 %) und breit (25 %).
         * Editor: „Vergrößern“ blendet die Ansicht rechts aus, der Editor nimmt ihren Platz ein (die Ansicht vorher
         *   wird gemerkt). Dann stehen dort zwei Knöpfe: „Volle Breite“ (Editor über das ganze Fenster, Ausgabe usw.
         *   als Reiter unten) und „Verkleinern“ (zurück zur gemerkten Ansicht).
         * Ansicht rechts: „Vergrößern“ macht sie so breit wie den Editor, die Bausteine schmal, der Editor bekommt
         *   den Rest (die Ansicht vorher wird gemerkt). Dann zwei Knöpfe: „Volle Breite“ (Ansicht rechts über das
         *   ganze Fenster) und „Verkleinern“ (zurück zur gemerkten Ansicht).
         *   Tippt man dabei auf „Vergrößern“ der Bausteine, wird die Ansicht rechts wieder schmal.
         */
        const setBtn = (btn: HTMLElement, iconName: string, label: string, show = true) => {
            btn.innerHTML = icon(iconName);
            btn.setAttribute("aria-label", label);
            btn.title = label;
            btn.dataset.tip = label;
            btn.hidden = !show;
        };
        const applyLayout = () => {
            const stored = this.getViewState();
            // JPadBlox: Die ganz breite Bausteinleiste ist abgeschaltet (Code bleibt, siehe BLOCKS_WIDE_ENABLED)
            const v: ViewState = { ...stored, blocksWide: BLOCKS_WIDE_ENABLED && stored.blocksWide };
            // Früher „Ansicht vergrößert“: die Breite stellt jetzt der Griff ein
            if (v.mode == "infoWide") v.mode = "normal";
            const m = v.mode;
            const cols =
                m == "editorFull" ? "full" :
                m == "editorWide" ? (v.blocksWide ? "edit-w" : "edit-n") :
                m == "infoFull" ? "infofull" :
                v.blocksWide ? "blocks" : "default";
            this.root.dataset.wide = String(mq.matches);
            this.root.dataset.cols = cols;
            this.root.dataset.bwide = String(v.blocksWide);
            // JPadBlox: ganz schmale Bausteinleiste (nur Kurzzeichen)
            this.root.dataset.btiny = String(this.blocksTiny() && this.root.dataset.bwide != "true");
            this.root.dataset.layout = mq.matches && m != "editorFull" ? "split" : "tabs";

            setBtn(this.el.blocksLayoutBtn, v.blocksWide ? "shrink" : "expand",
                v.blocksWide ? "Bausteinleiste ganz schmal anzeigen (nur Symbole)" : "Bausteinleiste breit anzeigen");

            this.el.mirrorSwitch.setAttribute("aria-checked", String(!this.mirrored()));
            const sideWord = this.mirrored() ? "links" : "rechts";
            const editorOpen = m == "editorWide" || m == "editorFull";
            setBtn(this.el.layoutBtn, editorOpen ? "shrink" : "expand",
                editorOpen ? "Verkleinern: zurück zur Ansicht von vorher" : `Editor vergrößern (Ansicht ${sideWord} ausblenden)`);
            setBtn(this.el.editorFullBtn, "fit", "Editor auf volle Fensterbreite", m == "editorWide");

            // Ansicht: Breite per Griff; ein Knopf für volle Fensterbreite, dort einer zum Verkleinern
            setBtn(this.el.sideLayoutBtn, "shrink", "Verkleinern: zurück zur Ansicht von vorher", m == "infoFull");
            setBtn(this.el.sideFullBtn, "expand", `Ansicht ${sideWord} auf volle Fensterbreite`, m != "infoFull");
            this.applySideWidth();

            this.setView(this.view);
            this.alignBulbSoon();
        };
        mq.addEventListener("change", applyLayout);
        const layoutButton = (btn: HTMLElement, change: (v: ViewState) => ViewState) => {
            btn.addEventListener("pointerdown", e => e.preventDefault()); // Tastatur offen lassen
            btn.addEventListener("click", () => { this.setViewState(change(this.getViewState())); applyLayout(); });
        };
        const DEFAULT: ViewState = { mode: "normal", blocksWide: false };
        // Bei doppelt breiter Ansicht rechts: Bausteine breit, Ansicht rechts wieder schmal
        // Bausteinleiste: normal → breit → ganz schmal (nur Symbole); der gelbe Pfeil oben führt zurück zu normal
        layoutButton(this.el.blocksLayoutBtn, v => {
            if (v.mode == "infoWide") { this.setBlocksTiny(false); return { mode: "normal", blocksWide: true }; }
            if (v.blocksWide) { this.setBlocksTiny(true); return { ...v, blocksWide: false }; }
            this.setBlocksTiny(false);
            return { ...v, blocksWide: true };
        });
        layoutButton(this.el.blocksRestoreBtn, v => { this.setBlocksTiny(false); return { ...v, blocksWide: false }; });
        // Gelber Pfeil im Kopf „Bausteine“: Leiste zuklappen (nur Symbole)
        layoutButton(this.el.blocksFoldBtn, v => { this.setBlocksTiny(true); return { ...v, blocksWide: false }; });
        layoutButton(this.el.layoutBtn, v => {
            if (v.mode == "editorWide" || v.mode == "editorFull") return v.before ?? DEFAULT;
            return { mode: "editorWide", blocksWide: v.blocksWide, before: { mode: v.mode, blocksWide: v.blocksWide } };
        });
        layoutButton(this.el.editorFullBtn, v => ({ ...v, mode: "editorFull" }));
        layoutButton(this.el.sideLayoutBtn, v => v.before ?? DEFAULT);
        layoutButton(this.el.sideFullBtn, v => ({ mode: "infoFull", blocksWide: false,
            before: { mode: v.mode == "infoWide" ? "normal" : v.mode, blocksWide: v.blocksWide } }));
        this.applyLayout = applyLayout;
        applyLayout();

        this.wireSplitHandle();

        // Glühbirne im Querformat bündig über dem Code-Editor ausrichten
        const ro = new ResizeObserver(() => { this.alignBulbSoon(); this.placeSplitHandleSoon(); });
        ro.observe(this.root.querySelector(".jp-pane-side")!);
        ro.observe(this.root.querySelector(".jp-pane-code")!);
        ro.observe(this.root.querySelector(".jp-topbar")!);
        ro.observe(this.el.runTools);
    }

    private bulbFrame = 0;
    alignBulbSoon() {
        cancelAnimationFrame(this.bulbFrame);
        this.bulbFrame = requestAnimationFrame(() => this.alignBulb());
    }

    /**
     * Querformat (Code und Ausgabe nebeneinander): Die Bearbeiten-Knöpfe (Kopieren, Rückgängig,
     * Wiederholen, Formatieren, Sichern) stehen rechtsbündig über dem Code-Editor, der Trennstrich rechts
     * daneben genau mittig in der Lücke zur rechten Ansicht, die Glühbirne linksbündig über der rechten Ansicht.
     * Die Ausführen-Knöpfe bleiben am rechten Rand.
     * Sonst (oder wenn der Platz nicht reicht) reihen sie sich einfach links neben der Glühbirne ein.
     */
    /** Breite der Kopfzeile bei der letzten Ausrichtung im aufgeklappten Zustand */
    private alignedBarWidth = "";
    private alignBulb() {
        const g = this.el.bulbGroup, bar = g.parentElement!;
        // Zugeklappt: Die Striche bleiben genau dort, wo die Knöpfe aufgeklappt standen
        // (die Bereiche darunter werden zugeklappt breiter, die Knöpfe sollen aber nicht wandern)
        const key = [bar.clientWidth, this.el.runTools.offsetWidth, this.el.projectBtn.offsetWidth, this.el.jcodeBadge.offsetWidth].join(",");
        if (this.root.dataset.compact == "true") {
            if (this.alignedBarWidth == key) return;
            // Noch keine Werte für diese Breite: kurz aufgeklappt vermessen (ohne sichtbares Zwischenbild)
            this.root.dataset.compact = "false";
            try { this.alignBulb(); } finally { this.root.dataset.compact = "true"; }
            return;
        }
        this.alignedBarWidth = key;
        const sep = g.querySelector<HTMLElement>(".jp-topbar-sep")!;
        const fold = this.el.foldGroup;
        const reset = () => {
            g.classList.remove("is-aligned");
            g.style.left = "";
            sep.style.marginLeft = sep.style.marginRight = "";
            this.el.bulbBtn.style.marginLeft = "";
            fold.classList.remove("is-aligned");
            fold.style.left = "";
        };
        reset();
        // Zuklapp-Knopf genau mittig zwischen Glühbirne und den Ausführen-Knöpfen
        const centerFold = () => {
            const bulb = this.el.bulbBtn.getBoundingClientRect(), skin = this.el.runTools.getBoundingClientRect();
            if (bulb.width == 0 || skin.width == 0 || skin.left - bulb.right < 2 * fold.offsetWidth + 20) return; // sonst bleibt er einfach eingereiht
            const br = bar.getBoundingClientRect();
            fold.classList.add("is-aligned");
            fold.style.left = ((bulb.right + skin.left) / 2 - fold.offsetWidth / 2 - br.left) + "px";
        };
        // Rechtshänder-Layout: Code steht rechts, die Bearbeiten-Knöpfe reihen sich einfach ein
        if (this.root.dataset.mirror == "true") { centerFold(); return; }
        if (this.root.dataset.layout != "split" || getComputedStyle(g).display == "none") { centerFold(); return; }
        const codeEl = this.root.querySelector(".jp-pane-code"), sideEl = this.root.querySelector(".jp-pane-side");
        if (!codeEl || !sideEl) { centerFold(); return; }   // Oberfläche noch nicht fertig aufgebaut
        const code = codeEl.getBoundingClientRect();
        const side = sideEl.getBoundingClientRect();
        if (code.width == 0 || side.width == 0) { centerFold(); return; }
        const tools = this.el.editTools.getBoundingClientRect();
        const barRect = bar.getBoundingClientRect();
        const gapMid = (code.right + side.left) / 2;
        sep.style.marginLeft = Math.max(0, gapMid - code.right - 0.5) + "px";
        sep.style.marginRight = "0px";
        this.el.bulbBtn.style.marginLeft = Math.max(0, side.left - gapMid - 0.5) + "px";
        g.classList.add("is-aligned");
        g.style.left = (code.right - tools.width - barRect.left) + "px";
        // Überschneidet sich die Gruppe mit dem Projektnamen oder den Knöpfen rechts davon: normal einreihen
        const gr = g.getBoundingClientRect();
        const proj = this.el.projectBtn.getBoundingClientRect();
        // Im Lehrkraft-Modus steht rechts neben dem Projektnamen noch der JCode
        const badge = this.el.jcodeBadge.hidden ? null : this.el.jcodeBadge.getBoundingClientRect();
        const leftEnd = Math.max(proj.right, badge ? badge.right : 0);
        const run = this.el.runTools.getBoundingClientRect();
        if (gr.left < leftEnd + 8 || gr.right > run.left - 4) reset();
        centerFold();
    }

    /**
     * iPadOS 26 blendet bei Apps im Fenstermodus die Fenster-Steuerelemente („Ampel“) oben links
     * über den Inhalt. Web-Apps erfahren davon nichts (safe-area-inset bleibt 0). Deshalb machen
     * wir oben links Platz, wenn JPad als Home-Bildschirm-App in einem Fenster läuft, das kleiner
     * als der Bildschirm ist.
     */
    private watchWindowControls() {
        const isIPad = navigator.maxTouchPoints > 1 && /iPad|Macintosh/.test(navigator.userAgent);
        const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
        const update = () => {
            // Vollbild = Fenstergröße entspricht dem Bildschirm (in einer der beiden Ausrichtungen)
            const big = Math.max(screen.width, screen.height), small = Math.min(screen.width, screen.height);
            const near = (x: number, y: number) => Math.abs(x - y) <= 40;
            const w = window.innerWidth, h = window.innerHeight;
            const fullscreen = (near(w, big) && near(h, small)) || (near(w, small) && near(h, big));
            // Eingebettet (probe/pathfinder) ist der Rahmen immer kleiner als der Bildschirm – dort macht die Leiste darüber Platz
            const isWindowed = !fullscreen && window.self === window.top;
            document.documentElement.classList.toggle("ipad-window-controls", isIPad && standalone && isWindowed);
        };
        update();
        window.addEventListener("resize", update);
    }

    // =====================================================================
    // Verbindung zur IDE-Logik
    // =====================================================================

    private wireMain() {
        this.main.onActiveFileChanged = (file) => {
            this.editor.showFile(file);
            this.renderFileTabs();
            this.updateProgramPointer();
        };
        this.main.onShowPosition = (file, position, setCursor) => {
            if (this.editor.getFile() != file) this.main.setFileActive(file);
            this.editor.revealLine(position.lineNumber, position.column, setCursor);
        };
        this.main.onCompiled = () => this.onCompiled();
        this.main.onFilesChanged = () => this.renderFileTabs();

        // Fehlermarkierungen werden erst NACH dem Kompilieren gesetzt. Deshalb auch die
        // Fehleranzahl in den Dateireitern hier aktualisieren (nicht nur bei „kompiliert“),
        // sonst zeigen die Reiter den Stand des vorherigen Durchlaufs.
        let markerTimer: any;
        monaco.editor.onDidChangeMarkers(() => {
            this.editor.updateDiagnostics();
            clearTimeout(markerTimer);
            markerTimer = setTimeout(() => {
                this.renderProblems();
                this.renderFileTabs();
            }, 30);
        });

        // Programmzeiger und Exception-Markierung aus dem (unsichtbaren) Monaco-Editor übernehmen
        this.main.getMainEditor().onDidChangeModelDecorations(() => this.updateProgramPointer());
    }

    /** Die Variablenanzeige (Debugger) der Online-IDE in die Fläche „Variablen“ umziehen. */
    private setupVariablesView() {
        const host = this.el.variables;
        new ThemeManager(<HTMLDivElement>host).switchTheme(this.effectiveTheme());
        const dbg = this.main.$debuggerDiv?.[0];
        const alt = this.main.$alternativeDebuggerDiv?.[0];
        if (alt) {
            alt.innerHTML = `<div class="jp-empty">${icon("variables")}
                <p>Hier siehst du die Variablen und ihre Werte, während dein Programm Schritt für Schritt läuft.</p>
                <p class="jp-hint">Tippe oben auf „Schritt“. Jeder weitere Tipp führt die nächste Zeile aus;
                die aktuelle Zeile ist im Code gelb markiert.</p></div>`;
            host.appendChild(alt);
        }
        if (dbg) host.appendChild(dbg);
    }

    private updateProgramPointer() {
        const model = this.main.getMainEditor().getModel();
        if (!model || !this.editor || model != this.editor.getFile()?.getMonacoModel()) {
            this.editor?.setLineMarks([]);
            return;
        }
        const marks: { line: number, kind: "pointer" | "exception" }[] = [];
        const breakpoints: { line: number, active: boolean }[] = [];
        for (const d of model.getAllDecorations()) {
            const cls = d.options.className || "";
            const margin = d.options.marginClassName || "";
            if (cls.indexOf("jo_revealProgramPointer") >= 0) marks.push({ line: d.range.startLineNumber, kind: "pointer" });
            else if (cls.indexOf("jo_revealExceptionPosition") >= 0) marks.push({ line: d.range.startLineNumber, kind: "exception" });
            if (margin == "jo_margin_breakpoint" || margin == "jo_margin_breakpoint_inactive") {
                breakpoints.push({ line: d.range.startLineNumber, active: margin == "jo_margin_breakpoint" });
            }
        }
        this.editor.setLineMarks(marks);
        this.editor.setBreakpoints(breakpoints);
        this.refreshCommentMarks();
    }

    // ----- Kommentare der Lehrkraft (Probe, Modul Unterricht) -----

    /** Zeile eines Kommentars in der aktuellen Fassung: gleicher Zeilentext in der Nähe, sonst die gespeicherte Zeile */
    private commentLine(c: { line: number, snip?: string }, lines: string[]) {
        const s = (c.snip || "").trim();
        if (s) {
            if ((lines[c.line - 1] || "").trim() == s) return c.line;
            for (let d = 1; d < lines.length; d++) {
                if ((lines[c.line - 1 - d] || "").trim() == s) return c.line - d;
                if ((lines[c.line - 1 + d] || "").trim() == s) return c.line + d;
            }
        }
        return Math.min(Math.max(1, c.line), Math.max(1, lines.length));
    }
    private commentsOfActive() {
        const f = this.editor?.getFile(); if (!f || !this.pfComments.length) return [];
        const name = f.name.replace(/\.java$/, "").toLowerCase(), lines = this.editor.getLines();
        return this.pfComments.filter(c => c.file.toLowerCase() == name).map(c => ({ c, line: this.commentLine(c, lines) }));
    }
    /** Gelesene Kommentare (je Einheit im Gerät gemerkt): kein blinkender Punkt mehr, in „Achtung“ bleiben sie stehen */
    private seenKey() { return "jpad.kommentar.gelesen." + (this.pfTask ?? ""); }
    private seenComments(): Set<string> {
        try { return new Set(JSON.parse(localStorage.getItem(this.seenKey()) || "[]")); } catch (e) { return new Set(); }
    }
    private markCommentsSeen(ids: string[]) {
        const s = this.seenComments(); let ch = false;
        for (const id of ids) if (id && !s.has(id)) { s.add(id); ch = true; }
        if (!ch) return;
        // nur noch vorhandene Kommentare merken
        const keep = [...s].filter(id => this.pfComments.some(c => c.id == id));
        try { localStorage.setItem(this.seenKey(), JSON.stringify(keep)); } catch (e) { }
        this.refreshCommentMarks();
        this.renderProblems();
    }
    /** „Achtung“ von Hand geöffnet: Die Kommentare stehen dort ganz oben – damit sind sie gelesen */
    private commentsShown() { if (this.pfComments.length && !this.pfObserve) this.markCommentsSeen(this.pfComments.map(c => c.id)); }
    private refreshCommentMarks() {
        if (!this.editor) return;
        const seen = this.seenComments();
        this.editor.setCommentLines(this.commentsOfActive().filter(x => !seen.has(x.c.id)).map(x => x.line));
    }
    private showCommentsAt(line: number) {
        const hits = this.commentsOfActive().filter(x => x.line == line);
        if (!hits.length) return;
        if (!this.pfObserve) this.markCommentsSeen(hits.map(x => x.c.id));   // angezeigt → Punkt verschwindet
        this.dialogs.sheet("Kommentar deiner Lehrkraft", hits.map(x => `<p class="jp-cmt-text">${escapeHtml(x.c.text).replace(/\n/g, "<br>")}</p>`).join(""));
    }
    private setComments(list: any) {
        const before = new Set(this.pfComments.map(c => c.id));
        this.pfComments = (Array.isArray(list) ? list : []).slice(0, 100).map((c: any) => ({
            id: String(c?.id ?? ""), file: String(c?.file ?? "Hauptprogramm").replace(/\.java$/i, ""), line: Math.max(1, +c?.line || 1),
            text: String(c?.text ?? "").slice(0, 2000), snip: typeof c?.snip == "string" ? c.snip.slice(0, 300) : undefined
        })).filter(c => c.text.trim());
        this.refreshCommentMarks();
        this.renderProblems();
        if (!this.pfObserve && this.pfComments.some(c => !before.has(c.id))) this.toast("Neuer Kommentar deiner Lehrkraft – grüner Punkt am Rand bzw. unter „Achtung“.", "info", 5000);
    }

    /**
     * Haltepunkte verwaltet der BreakpointManager der Online-IDE (als Markierungen im Monaco-Modell).
     * Läuft das Programm bis zu einer solchen Zeile, hält der Interpreter vor ihr an – wie beim
     * schrittweisen Ausführen.
     */
    toggleBreakpoint(line: number) {
        const bm = this.main.getInterpreter().breakpointManager;
        if (!bm) return;
        const file = this.editor.getFile();
        if (file && this.main.getActiveFile() != file) this.main.setFileActive(file);
        bm.toggleBreakpoint(line);
        this.updateProgramPointer();
        const isSet = this.hasBreakpointAt(line);
        this.toast(isSet ? `Haltepunkt in Zeile ${line} gesetzt. Das Programm hält vor dieser Zeile an.` : `Haltepunkt in Zeile ${line} entfernt.`, "breakpoint");
    }

    private hasBreakpointAt(line: number): boolean {
        const model = this.main.getMainEditor().getModel();
        return !!model?.getAllDecorations().some(d => (d.options.marginClassName || "").startsWith("jo_margin_breakpoint") && d.range.startLineNumber == line);
    }

    private onCompiled() {
        this.diagram?.onCompiled();
        this.renderProblems();
        this.renderFileTabs();
    }

    private wireRunButtons() {
        // Muss vor registerButton stehen, damit der Zustand vor dem Start geprüft wird.
        // Beim Start auf schmalen Bildschirmen zur Ausgabe wechseln
        this.el.runBtn.addEventListener("pointerdown", () => {
            if (!this.el.runBtn.classList.contains("jo_active")) {
                if (this.errorCount > 0) {
                    this.toast("Das Programm enthält noch Fehler.", "problems");
                    this.setView("problems");
                }
                return;
            }
            this.main.flush();
            if (this.root.dataset.layout == "tabs") this.setView("output");
            else this.setSideView("output");
        });

        // Einzelschritt: bewusst KEIN Wechsel zur Code-Ansicht – in der Reiter-Ansicht (iPad hoch, iPhone)
        // soll man Schritt für Schritt Variablen, Diagramm oder Ausgabe verfolgen können
        this.el.stepInto.addEventListener("pointerdown", () => {
            if (!this.el.stepInto.classList.contains("jo_active")) {
                if (this.errorCount > 0) {
                    this.toast("Das Programm enthält noch Fehler.", "problems");
                    this.setView("problems");
                }
                return;
            }
            this.main.flush();
            if (this.root.dataset.layout != "tabs" && this.sideView == "problems") this.setSideView("variables");
        });

        const am = this.main.getActionManager();
        const reg = (id: string, el: HTMLElement) => am.registerButton(id, jQuery(el));
        reg("interpreter.start", this.el.runBtn);
        reg("interpreter.pause", this.el.pauseBtn);
        reg("interpreter.stop", this.el.stopBtn);
        reg("interpreter.stepOver", this.el.stepOver);
        reg("interpreter.stepInto", this.el.stepInto);
        reg("interpreter.stepOut", this.el.stepOut);
        // Aktuellen Zustand übernehmen (die Online-IDE setzt ihn nur bei Änderungen)
        for (const id of ["interpreter.start", "interpreter.pause", "interpreter.stop", "interpreter.stepOver", "interpreter.stepInto", "interpreter.stepOut"]) {
            am.setActive(id, am.isActive(id));
        }
        // Pause-Knopf wird von der Online-IDE ein- und ausgeblendet; anfangs aus
        jQuery(this.el.pauseBtn).hide();

        this.main.getInterpreter().eventManager.on("stateChanged", (old: SchedulerState, state: SchedulerState) => {
            this.root.dataset.runstate = SchedulerState[state];
            // An einem Haltepunkt angehalten: bewusst kein Wechsel zur Code-Ansicht (s. o.)
            void old;
        });
        this.root.dataset.runstate = "stopped";
    }

    // =====================================================================
    // Ansichten
    // =====================================================================

    setView(view: View) {
        this.view = view;
        if (view != "code") this.sideView = view;
        this.root.dataset.view = view;
        this.root.dataset.side = this.sideView;
        const diagramVisible = this.sideView == "diagram" &&
            (this.root.dataset.layout == "split" ? !/^edit-/.test(this.root.dataset.cols ?? "") : view == "diagram");
        this.diagram?.setVisible(diagramVisible);
        this.root.querySelectorAll<HTMLElement>(".jp-bottomnav [data-view]").forEach(b =>
            b.setAttribute("aria-current", String(b.dataset.view == view)));
        this.root.querySelectorAll<HTMLElement>(".jp-side-switch [data-side]").forEach(b =>
            b.setAttribute("aria-selected", String(b.dataset.side == this.sideView)));
        /*
         * JPadBlox: Reiter-Layout (iPad hochkant) mit offener Bildschirmtastatur: Beim Wechsel zu Lernpfad, Ausgabe …
         * bleibt die Tastatur offen. Dafür behält der (unsichtbar „geparkte“) Editor den Fokus und nimmt solange
         * keine Eingaben an. Zurück im Code geht es an derselben Stelle weiter.
         */
        const hold = view != "code" && this.root.dataset.layout == "tabs" && !!this.editor?.view.hasFocus
            && document.documentElement.classList.contains("keyboard-open");
        if (hold) {
            this.root.dataset.kbhold = "true";
            this.editor.setParked(true);
        } else if (view == "code" && this.root.dataset.kbhold == "true") {
            this.unparkEditor();
        } else if (view != "code") {
            this.unparkEditor();
            this.editor?.view.contentDOM.blur();
        }
        // Grafikbereich der Online-IDE über Größenänderung informieren
        setTimeout(() => jQuery('.jo_graphics').trigger('sizeChanged'), 50);
    }

    private unparkEditor() {
        delete this.root.dataset.kbhold;
        this.editor?.setParked(false);
    }

    setSideView(side: SideView) {
        this.sideView = side;
        if (this.root.dataset.layout == "tabs") this.setView(side);
        else this.setView(this.view == "code" ? "code" : side);
    }

    // =====================================================================
    // Dateien
    // =====================================================================

    private errorsOf(file: GUIFile): monaco.editor.IMarker[] {
        const model = file.getMonacoModel();
        if (!model) return [];
        return monaco.editor.getModelMarkers({ resource: model.uri }).filter(m => m.severity >= monaco.MarkerSeverity.Error && !isHelperMarker(m));
    }

    renderFileTabs() {
        const container = this.el.fileTabs;
        if (!this.main) return;
        const active = this.main.getActiveFile();
        container.innerHTML = "";
        for (const file of this.main.getFiles()) {
            const errors = this.errorsOf(file).length;
            const b = document.createElement("button");
            const fileName = file.name.replace(/\.java$/, "");
            b.dataset.tip = file == active ? `Datei „${fileName}“ – antippen für Umbenennen, Formatieren, Löschen` : `Datei „${fileName}“ öffnen`;
            b.className = "jp-filetab" + (file == active ? " is-active" : "") + (errors > 0 ? " has-errors" : "");
            b.innerHTML = `<span class="jp-filetab-name">${escapeHtml(file.name.replace(/\.java$/, ""))}</span>`
                + (errors > 0 ? `<span class="jp-badge">${errors}</span>` : "")
                + (file == active ? `<span class="jp-filetab-more" aria-label="Datei-Aktionen">${icon("more")}</span>` : "");
            b.addEventListener("click", () => {
                if (file == this.main.getActiveFile()) { this.fileActions(file); return; }
                const hadFocus = this.editor?.view.hasFocus;
                this.main.setFileActive(file);
                // Tastatur offen lassen: Fokus nach dem Dateiwechsel im Editor behalten
                if (hadFocus && !this.editor.view.hasFocus) this.editor.view.focus();
            });
            container.appendChild(b);
        }
        container.querySelector(".is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    private validateClassName(name: string, except?: GUIFile): string | null {
        if (!/^[A-Za-zÄÖÜäöü_][A-Za-z0-9ÄÖÜäöüß_]*$/.test(name)) {
            return "Ein Dateiname beginnt mit einem Buchstaben und enthält nur Buchstaben, Ziffern und _ (keine Leerzeichen).";
        }
        if (this.main.getFiles().some(f => f != except && f.name.toLowerCase() == (name + ".java").toLowerCase())) {
            return `Es gibt schon eine Datei „${name}“.`;
        }
        return null;
    }

    /** Legt eine neue Datei mit dem Text aus der Zwischenablage an. */
    async pasteAsNewFile() {
        const ok = await this.dialogs.confirm({
            title: "Kopierten Text der Zwischenablage in neue Datei einsetzen?",
            text: "JPad legt eine neue Datei an und setzt dort den Text ein, der gerade in der Zwischenablage liegt.",
            confirm: "Einsetzen"
        });
        if (!ok) return;
        let text: string | null = null;
        try {
            text = await navigator.clipboard.readText();
        } catch (e) {
            // Browser erlaubt kein direktes Lesen: Text von Hand in ein Feld einsetzen lassen
            text = await this.dialogs.pasteArea({
                title: "Text hier einsetzen",
                text: "JPad darf die Zwischenablage nicht direkt lesen. Halte den Finger in das Feld und wähle „Einsetzen“.",
                confirm: "Einsetzen"
            });
        }
        if (text == null) return;
        text = text.replace(/\r\n?/g, "\n");
        if (text.trim().length == 0) {
            this.toast("Die Zwischenablage ist leer. Kopiere zuerst Code, zum Beispiel aus einem Lernkurs.", "info", 5000);
            return;
        }
        const name = this.nameForPastedCode(text);
        const file = this.main.createFile(name + ".java", text.endsWith("\n") ? text : text + "\n");
        this.main.setFileActive(file);
        this.setView("code");
        this.toast(`Neue Datei „${name}“ mit dem Text aus der Zwischenablage angelegt.`, "pastePlus", 4000);
    }

    /** Name der neuen Datei: erste Klasse im eingefügten Text, sonst „Eingefuegt“; bei Bedarf mit Nummer. */
    private nameForPastedCode(text: string): string {
        const m = text.match(/\b(?:class|interface|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/);
        const base = m ? m[1] : "Eingefuegt";
        if (!this.validateClassName(base)) return base;
        let i = 2;
        while (this.validateClassName(base + i)) i++;
        return base + i;
    }

    /** Neue, leere Datei (ohne Klassengerüst). */
    async newFile() {
        const name = await this.dialogs.prompt({
            title: "Neue Datei",
            label: "Wie soll Deine Datei heißen?",
            placeholder: "z. B. Auto",
            confirm: "Anlegen",
            validate: (v) => this.validateClassName(v.trim()),
            capitalize: true
        });
        if (!name) return;
        const n = name.trim();
        const file = this.main.createFile(n + ".java", "");
        this.main.setFileActive(file);
        this.setView("code");
        setTimeout(() => { this.editor.revealLine(1, 1, true); this.editor.focus(); }, 50);
    }

    async fileActions(file: GUIFile) {
        const base = file.name.replace(/\.java$/, "");
        const choice = await this.dialogs.actions(base, [
            { id: "rename", label: "Umbenennen", icon: "edit" },
            { id: "format", label: "Code formatieren", icon: "format" },
            { id: "delete", label: "Löschen", icon: "trash", danger: true, disabled: this.main.getFiles().length <= 1 },
        ]);
        if (choice == "rename") {
            const newName = await this.dialogs.prompt({
                title: "Datei umbenennen", label: "Neuer Name", value: base, confirm: "Umbenennen",
                validate: (v) => this.validateClassName(v.trim(), file), capitalize: true
            });
            if (newName && newName.trim() != base) {
                this.main.renameFile(file, newName.trim() + ".java");
                this.toast(`Umbenannt in „${newName.trim()}“. Denk daran, auch den Klassennamen im Code anzupassen.`);
            }
        } else if (choice == "format") {
            this.formatCode();
        } else if (choice == "delete") {
            const ok = await this.dialogs.confirm({
                title: `„${base}“ löschen?`,
                text: "Die Datei wird aus diesem Projekt entfernt. Das lässt sich nicht rückgängig machen.",
                confirm: "Löschen", danger: true
            });
            if (ok) {
                this.editor.forgetFile(file);
                this.main.deleteFile(file);
                this.markModified();
            }
        }
    }

    /**
     * JPadBlox: Konstruktoren eines Datentyps für den Variablen-Baustein. Eigene Klassen: die im Quelltext
     * notierten; hat die Klasse keinen, nur der Standardkonstruktor. Klassenbibliothek: alle nicht privaten.
     */
    constructorsOf(typeName: string): { params: { type: string, name: string }[] }[] {
        const result: { params: { type: string, name: string }[] }[] = [];
        try {
            const compiler: any = this.main.getCompiler();
            const t: any = compiler?.moduleManager?.typestore?.getType(typeName) ?? compiler?.getType?.(typeName);
            const own = t?.module?.file instanceof GUIFile;
            for (const m of t?.getOwnMethods?.() ?? []) {
                if (!m.isConstructor || m.visibility == TokenType.keywordPrivate) continue;
                if (own && !(m.identifierRange?.startLineNumber >= 1)) continue;
                const params = (m.parameters ?? []).map((p: any) => ({ type: String(p.type?.toString?.() ?? p.type?.identifier ?? "?"), name: p.identifier }));
                if (!result.some(r => JSON.stringify(r.params) == JSON.stringify(params))) result.push({ params });
            }
        } catch (e) { console.warn(e); }
        if (result.length == 0) result.push({ params: [] });
        return result;
    }

    /** JPadBlox: Namen aller Klassen, Interfaces und Enums des geöffneten Projekts */
    projectTypes(): string[] {
        const names = new Set<string>();
        for (const file of this.main.getFiles()) {
            const text = file.getMonacoModel()?.getValue() ?? "";
            const re = /\b(?:class|interface|enum)\s+([A-Za-z_\u00C0-\u024F][\w\u00C0-\u024F]*)/g;
            let m: RegExpExecArray | null;
            while ((m = re.exec(text))) names.add(m[1]);
        }
        return [...names].sort((a, b) => a.localeCompare(b, "de"));
    }

    /**
     * JPadBlox: Nach jedem Baustein formatieren. Die Änderungen gehen direkt in den Editor (statt
     * über das Modell), damit Cursor und Platzhalter an ihrer Stelle bleiben.
     */
    async formatAfterBlock() {
        try {
            const r = await this.bridge.formatChanges();
            const view = this.editor.view;
            if (!r || view.state.doc.toString() != r.text) return;   // inzwischen weitergetippt
            // Der Formatierer hängt manchmal Leerzeichen ans Zeilenende (z. B. hinter „;“ am Dateiende) – weglassen
            const changes = r.changes.filter(c => !(c.from == c.to && /^[ \t]+$/.test(c.insert) &&
                (c.to == r.text.length || r.text[c.to] == "\n")));
            if (changes.length) view.dispatch({ changes, userEvent: "input.format" });
        } catch (e) {
            console.warn("JPadBlox: Formatieren nach Baustein fehlgeschlagen", e);
        }
    }

    /** Willkommen beim allerersten Start (danach nie wieder) */
    showWelcome() {
        try { localStorage.setItem("jpadblox.welcomed", "1"); } catch (e) { }
        this.dialogs.welcome();
    }

    /**
     * Menü „Demo-Projekt laden“: öffnet den Demo-Lernpfad (public/demo) wie einen Lernpfad-Link.
     * Gibt es das Demo-Projekt schon, öffnet sich dieses mit dem bisherigen Stand.
     */
    /**
     * iPad im Querformat und die Bildschirmtastatur geht auf (also keine echte Tastatur): einmal pro Sitzung
     * empfehlen, JPad hochkant zu benutzen. „Nicht mehr zeigen“ gilt 4 Wochen.
     */
    private maybeRotateHint() {
        const html = document.documentElement;
        if (!html.classList.contains("touch") || html.classList.contains("phone")) return;
        try {
            if (sessionStorage.getItem("jpad.rotateHintShown")) return;
            if (Date.now() < parseInt(localStorage.getItem("jpad.rotateHintOff") || "0")) return;
        } catch (e) { }
        // kurz warten, bis die Tastatur steht; dann noch einmal prüfen
        setTimeout(async () => {
            if (window.innerWidth <= window.innerHeight || !html.classList.contains("keyboard-open")) return;
            if (document.querySelector(".jp-sheet-layer")) return;
            try { sessionStorage.setItem("jpad.rotateHintShown", "1"); } catch (e) { }
            const off = await this.dialogs.rotateHint();
            if (off) try { localStorage.setItem("jpad.rotateHintOff", String(Date.now() + 28 * 24 * 3600 * 1000)); } catch (e) { }
        }, 600);
    }

    get isTeacher(): boolean {
        if (this.pfAuthor) return true;
        try { return sessionStorage.getItem("jpad.lehrkraft") == "1"; } catch (e) { return false; }
    }

    /** Lehrkraft-Modus: Liste aller Lernpfade/Projekte mit JCode, Link zum Kopieren und Öffnen-Knopf */
    async openTeacherList() {
        const { loadLearnIndex } = await this.chunk(() => import("./JCode.js"));
        let entries;
        try { entries = await loadLearnIndex(); }
        catch (e: any) { this.dialogs.alert({ title: "Lernpfade", text: e?.message || String(e) }); return; }
        const base = new URL(".", location.href).href;
        const path = await this.dialogs.teacherList(entries, base);
        if (!path) return;
        this.main.flush();
        // Immer eine frische Kopie vom Server – so sieht die Klasse genau den aktuellen Stand
        const url = new URL(location.href);
        url.search = "?lernpfad=" + encodeURIComponent("learn/" + path) + "&neu=1";
        location.href = url.href;
    }

    /** Menü „Projekt über JCode öffnen“: Code eingeben, Datei unter learn/ suchen, wie ein Link öffnen */
    async openJCode() {
        this.main.flush();
        this.closeDrawer();
        const { normalizeJCode, jcodeFormatError, resolveJCode, JCODE_LENGTH } = await this.chunk(() => import("./JCode.js"));
        const path = await this.dialogs.jcode({
            length: JCODE_LENGTH,
            normalize: normalizeJCode,
            check: jcodeFormatError,
            resolve: resolveJCode,
        });
        if (!path) return;
        // Wie ein Link ?lernpfad=…: beim ersten Mal neues Projekt, danach dasselbe Projekt mit dem eigenen Stand
        const url = new URL(location.href);
        url.search = "?lernpfad=" + encodeURIComponent(path);
        location.href = url.href;
    }

    openDemo() {
        this.main.flush();
        this.closeDrawer();
        const url = new URL(location.href);
        // „neu“: immer ein neues Projekt mit frischer Kopie vom Server, nie das alte Demo-Projekt wiederverwenden
        url.search = "?lernpfad=" + encodeURIComponent("learn/demo/Lernpfad-Bello.html") + "&neu=1";
        setTimeout(() => location.href = url.href, 150);
    }

    /** Refactor-Knopf: Variable, Methode oder Klasse im ganzen Projekt umbenennen. */
    async renameDialog() {
        this.main.flush();
        const { collectCandidates, validateNewName, renameSymbol, candidateAt } = await this.chunk(() => import("./Refactor.js"));
        const all = collectCandidates(this.main);
        // Berührt der Cursor (oder die Markierung) ein Symbol, ist es gleich ausgewählt
        const sel = this.editor.view.state.selection.main;
        const model = this.main.getActiveFile()?.getMonacoModel();
        const selectedId = model ? candidateAt(this.main, all, model, sel.from, sel.to) : undefined;
        if (all.length == 0) {
            this.toast("Im Projekt gibt es noch nichts zum Umbenennen.", "info", 4000);
            return;
        }
        const group = (kind: string, label: string) => ({
            label, items: all.filter(c => c.kind == kind).map(c => ({ id: c.id, name: c.name, label: `${c.name} – ${c.detail}` }))
        });
        const result = await this.dialogs.rename({
            groups: [group("variable", "Variablen"), group("method", "Methoden"), group("class", "Klassen")],
            validate: (id, name) => validateNewName(all.find(c => c.id == id)!, name, all),
            selectedId
        });
        if (!result) return;
        const c = all.find(x => x.id == result.id)!;
        const count = renameSymbol(this.main, c, result.name);
        this.renderFileTabs();
        this.main.getCompiler()?.triggerCompile();
        this.toast(count > 0 ? `„${c.name}“ heißt jetzt „${result.name}“ (${count} ${count == 1 ? "Stelle" : "Stellen"}).`
            : `„${c.name}“ wurde nicht gefunden. Gibt es noch Fehler im Code?`, "check", 4000);
    }

    async formatCode() {
        const changed = await this.bridge.format();
        this.toast(changed ? "Code formatiert." : "Der Code ist bereits ordentlich formatiert.");
    }

    // =====================================================================
    // Probleme
    // =====================================================================

    renderProblems() {
        if (!this.main) return;
        const list = this.el.problems;
        const items: string[] = [];
        let count = 0;
        const entries: { file: GUIFile, marker: monaco.editor.IMarker }[] = [];
        for (const file of this.main.getFiles()) {
            const model = file.getMonacoModel();
            if (!model) continue;
            for (const m of monaco.editor.getModelMarkers({ resource: model.uri })) {
                if (m.severity < monaco.MarkerSeverity.Warning || isHelperMarker(m)) continue;
                if (m.severity >= monaco.MarkerSeverity.Error) count++;
                entries.push({ file, marker: m });
            }
        }
        entries.sort((a, b) => b.marker.severity - a.marker.severity);
        list.innerHTML = "";
        // Kommentare der Lehrkraft (Unterricht) stehen oben
        for (const c of this.pfComments) {
            const file = this.main.getFiles().find(f => f.name.replace(/\.java$/, "").toLowerCase() == c.file.toLowerCase());
            const b = document.createElement("button");
            b.className = "jp-problem is-comment" + (this.seenComments().has(c.id) ? " is-seen" : "");
            const line = file ? this.commentLine(c, file.getText().split("\n")) : c.line;
            b.innerHTML = `<span class="jp-problem-where">Kommentar deiner Lehrkraft · ${escapeHtml(c.file)}, Zeile ${line}</span>
                <span class="jp-problem-msg">${escapeHtml(c.text).replace(/\n/g, "<br>")}</span>`;
            b.addEventListener("click", () => {
                if (!this.pfObserve) this.markCommentsSeen([c.id]);
                if (!file) return;
                this.main.setFileActive(file);
                this.setView("code");
                this.editor.revealLine(line, 1, true);
            });
            list.appendChild(b);
        }
        if (entries.length == 0 && this.pfComments.length == 0) {
            list.innerHTML = `<div class="jp-empty">${icon("check")}<p>Keine Fehler gefunden.</p><p class="jp-hint">Tippe auf ▶, um dein Programm zu starten.</p></div>`;
        }
        for (const { file, marker } of entries) {
            const b = document.createElement("button");
            const isError = marker.severity >= monaco.MarkerSeverity.Error;
            b.className = "jp-problem " + (isError ? "is-error" : "is-warning");
            b.dataset.tip = "Antippen, um zu dieser Stelle im Code zu springen";
            b.innerHTML = `<span class="jp-problem-where">${escapeHtml(file.name.replace(/\.java$/, ""))}, Zeile ${marker.startLineNumber}</span>
                <span class="jp-problem-msg">${escapeHtml(marker.message)}</span>`;
            b.addEventListener("click", () => {
                this.main.setFileActive(file);
                this.setView("code");
                this.editor.revealLine(marker.startLineNumber, marker.startColumn, true);
                this.editor.focus();
            });
            list.appendChild(b);
        }
        this.errorCount = count;
        for (const badge of [this.el.navBadge, this.el.sideBadge]) {
            const seen = this.seenComments(), n = count + this.pfComments.filter(c => !seen.has(c.id)).length;   // nur ungelesene Kommentare zählen
            badge.textContent = n > 0 ? String(n) : "";
            badge.hidden = n == 0;
        }
        void items;
    }

    // =====================================================================
    // Parameterhilfe & Info
    // =====================================================================

    private signatureTimer: any;
    updateSignatureSoon() {
        clearTimeout(this.signatureTimer);
        this.signatureTimer = setTimeout(async () => {
            const offset = this.editor.getCursorOffset();
            const line = this.editor.view.state.doc.lineAt(offset);
            const before = this.editor.view.state.sliceDoc(line.from, offset);
            // Nur innerhalb offener runder Klammern nachfragen
            const open = (before.match(/\(/g) || []).length - (before.match(/\)/g) || []).length;
            const info = open > 0 ? await this.bridge.signatureHelp(offset) : null;
            const bar = this.el.signature;
            if (!info) { bar.hidden = true; return; }
            bar.innerHTML = `<code>${info.html}</code>`;
            bar.hidden = false;
        }, 120);
    }

    showInfo(html: string | null) {
        if (!html) {
            this.toast("Zu dieser Stelle gibt es keine Informationen. Setze den Cursor auf einen Namen.");
            return;
        }
        this.dialogs.sheet("Info", `<div class="jp-doc">${html}</div>`);
    }

    // =====================================================================
    // Projekte
    // =====================================================================

    renderProjectTitle() {
        this.el.projectName.textContent = this.project.name;
        // Lehrkraft-Modus: JCode fett neben dem Projektnamen, damit die Klasse ihn vom Beamer abschreiben kann
        const code = this.isTeacher ? this.store.list().find(p => p.id == this.project.id)?.jcode : undefined;
        this.el.jcodeBadge.hidden = !code;
        this.el.jcodeBadge.innerHTML = code ? `<span>JCode</span> <b>${code}</b>` : "";
        if (this.pfApp) {
            this.el.projectState.textContent = this.pfAuthor ? "Probe · Lernumgebung bauen – wird automatisch gespeichert" : this.pfLockText ? this.pfLockText : this.pfObserve ? "Live-Ansicht – aktualisiert sich von selbst" : this.pfReadonly ? "nur ansehen – Änderungen werden nicht gespeichert" : this.pfLearn ? "Unterricht – wird automatisch gespeichert" : "Prüfung – wird automatisch gespeichert";
            // Titel und „gespeichert“ zeigt schon die Leiste von probe – hier nur, was dort fehlt
            this.el.projectBtn.classList.toggle("has-note", !!(this.pfLockText || this.pfObserve || this.pfReadonly));
            this.root.classList.remove("is-unsaved");
            this.alignBulbSoon();
            return;
        }
        const unsaved = this.project.modified > this.project.exported;
        this.el.projectState.textContent = unsaved
            ? (this.project.exported == 0 ? "noch nie als Datei gesichert" : "Änderungen nicht als Datei gesichert")
            : "als Datei gesichert";
        this.root.classList.toggle("is-unsaved", unsaved);
        this.alignBulbSoon();
    }

    /**
     * Nachgeladenen Programmteil holen. Fehlt die Datei, läuft hier noch eine ältere JPad-Fassung (z. B. App auf dem
     * Home-Bildschirm seit Tagen offen) und das Update hat deren Dateien ersetzt: dann einmal neu laden statt stumm
     * nichts zu tun. Der Projektstand wird beim Verlassen der Seite ohnehin gesichert (pagehide).
     */
    private async chunk<T>(load: () => Promise<T>): Promise<T> {
        try {
            const m = await load();
            try { sessionStorage.removeItem("jpad.chunkReload"); } catch (e) { }
            return m;
        } catch (e) {
            let again = false;
            try { again = sessionStorage.getItem("jpad.chunkReload") == "1"; sessionStorage.setItem("jpad.chunkReload", "1"); } catch (err) { }
            if (!again) {
                this.toast("JPad wurde aktualisiert – einen Moment, die neue Fassung wird geladen …", "info", 4000);
                setTimeout(() => location.reload(), 1200);
            } else {
                this.toast("Dieser Teil von JPad lässt sich gerade nicht laden. Prüfe die Internetverbindung.", "info", 5000);
            }
            throw e;
        }
    }

    markModified() {
        if (this.pfApp) this.pfSchedule();
        this.project.modified = Date.now();
        clearTimeout(this.modifiedSaveTimer);
        this.modifiedSaveTimer = setTimeout(() => {
            this.store.update(this.project.id, { modified: this.project.modified });
            this.renderProjectTitle();
        }, 400);
    }

    async renameProject() {
        const name = await this.dialogs.prompt({
            title: "Projekt umbenennen", label: "Projektname", value: this.project.name, confirm: "Umbenennen",
            validate: v => v.trim().length == 0 ? "Bitte gib einen Namen ein." : null
        });
        if (!name || name.trim() == this.project.name) return;
        this.project.name = this.store.uniqueName(name.trim(), this.project.id);
        this.store.update(this.project.id, { name: this.project.name });
        this.renderProjectTitle();
        this.renderProjectList();
    }

    renderProjectList() {
        const ul = this.el.projectList;
        ul.innerHTML = "";
        const fmt = new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" });
        for (const p of this.store.list().filter(x => x.source != "pfapp")) {
            const li = document.createElement("li");
            const isCurrent = p.id == this.project.id;
            li.className = "jp-projectitem" + (isCurrent ? " is-current" : "");
            li.innerHTML = `
                <button class="jp-projectitem-open" data-tip="${isCurrent ? "Geöffnetes Projekt" : `Projekt „${escapeHtml(p.name)}“ öffnen`}">${icon(isCurrent ? "check" : "folder")}
                    <span><span class="jp-projectitem-name">${escapeHtml(p.name)}</span>
                    <span class="jp-projectitem-date">geändert ${fmt.format(new Date(p.modified))}</span></span>
                </button>
                <button class="jp-iconbtn jp-projectitem-dup" aria-label="Projekt „${escapeHtml(p.name)}“ duplizieren" data-tip="Projekt duplizieren: legt eine Kopie an und öffnet sie">${icon("duplicate")}</button>
                <button class="jp-iconbtn jp-projectitem-del" aria-label="Projekt „${escapeHtml(p.name)}“ löschen">${icon("trash")}</button>`;
            li.querySelector(".jp-projectitem-open")!.addEventListener("click", () => {
                if (!isCurrent) this.switchToProject(p.id); else this.closeDrawer();
            });
            li.querySelector(".jp-projectitem-dup")!.addEventListener("click", () => this.duplicateProject(p));
            li.querySelector(".jp-projectitem-del")!.addEventListener("click", () => this.deleteProject(p));
            ul.appendChild(li);
        }
    }

    /** Legt eine Kopie des Projekts an (Code, eigene Sprites, Lernpfad samt Fortschritt) und öffnet sie. */
    async duplicateProject(p: ProjectInfo) {
        try {
            if (p.id == this.project.id) this.main.flush();
            const files = await this.store.readFiles(p.id);
            if (!files) throw new Error("Das Projekt ließ sich nicht lesen.");
            const copy = this.store.createInfo(p.name + " (Kopie)");
            await this.store.writeFiles(copy.id, files);
            const sprites = await this.store.readSpritesheet(p.id).catch(() => null);
            if (sprites) await this.store.writeSpritesheet(copy.id, sprites);
            const lernpfad = await this.store.readLernpfad(p.id).catch(() => null);
            if (lernpfad) await this.store.writeLernpfad(copy.id, lernpfad);
            try {
                const state = localStorage.getItem("jpad.lernpfad." + p.id);
                if (state) localStorage.setItem("jpad.lernpfad." + copy.id, state);
            } catch (e) { }
            this.closeDrawer();
            this.toast(`„${copy.name}“ angelegt.`, "check");
            this.switchToProject(copy.id);
        } catch (e: any) {
            this.dialogs.alert({ title: "Duplizieren nicht möglich", text: e?.message || String(e) });
        }
    }

    switchToProject(id: string) {
        this.main.flush();
        this.store.setCurrentId(id);
        // Neu laden ist der robusteste Weg, die IDE mit einem anderen Projekt zu starten.
        setTimeout(() => location.reload(), 150);
    }

    async newProject() {
        const name = await this.dialogs.prompt({
            title: "Neues Projekt", label: "Projektname", placeholder: "z. B. Bankkonto", confirm: "Anlegen",
            validate: v => v.trim().length == 0 ? "Bitte gib einen Namen ein." : null
        });
        if (!name) return;
        const p = this.store.createInfo(name.trim());
        await this.store.writeFiles(p.id, STARTER_FILES);
        this.switchToProject(p.id);
    }

    async deleteProject(p: ProjectInfo) {
        const ok = await this.dialogs.confirm({
            title: `„${p.name}“ löschen?`,
            text: p.exported >= p.modified ? "Das Projekt wird von diesem Gerät gelöscht. Deine gesicherte Datei bleibt erhalten."
                : "Das Projekt wird von diesem Gerät gelöscht. Es wurde nicht als Datei gesichert und ist danach verloren.",
            confirm: "Löschen", danger: true
        });
        if (!ok) return;
        await this.store.deleteProject(p.id);
        if (p.id == this.project.id) {
            const next = this.store.list()[0] || this.store.createInfo("Mein Projekt");
            this.switchToProject(next.id);
        } else {
            this.renderProjectList();
        }
    }

    // =====================================================================
    // Lernpfad
    // =====================================================================

    /**
     * Zeigt den eingebetteten Lernpfad im Reiter „Lernpfad“ an (oder blendet den Reiter aus).
     * Der Lernpfad läuft in einem abgeschotteten iframe: Skripte und Links funktionieren,
     * Zugriff auf JPad und die gespeicherten Projekte hat er nicht.
     */
    showLernpfad(html: string | null) {
        this.lernpfadHtml = html;
        const host = this.el.lernpfad;
        host.innerHTML = "";
        this.ensureLernpfadBridge();
        if (this.editorOpen) {
            // Der Editor kommt vom selben Server und speichert seine Entwürfe selbst im Browser
            this.root.dataset.lernpfad = "1";
            this.applySideWidth();
            const frame = document.createElement("iframe");
            frame.className = "jp-lernpfad-frame";
            frame.title = "Lernpfad-Editor";
            frame.setAttribute("allow", "clipboard-write; fullscreen");
            frame.src = "editor/index.html?in=jpad";
            host.appendChild(frame);
            return;
        }
        if (html) {
            this.root.dataset.lernpfad = "1";
            this.applySideWidth();
            const frame = document.createElement("iframe");
            frame.className = "jp-lernpfad-frame";
            frame.title = "Lernpfad";
            frame.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals");
            frame.setAttribute("referrerpolicy", "no-referrer");
            // Kopieren-Knöpfe im Lernpfad sollen Code in die Zwischenablage legen dürfen
            frame.setAttribute("allow", "clipboard-write; fullscreen");
            frame.srcdoc = this.withStorageShim(html);
            this.lpDoc = App.lernpfadDocOf(html);
            this.updateLpProgress(); // Startwert (z. B. 0 % oder der gespeicherte Stand)
            host.appendChild(frame);
            if (this.isTeacher && (!this.pfApp || this.pfAuthor)) {
                // schwebender gelber Stift: den geöffneten Lernpfad bearbeiten (nur Lehrkraft)
                const b = document.createElement("button");
                b.className = "jp-lp-edit-fab"; b.title = "Lernpfad bearbeiten (nur Lehrkraft)"; b.setAttribute("aria-label", "Lernpfad bearbeiten");
                b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
                b.onclick = () => this.toggleLernpfadEditor();
                host.appendChild(b);
            }
        } else {
            delete this.root.dataset.lernpfad;
            this.applySideWidth();
            if (this.sideView == "lernpfad") {
                this.sideView = "output";
                this.setView(this.view == "lernpfad" ? "output" : this.view);
            }
        }
    }

    /**
     * Link mit Lernpfad oder Projekt: jpad…/?lernpfad=<Adresse> bzw. ?projekt=<Adresse>
     * (beides kombinierbar, Adressen auch relativ zu JPad). Beim ersten Aufruf entsteht ein neues
     * Projekt; ruft man denselben Link erneut auf, öffnet sich dieses Projekt mit dem Stand des Schülers.
     * Danach verschwindet der Parameter aus der Adresszeile, damit Neuladen nichts doppelt anlegt.
     */
    private async openFromLink(override?: { projekt: string | null, lernpfad: string | null }): Promise<{ error?: string, info?: string } | undefined> {
        const params = new URLSearchParams(location.search);
        const raw = override ?? { projekt: params.get("projekt"), lernpfad: params.get("lernpfad") };
        if (!raw.projekt && !raw.lernpfad) return undefined;
        const clean = () => {
            params.delete("projekt");
            params.delete("lernpfad");
            params.delete("neu");
            const q = params.toString();
            try { history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash); } catch (e) { }
        };
        try {
            const abs = (u: string | null) => u ? new URL(u.trim(), location.href).href : null;
            const projekt = abs(raw.projekt), lernpfad = abs(raw.lernpfad);
            const source = [projekt, lernpfad].filter(s => s).join(" + ");
            const fresh = params.get("neu") != null;
            const existing = fresh ? undefined : this.store.list().find(p => p.source == source);
            const jcode = jcodeOfUrl(lernpfad) ?? jcodeOfUrl(projekt) ?? undefined;
            if (existing) {
                if (jcode && existing.jcode != jcode) this.store.update(existing.id, { jcode });
                this.store.setCurrentId(existing.id);
                clean();
                return { info: `„${existing.name}“ geöffnet – mit deinem bisherigen Stand.` };
            }
            const boot = this.root.querySelector(".jp-boot");
            if (boot) boot.textContent = "Lernpfad wird geladen …";
            const { loadLinkedProject } = await this.chunk(() => import("./Lernpfad.js"));
            const linked = await loadLinkedProject(projekt, lernpfad);
            const p = this.store.createInfo(linked.name);
            // Frisch geladene Demo-Kopien merken sich keine Quelle: jede ist ein eigenständiges Projekt
            if (!fresh) this.store.update(p.id, { source });
            if (jcode) this.store.update(p.id, { jcode });
            await this.store.writeFiles(p.id, linked.files.length > 0 ? linked.files : STARTER_FILES);
            if (linked.spritesheetBase64) {
                try { await this.store.writeSpritesheet(p.id, base64ToBytes(linked.spritesheetBase64)); }
                catch (e) { console.error("Spritesheet der Projektdatei ist beschädigt", e); }
            }
            if (linked.lernpfadHtml) await this.store.writeLernpfad(p.id, linked.lernpfadHtml);
            this.store.setCurrentId(p.id);
            clean();
            return { info: `„${p.name}“ geöffnet.` + (linked.note ? " " + linked.note : "") };
        } catch (e: any) {
            clean();
            return { error: e?.message || String(e) };
        }
    }

    /**
     * Startansicht bei Projekten mit Lernpfad: Bausteine schmal, Ansicht rechts breit (nicht volle Breite).
     * „Verkleinern“ führt zurück zur Ansicht von vorher.
     */
    private showLernpfadLayout() {
        // Lernpfad sichtbar machen; seine Breite ist die zuletzt gezogene (für Projekte mit Lernpfad eigens gemerkt)
        const v = this.getViewState();
        if (v.mode == "infoFull" || (v.mode == "normal" && !v.blocksWide)) { this.applyLayout(); return; }
        this.setViewState({ mode: "normal", blocksWide: false });
        this.applyLayout();
    }

    private lernpfadStateKey() {
        // Probe: ein Arbeitsprojekt für alle Einheiten – Fortschritt des Lernpfads deshalb je Einheit
        if (this.pfApp) return "jpad.lernpfad.pf." + (this.pfTask ?? "");
        return "jpad.lernpfad." + this.project.id;
    }

    /** PathFinder-Dokument aus einem exportierten Lernpfad (mit JPad-Bausteinen bevorzugt) */
    private static lernpfadDocOf(html: string): any {
        for (const id of ["pf-doc-app", "pf-doc"]) {
            const m = html.match(new RegExp(`<script type="application/json" id="${id}"[^>]*>([\\s\\S]*?)</script>`));
            if (m) try { const d = JSON.parse(m[1]); if (Array.isArray(d?.stations)) return d; } catch (e) { }
        }
        return null;
    }

    /**
     * Fortschritt im Lernpfad – genau wie PathFinder (progSummary) ihn rechnet: gelöste Prüf-Bausteine je Station
     * (ausgeblendete zählen nicht, „Station erledigt“ zählt mit), ohne Prüf-Bausteine die angesehenen Stationen.
     * Gilt für jeden Lernpfad, auch für ältere, weil JPad den gespeicherten Stand selbst auswertet.
     */
    private updateLpProgress(state?: Record<string, string>) {
        const doc = this.lpDoc;
        if (!doc?.id) { this.lpProgress = null; return; }
        if (!state) try { state = JSON.parse(localStorage.getItem(this.lernpfadStateKey()) || "{}"); } catch (e) { state = {}; }
        let prog: any = {};
        try { prog = JSON.parse(state?.["pathfinder.fortschritt." + doc.id] || "{}") || {}; } catch (e) { }
        const solved = prog.solved || {}, visited = prog.visited || {}, tips = prog.tips || {}, sol = prog.sol || {};
        const CHECK = new Set(["task", "quiz", "gap", "match", "essay", "mark", "sort", "order", "app", "apptask", "jtask"]);
        const isCheck = (b: any) => !b.hide && (CHECK.has(b.type) || (b.type == "widget" && (b.kind == "experiment" || !!b.check)));
        const plain = (h: string) => String(h ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
        const st = (doc.stations as any[]).map(s => {
            const blocks: any[] = s.blocks || [], ch = blocks.filter(isCheck).map(b => b.id);
            if (s.check) ch.push("st:" + s.id);
            return { id: s.id, t: plain(s.title) || "Station", n: ch.filter(id => solved[id]).length, of: ch.length, v: !!visited[s.id],
                tips: Object.keys(tips).filter(k => blocks.some(b => k.startsWith(b.id + ":"))).length, sols: blocks.filter(b => sol[b.id]).length };
        });
        const total = st.reduce((a, s) => a + s.of, 0), done = st.reduce((a, s) => a + s.n, 0);
        this.lpProgress = { pct: total ? Math.round(100 * done / total) : Math.round(100 * st.filter(s => s.v).length / (st.length || 1)),
            solved: done, total, mins: Math.round((prog.active || 0) / 60000), st };
        if (this.pfApp && JSON.stringify(this.lpProgress) != this.pfLastProgress) this.pfSchedule();
    }

    /**
     * Im abgeschotteten iframe ist localStorage gesperrt. Damit z. B. der Fortschritt des
     * Lernpfads erhalten bleibt, bekommt die Seite einen Ersatz, der seine Daten per
     * postMessage an JPad schickt (gespeichert je Projekt).
     */
    private withStorageShim(html: string): string {
        let state = "{}";
        try { state = localStorage.getItem(this.lernpfadStateKey()) || "{}"; } catch (e) { }
        if (!this.lernpfadMessageHandler) {
            this.lernpfadMessageHandler = (ev: MessageEvent) => {
                const frame = this.el.lernpfad.querySelector("iframe");
                if (!frame || ev.source != frame.contentWindow || ev.data?.type != "jpad-lernpfad-storage") return;
                try { localStorage.setItem(this.lernpfadStateKey(), JSON.stringify(ev.data.state)); } catch (e) { }
                this.updateLpProgress(ev.data.state);
            };
            window.addEventListener("message", this.lernpfadMessageHandler);
        }
        const shim = `<script>(function(){var ok=false;try{ok=!!window.localStorage;}catch(e){}if(ok)return;`
            + `var d=${state.replace(/</g, "\\u003c")};function save(){parent.postMessage({type:"jpad-lernpfad-storage",state:d},"*");}`
            + `var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},`
            + `setItem:function(k,v){d[String(k)]=String(v);save();},removeItem:function(k){delete d[String(k)];save();},`
            + `clear:function(){d={};save();},key:function(i){return Object.keys(d)[i]||null;}};`
            + `Object.defineProperty(s,"length",{get:function(){return Object.keys(d).length;}});`
            + `try{Object.defineProperty(window,"localStorage",{value:s,configurable:true});}catch(e){}})();<\/script>`
            // Links im Lernpfad: Ein srcdoc-Rahmen hat die Adresse von JPad als Basis. Safari lädt deshalb bei
            // Sprunglinks („#s3“) JPad im Rahmen neu (→ „IDBFactory.open() … invalid security context“).
            // Sprunglinks scrollen wir selbst, relative Links bleiben wirkungslos, externe öffnen in einem neuen Tab.
            + `<script>document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a)return;`
            + `var h=a.getAttribute("href")||"";if(h.charAt(0)=="#"){e.preventDefault();var id=decodeURIComponent(h.slice(1));`
            + `var t=id?(document.getElementById(id)||document.getElementsByName(id)[0]):document.body;if(t)t.scrollIntoView({behavior:"smooth",block:"start"});return;}`
            + `if(/^(https?:|mailto:)/i.test(h)){if(!a.target){e.preventDefault();window.open(a.href,"_blank","noopener");}return;}`
            + `if(!/^(data:|blob:|javascript:)/i.test(h))e.preventDefault();},true);<\/script>`;
        // möglichst früh einfügen, damit die Skripte des Lernpfads den Ersatz schon vorfinden
        const m = html.match(/<head[^>]*>/i) || html.match(/<html[^>]*>/i);
        return m ? html.replace(m[0], m[0] + shim) : shim + html;
    }

    async embedLernpfad(file: File) {
        try {
            const { readLernpfadFile } = await this.chunk(() => import("./Lernpfad.js"));
            const html = await readLernpfadFile(file);
            if (this.lernpfadHtml && !await this.dialogs.confirm({
                title: "Lernpfad ersetzen?",
                text: "Dieses Projekt hat schon einen Lernpfad. Er wird durch die neue Datei ersetzt.",
                confirm: "Ersetzen"
            })) return;
            await this.store.writeLernpfad(this.project.id, html);
            this.showLernpfad(html);
            this.markModified();
            this.closeDrawer();
            this.setSideView("lernpfad");
            this.showLernpfadLayout();
            this.toast(`Lernpfad „${file.name}“ eingebettet. Er wird mit dem Projekt als Datei gesichert.`, "check", 4000);
        } catch (e: any) {
            this.dialogs.alert({ title: "Lernpfad lässt sich nicht einbetten", text: e?.message || String(e) });
        }
    }

    /** Lernpfad-Editor PathFinder im Lernpfad-Bereich öffnen bzw. schließen */
    async toggleLernpfadEditor() {
        if (!this.isTeacher) return;
        if (!this.editorOpen && this.lernpfadHtml && !pathfinderDoc(this.lernpfadHtml) && !importableLernpfad(this.lernpfadHtml) && !await this.dialogs.confirm({
            title: "Lernpfad bearbeiten",
            text: "Dieser Lernpfad wurde nicht mit PathFinder erstellt und lässt sich (noch) nicht direkt bearbeiten. Den Editor trotzdem öffnen, z. B. für einen neuen Lernpfad? Erst „Fertig“ ersetzt den Lernpfad des Projekts.",
            confirm: "Editor öffnen"
        })) return;
        // Hinweis: Änderungen betreffen nur die eigene Kopie, nicht den Online-Lernpfad hinter dem JCode
        if (!this.editorOpen) {
            let skip = false;
            try { skip = localStorage.getItem("jpad.lpEditNoticeOff") == "1"; } catch (e) { }
            if (!skip) {
                const jcode = this.store.list().find(p => p.id == this.project.id)?.jcode;
                const r = await this.dialogs.lernpfadCopyNotice({ jcode });
                if (!r.ok) return;
                if (r.dontShow) try { localStorage.setItem("jpad.lpEditNoticeOff", "1"); } catch (e) { }
            }
        }
        this.editorOpen = !this.editorOpen;
        this.showLernpfad(this.lernpfadHtml);
        this.renderSettings();
        if (this.editorOpen) { this.setSideView("lernpfad"); this.showLernpfadLayout(); }
    }

    private postToLernpfad(msg: any) {
        const frame = this.el.lernpfad.querySelector("iframe");
        try { frame?.contentWindow?.postMessage(msg, "*"); } catch (e) { }
    }

    private lpFiles() {
        return this.main.getFiles().map(f => ({ name: f.name.replace(/\.java$/, ""), text: f.getText() }));
    }

    /**
     * Schnittstelle für Lernpfade (PathFinder), siehe JPAD.md „Lernpfad-Schnittstelle“:
     * Code übernehmen, Code lesen, und nach jedem Programmlauf die Ausgabe melden.
     */
    private ensureLernpfadBridge() {
        if (this.lpBridgeReady) return;
        this.lpBridgeReady = true;
        window.addEventListener("message", ev => this.onLernpfadMessage(ev));
        // Nach jedem Programmlauf die Ausgabe an den Lernpfad melden. Mitgeschrieben wird selbst (print umhüllt):
        // registerOnRunExitListener der Online-IDE geht in JPad nicht (Testläufer fehlt → Fehler beim Programmende).
        const interp: any = this.main.getInterpreter();
        let capturing = false, buf = "";
        const pm: any = interp.printManager;
        if (pm && !pm.__jpadLernpfad) {
            const orig = pm.print.bind(pm);
            pm.print = (text: string | undefined, nl: boolean, color: number | undefined) => {
                if (capturing) { buf += (text ?? "") + (nl ? "\n" : ""); if (buf.length > 50000) buf = buf.slice(-50000); }
                orig(text, nl, color);
            };
            pm.__jpadLernpfad = true;
        }
        interp.eventManager.on("stateChanged", (old: SchedulerState, state: SchedulerState) => {
            if (state == SchedulerState.running && old != SchedulerState.paused) { capturing = true; buf = ""; }
            if ((state == SchedulerState.stopped || state == SchedulerState.error) && capturing) {
                capturing = false;
                // Zeile „Ausführungszeit: …“ der Online-IDE gehört nicht zur Ausgabe des Programms
                const output = buf.replace(/\n*(Ausführungszeit|Execution time):[^\n]*\n?$/, "").replace(/\n+$/, "\n");
                this.postToLernpfad({ type: "jpad-executed", output: output.slice(0, 20000), error: state == SchedulerState.error, files: this.lpFiles() });
                this.onProgramEnd?.(output.slice(0, 20000), state == SchedulerState.error);
            }
        });
    }

    private async onLernpfadMessage(ev: MessageEvent) {
        const frame = this.el.lernpfad.querySelector("iframe");
        if (!frame || ev.source != frame.contentWindow) return;
        const d = ev.data;
        if (d?.type == "jpad") {
            if (d.action == "hello") this.postToLernpfad({ type: "jpad-hello", version: 1 });
            else if (d.action == "code" && typeof d.code == "string" && d.code.length < 100000) await this.codeFromLernpfad(d.code);
            else if (d.action == "script") {
                const f = this.main.getActiveFile();
                this.postToLernpfad({ type: "jpad-script", req: d.req, name: f?.name.replace(/\.java$/, "") ?? "", text: f?.getText() ?? "", files: this.lpFiles() });
            }
            return;
        }
        if (!this.editorOpen) return;
        if (d?.type == "pf-editor-ready") {
            // Probe (JPad-Lernumgebung): ein neuer Lernpfad kommt als PathFinder-Dokument mit, noch ohne HTML
            const doc = this.pfAuthorDoc ?? pathfinderDoc(this.lernpfadHtml);
            this.pfAuthorDoc = null;
            // Dokument und Seite mitschicken: Ist kein PathFinder-Dokument dabei (älterer Lernpfad mit Stationen),
            // übernimmt PathFinder die Seite im Originaldesign
            if (doc || (this.lernpfadHtml && importableLernpfad(this.lernpfadHtml))) this.postToLernpfad({ type: "pf-open", doc: doc || undefined, html: this.lernpfadHtml });
            else this.postToLernpfad({ type: "pf-open-none" });
        }
        else if (d?.type == "pf-editor-close") { this.editorOpen = false; this.showLernpfad(this.lernpfadHtml); this.renderSettings(); }
        else if (d?.type == "jpad-export-project" && typeof d.html == "string") {
            // „Als JPad-Projekt exportieren“: Projektdatei mit dem bearbeiteten Lernpfad und dem Code des Projekts
            await this.exportProject({ lernpfadHtml: d.html, title: typeof d.title == "string" ? d.title : undefined });
        }
        else if (d?.type == "jpad-set-lernpfad" && typeof d.html == "string") {
            await this.store.writeLernpfad(this.project.id, d.html);
            try { localStorage.removeItem(this.lernpfadStateKey()); } catch (e) { }
            const keep = this.pfAuthor && d.keepOpen;   // Probe holt den Stand ab, der Editor bleibt offen
            if (!keep) { this.editorOpen = false; this.showLernpfad(d.html); } else this.lernpfadHtml = d.html;
            if (this.pfAuthor) { this.pfLpTitle = typeof d.title == "string" ? d.title : this.pfLpTitle; const w = this.pfLpWait; this.pfLpWait = null; if (w) w(); else this.pfSend({ lp: true }); }
            this.markModified();
            this.renderSettings();
            if (!keep) this.toast(this.pfAuthor ? "Lernpfad übernommen – so sehen ihn die Schüler." : "Lernpfad ins Projekt übernommen – so sehen ihn die Schüler.", "check", 4000);
        }
    }

    // =====================================================================
    // Prüfungsmodus (?pfapp): JPad als Werkzeug einer App-Aufgabe in Probe/PathFinder.
    // Protokoll „pf-app“ (siehe JPAD.md und PathFinder core/pfapp.js):
    //   JPad → Prüfung  {type:"pf-app", action:"ready", app:"jpad", v:1}  (jede Sekunde, bis „load“ kommt)
    //   Prüfung → JPad  {action:"load", task, title, files:[{name,text}], readonly, info?:{html}}
    //                   info.html = Aufgabenstellung als HTML-Seite → Reiter „Aufgabe“ (statt „Lernpfad“)
    //   JPad → Prüfung  {action:"state", task, files, run?:{output,error}}  nach Änderungen und nach jedem Programmlauf
    //   Prüfung → JPad  {action:"flush", req} → sofort „state“ mit req · {action:"stop"} → Programm anhalten
    // =====================================================================

    /** Java Cheat Sheet (public/hilfe/CheatSheet-Java.html) als großes Fenster über JPad – nicht im Prüfungsmodus */
    openCheatSheet() {
        if (this.pfApp && !this.pfLearn) return;
        let ov = this.root.querySelector<HTMLElement>(".jp-cheat");
        if (!ov) {
            ov = document.createElement("div");
            ov.className = "jp-cheat";
            ov.setAttribute("role", "dialog");
            ov.setAttribute("aria-label", "Java Cheat Sheet");
            ov.innerHTML = `<div class="jp-cheat-box"><div class="jp-cheat-bar"><b>Java Cheat Sheet</b>`
                + `<button class="jp-iconbtn" data-close aria-label="Cheat Sheet schließen" data-tip="Cheat Sheet schließen">${icon("close")}</button></div>`
                + `<iframe src="hilfe/CheatSheet-Java.html" title="Java Cheat Sheet" allow="fullscreen"></iframe></div>`;
            ov.addEventListener("click", e => { if (e.target == ov || (<HTMLElement>e.target).closest("[data-close]")) ov!.hidden = true; });
            document.addEventListener("keydown", e => { if (e.key == "Escape" && ov && !ov.hidden) ov.hidden = true; });
            this.root.appendChild(ov);
        }
        ov.hidden = false;
    }

    private startPfApp() {
        this.root.dataset.pfapp = "1";
        // Projekte, Dateien, Lernpfade und eigene Sprites gibt es hier nicht – die Prüfung hält den Stand
        for (const k of ["newProjectBtn", "openFileBtn", "jcodeBtn", "saveFileBtn", "teacherBtn", "demoBtn", "lernpfadAddBtn", "lernpfadEditBtn",
            "lernpfadRemoveBtn", "projectList", "saveBtn", "jcodeBadge", "userSpritesBtn"]) if (!(this.pfAuthor && k == "lernpfadEditBtn")) this.el[k]?.remove();
        this.root.querySelectorAll(".jp-drawer-body > h2").forEach(h => { if (h.textContent == "Projekte") h.remove(); });
        this.root.querySelectorAll(".jp-drawer-body .jp-menu-actions").forEach(g => { if (!g.querySelector("button")) g.remove(); });
        this.el.projectBtn.setAttribute("disabled", "");
        window.addEventListener("message", ev => this.onPfMessage(ev));
        if (this.pfLearn) { this.startPfCommon(); return; }   // Unterricht: Glühbirne, Cheat Sheet und Lernpfad bleiben
        // Keine Hilfen, die in einer Prüfung nicht erlaubt sind: Glühbirne (mit Cheat Sheet) und Hinweise durch langes Drücken.
        // Die Bausteine mit ihren Dialogen bleiben.
        this.tips.disabled = true;
        this.tips.onCheatSheet = null;
        this.tips.hideTip();
        this.el.bulbBtn.style.display = "none";
        this.alignBulbSoon();
        // Der Lernpfad-Reiter zeigt hier die Aufgabenstellung der Prüfung
        this.root.querySelectorAll<HTMLElement>(".jp-lernpfad-tab").forEach(t => {
            t.dataset.tip = "Aufgabe: die Aufgabenstellung aus der Prüfung";
            if (t.hasAttribute("title")) { t.title = "Aufgabe"; t.setAttribute("aria-label", "Aufgabe"); }
            const s = t.querySelector("span"); if (s) s.textContent = "Aufgabe";
        });
        this.startPfCommon();
    }

    private startPfCommon() {
        /*
         * Fokus: Die Prüfung blendet JPad beim Schließen nur aus. Hatte der Editor dabei den Fokus, blieb er im
         * ausgeblendeten Fenster „hängen“ – beim nächsten Öffnen nahm Safari (iPad) ein Antippen dann nicht mehr als
         * Fokus an: kein Cursor, keine Eingabe, bis ein Baustein den Fokus per Code setzte. Deshalb den Fokus abgeben,
         * sobald JPad ihn an die Prüfung verliert oder eine Aufgabe lädt, und beim ersten Antippen danach einen
         * hängengebliebenen Fokus lösen, damit das Antippen ihn neu setzt.
         */
        // (nicht, wenn der Fokus nur in die Aufgabenseite im Reiter „Aufgabe“ wandert – dann hat das Dokument ihn noch)
        window.addEventListener("blur", () => setTimeout(() => { if (!document.hasFocus()) this.pfReleaseFocus(); }, 0));
        window.addEventListener("focus", () => { this.pfStale = false; });
        const unstick = () => {
            if (!this.pfStale) return;
            this.pfStale = false;
            const cd = this.editor.view.contentDOM;
            if (document.activeElement == cd) cd.blur();
        };
        this.editor.view.dom.addEventListener("touchstart", unstick, { capture: true, passive: true });
        this.editor.view.dom.addEventListener("mousedown", unstick, true);
        this.onProgramEnd = (output, error) => { if (this.pfTask != null) this.pfSend({ run: { output, error } }); };
        const ready = () => { try { window.parent.postMessage({ type: "pf-app", action: "ready", app: "jpad", v: 1, ...(this.pfLearn ? { unterricht: 1 } : {}) }, "*"); } catch (e) { } };
        ready();
        this.pfReadyTimer = setInterval(() => { if (this.pfTask == null) ready(); else clearInterval(this.pfReadyTimer); }, 1000);
        // Sicherheitsnetz: auch Änderungen ohne markModified (neue Datei, Umbenennen) kommen an
        setInterval(() => this.pfSend(), 3000);
    }

    /** Fokus wurde an die Prüfung abgegeben bzw. eine Aufgabe neu geladen: beim nächsten Antippen neu setzen */
    private pfStale = false;
    private pfReleaseFocus() {
        this.pfStale = true;
        if (this.root.dataset.kbhold == "true") this.unparkEditor();
        const ae = <HTMLElement | null>document.activeElement;
        if (ae && ae != document.body) try { ae.blur(); } catch (e) { }
    }

    private pfFiles() {
        return this.main.getFiles().map(f => ({ name: f.name.replace(/\.java$/, ""), text: f.getText() }));
    }

    private pfSchedule() {
        clearTimeout(this.pfTimer);
        this.pfTimer = setTimeout(() => this.pfSend(), 700);
    }

    /** Stand an die Prüfung melden – ohne Programmlauf nur, wenn sich etwas geändert hat */
    private pfSend(extra: { run?: { output: string, error: boolean }, req?: string, lp?: boolean } = {}) {
        if (this.pfTask == null || this.pfLoading || !this.pfOrigin) return;
        if (this.pfReadonly) {
            if (extra.req) try { window.parent.postMessage({ type: "pf-app", action: "state", task: this.pfTask, req: extra.req, files: [] }, this.pfOrigin); } catch (e) { }
            return;
        }
        const files = this.pfFiles(), key = JSON.stringify(files);
        // JPad-Lernumgebung: geänderter Lernpfad (HTML) und sein Titel gehen mit
        const lpNew = this.pfAuthor && (this.lernpfadHtml ?? "") != this.pfLastLp;
        // Fortschritt im Lernpfad (probe zeigt ihn als Leiste bei Schüler und Lehrkraft)
        const progKey = this.lpProgress ? JSON.stringify(this.lpProgress) : "";
        if (!extra.run && !extra.req && key == this.pfLast && !lpNew && progKey == this.pfLastProgress) return;
        this.pfLast = key; this.pfLastProgress = progKey;
        clearTimeout(this.pfTimer);
        const lp = lpNew || (this.pfAuthor && (extra.req || extra.lp)) ? { lernpfadHtml: this.lernpfadHtml ?? "", lernpfadTitle: this.pfLpTitle } : {};
        if (lpNew) this.pfLastLp = this.lernpfadHtml ?? "";
        const { lp: _lp, ...rest } = extra; void _lp;
        const progress = this.lpProgress ? { progress: this.lpProgress } : {};
        try { window.parent.postMessage({ type: "pf-app", action: "state", task: this.pfTask, files, ...lp, ...progress, ...rest }, this.pfOrigin); } catch (e) { }
    }

    private onPfMessage(ev: MessageEvent) {
        if (ev.source != window.parent) return;
        const d = ev.data;
        if (!d || d.type != "pf-app") return;
        if (this.pfOrigin && ev.origin != this.pfOrigin) return;
        if (d.action == "load") {
            this.pfOrigin = ev.origin;
            clearInterval(this.pfReadyTimer);
            this.pfLoad(d);
        } else if (d.action == "flush") {
            this.main.flush();
            const req = String(d.req ?? "");
            if (this.pfAuthor && this.editorOpen) { // erst den Stand des Lernpfad-Editors holen (bleibt offen)
                const t = setTimeout(() => { this.pfLpWait = null; this.pfSend({ req }); }, 4000);
                this.pfLpWait = () => { clearTimeout(t); this.pfSend({ req }); };
                this.postToLernpfad({ type: "pf-build" });
            } else this.pfSend({ req });
        } else if (d.action == "stop") {
            this.pfStop();
        } else if (d.action == "files" && this.pfReadonly && String(d.task ?? "") == this.pfTask) {
            this.pfUpdateFiles(d.files);
        } else if (d.action == "comments" && this.pfLearn) {
            if (String(d.task ?? "") == this.pfTask && !this.pfLoading) this.setComments(d.list);
            else this.pfPendingComments = { task: String(d.task ?? ""), list: d.list };   // kam vor dem Laden an
        } else if (d.action == "readonly" && this.pfLearn && String(d.task ?? "") == this.pfTask) {
            // Unterricht: Lehrkraft übernimmt bzw. gibt zurück (Schüler) – oder wechselt von der Live-Ansicht ins Bearbeiten (Lehrkraft)
            this.main.flush();
            if (d.on) this.pfSend({ req: "lock" });
            this.pfReadonly = !!d.on;
            this.pfObserve = !!d.on;
            this.pfLockText = d.on && typeof d.text == "string" ? d.text.slice(0, 200) : "";
            this.editor.setLocked(!!d.on);
            if (d.on) { this.pfReleaseFocus(); this.pfStop(); }
            this.pfLast = JSON.stringify(this.pfFiles());
            this.renderProjectTitle();
            if (this.pfLockText) this.toast(this.pfLockText, "info", 6000);
        } else if (d.action == "cursor" && this.pfLearn) {
            const f = this.editor.getFile(), line = this.editor.getCursorLine();
            try { window.parent.postMessage({ type: "pf-app", action: "cursor", req: d.req, task: this.pfTask, file: f?.name.replace(/\.java$/, "") ?? "", line, text: this.editor.getLines()[line - 1] ?? "" }, this.pfOrigin || "*"); } catch (e) { }
        }
    }

    /** Live-Ansicht: neuen Stand des Schülers übernehmen, ohne die Ansicht neu aufzubauen (geänderte Stellen werden ersetzt) */
    private pfUpdateFiles(raw: any) {
        if (!Array.isArray(raw)) return;
        const files = this.pfCleanFiles(raw); if (files.length == 0) return;
        const keep = new Set<GUIFile>();
        let added = false;
        for (const w of files) {
            const name = w.name + ".java";
            let f = this.main.getFiles().find(x => !keep.has(x) && x.name.toLowerCase() == name.toLowerCase());
            if (f) { if (f.getText() != w.text) f.setText(w.text); }
            else { f = this.main.createFile(name, w.text); added = true; }
            keep.add(f);
        }
        let removed = false;
        for (const f of this.main.getFiles().slice()) if (!keep.has(f)) {
            if (this.main.getActiveFile() == f) { const n = [...keep][0]; if (n) this.main.setFileActive(n); }
            this.editor.forgetFile(f); this.main.deleteFile(f); removed = true;
        }
        this.main.getCompiler().setFiles(this.main.getFiles());
        this.main.getCompiler().triggerCompile();
        if (added || removed) this.renderFileTabs();
    }

    private pfCleanFiles(raw: any[]) {
        return raw.slice(0, 40).map((f: any) => ({ name: String(f?.name ?? "").replace(/\.java$/i, "").replace(/[^\wÄÖÜäöüß]+/g, "") || "Hauptprogramm", text: String(f?.text ?? "") }));
    }

    /** Unterricht: Projekt hinter einem JCode bzw. mitgeschickte Projektdatei (Startcode, Lernpfad, eigene Sprites) – einmal je Tab geladen */
    private pfLinkedProject(d: any) {
        const jcode = typeof d.jcode == "string" ? d.jcode.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 5) : "";
        const key = jcode ? "j:" + jcode : d.project ? "p:" + String(d.projectKey ?? JSON.stringify(d.project).length) : "";
        if (!key) return null;
        let pr = this.pfLinked.get(key);
        if (!pr) {
            pr = (async () => {
                if (d.project && !jcode) {
                    const p = ProjectStore.parseImport(typeof d.project == "string" ? d.project : JSON.stringify(d.project), "Projekt.json");
                    return { files: p.files.map(f => ({ name: f.name.replace(/\.java$/, ""), text: f.text })), lernpfadHtml: p.lernpfadHtml, spritesheetBase64: p.spritesheetBase64 };
                }
                const { resolveJCode } = await this.chunk(() => import("./JCode.js"));
                const r = await resolveJCode(jcode);
                if (!r.path) throw new Error(r.error || `Zum JCode „${jcode}“ gibt es kein Projekt.`);
                const { loadLinkedProject } = await this.chunk(() => import("./Lernpfad.js"));
                const abs = new URL(r.path, location.href).href, json = /\.json([?#]|$)/i.test(abs);
                const l = await loadLinkedProject(json ? abs : null, json ? null : abs);
                return { files: l.files.map(f => ({ name: f.name.replace(/\.java$/, ""), text: f.text })), lernpfadHtml: l.lernpfadHtml, spritesheetBase64: l.spritesheetBase64 };
            })();
            pr.catch(() => this.pfLinked.delete(key));
            this.pfLinked.set(key, pr);
        }
        return pr;
    }

    private pfStop() {
        const am = this.main.getActionManager();
        try { if (am.isActive("interpreter.stop")) am.trigger("interpreter.stop"); } catch (e) { }
    }

    /** Aufgabe laden: Dateien der Prüfung übernehmen (gleichnamige Dateien werden ersetzt, übrige entfernt) */
    private async pfLoad(d: any) {
        this.pfStop();
        this.pfReleaseFocus();
        this.pfLoading = true;
        // Unterricht: Startcode, Lernpfad und Sprites aus dem JCode bzw. der Projektdatei; ein gespeicherter Stand geht vor
        let linked: { files: { name: string, text: string }[], lernpfadHtml?: string, spritesheetBase64?: string } | null = null;
        if (this.pfLearn) {
            const pr = this.pfLinkedProject(d);
            if (pr) {
                try { linked = await pr; }
                catch (e: any) { this.toast(e?.message || String(e), "warning", 6000); }
            }
            try { await this.applyUserSprites(linked?.spritesheetBase64 ? base64ToBytes(linked.spritesheetBase64) : null); } catch (e) { }
        }
        try {
            if (this.pfTask != String(d.task ?? "")) this.pfComments = [];
            this.pfTask = String(d.task ?? "");
            this.pfLockText = "";
            this.pfReadonly = !!d.readonly || !!d.observe;
            this.pfObserve = this.pfLearn && !!d.observe;
            if (this.pfAuthor) { this.pfAuthorDoc = d.lernpfadDoc && typeof d.lernpfadDoc == "object" ? d.lernpfadDoc : null; this.pfLpTitle = String(d.title || ""); }
            this.editor.setLocked(this.pfObserve);
            let files: { name: string, text: string }[] = this.pfCleanFiles(Array.isArray(d.files) ? d.files : []);
            if (files.length == 0 && linked?.files.length) files = this.pfCleanFiles(linked.files);
            if (files.length == 0) files = [{ name: "Hauptprogramm", text: "" }];
            const keep = new Set<GUIFile>();
            let first: GUIFile | undefined;
            for (const w of files) {
                const name = w.name + ".java";
                let f = this.main.getFiles().find(x => !keep.has(x) && x.name.toLowerCase() == name.toLowerCase());
                if (f) { this.editor.forgetFile(f); f.setText(w.text); f.setSaved(false); }
                else f = this.main.createFile(name, w.text);
                keep.add(f);
                first = first ?? f;
            }
            for (const f of this.main.getFiles().slice()) if (!keep.has(f)) { this.editor.forgetFile(f); this.main.deleteFile(f); }
            this.main.getCompiler().setFiles(this.main.getFiles());
            this.main.getCompiler().triggerCompile();
            this.main.flush();
            if (first) this.main.setFileActive(first);
            this.project.name = String(d.title || "Prüfungsaufgabe").slice(0, 80);
            this.renderFileTabs();
            this.renderProjectTitle();
            this.setView("code");
            // Aufgabenstellung im Reiter „Aufgabe“ (nicht gespeichert, kommt bei jedem Öffnen neu von der Prüfung)
            const info = d.info && typeof d.info.html == "string" && d.info.html.length < 4e6 ? d.info.html : linked?.lernpfadHtml ?? null;
            if (this.pfAuthor) { // Lernumgebung bauen: neuer Lernpfad (Dokument) gleich im Editor, sonst anzeigen
                this.pfLastLp = info ?? "";
                this.editorOpen = !!this.pfAuthorDoc;
                this.showLernpfad(info);
                if (info || this.editorOpen) { this.setSideView("lernpfad"); this.showLernpfadLayout(); }
                this.renderSettings();
            } else {
                this.showLernpfad(info);
                if (info) { this.setSideView("lernpfad"); if (linked?.lernpfadHtml && !this.pfObserve) this.showLernpfadLayout(); }
            }
            this.pfLast = JSON.stringify(this.pfFiles());
        } finally {
            setTimeout(() => {
                this.pfLoading = false;
                const pc = this.pfPendingComments;
                if (pc && pc.task == this.pfTask) { this.pfPendingComments = null; this.setComments(pc.list); }
                else if (Array.isArray(d.comments)) this.setComments(d.comments);
                // Unterricht: beim Laden schon gesperrt (Lehrkraft bearbeitet gerade)
                if (this.pfLearn && typeof d.lockText == "string" && d.lockText) { this.pfLockText = d.lockText.slice(0, 200); this.renderProjectTitle(); }
            }, 300);
        }
        if (this.pfObserve) this.toast("Live-Ansicht: Der Code aktualisiert sich von selbst. Ausführen geht, ändern nicht.", "info", 4000);
        else if (this.pfReadonly) this.toast("Nur ansehen: Du kannst den Code ausführen, Änderungen werden nicht gespeichert.", "info", 4000);
    }

    /** „In JPad übernehmen“ aus dem Lernpfad: Klasse als eigene Datei (gleichnamige Datei auf Wunsch ersetzen) */
    /**
     * „In JPad übernehmen“ aus dem Lernpfad:
     * - neue Klasse → neuer Reiter mit dem Klassennamen (gibt es ihn schon: fragen, ob ersetzt werden soll)
     * - Teil des Hauptprogramms → unten an das Hauptprogramm anhängen, mit zwei Leerzeilen Abstand
     *   (steht der Code dort schon, wird nichts doppelt eingefügt)
     */
    private async codeFromLernpfad(code: string) {
        code = code.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
        const norm = (s: string) => s.replace(/\r\n?/g, "\n").split("\n").map(l => l.replace(/\s+$/, "")).join("\n").trim();
        // Geänderten Code gleich neu übersetzen und merken – sonst lief ▶ noch mit dem alten Stand, bis jemand tippte
        const show = (f: GUIFile, msg: string) => {
            f.setSaved(false);
            this.main.getCompiler()?.setFiles(this.main.getFiles());
            this.main.getCompiler()?.triggerCompile();
            this.markModified();
            this.main.setFileActive(f); this.setView("code"); this.toast(msg, "check", 3200);
        };
        const files = this.main.getFiles();
        const m = code.match(/\b(?:class|interface|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/);
        if (m) {
            const existing = files.find(f => f.name.toLowerCase() == (m[1] + ".java").toLowerCase());
            if (existing) {
                if (norm(existing.getText()) == norm(code)) { show(existing, `„${m[1]}“ ist schon auf dem neuesten Stand.`); return; }
                const ok = await this.dialogs.confirm({ title: `${m[1]} ersetzen?`, text: `Es gibt schon die Datei „${m[1]}“. Soll ihr Inhalt durch den Code aus dem Lernpfad ersetzt werden?`, confirm: "Ersetzen" });
                if (!ok) return;
                existing.setText(code + "\n");
                show(existing, `„${m[1]}“ aus dem Lernpfad übernommen.`);
                return;
            }
            const file = this.main.createFile(this.nameForPastedCode(code) + ".java", code + "\n");
            show(file, `Neue Klasse „${m[1]}“ aus dem Lernpfad.`);
            return;
        }
        // Hauptprogramm: Reiter „Hauptprogramm“, sonst die erste Datei ohne Klasse
        const isMain = (f: GUIFile) => /^hauptprogramm\.java$/i.test(f.name);
        const main = files.find(isMain) ?? files.find(f => !/\b(?:class|interface|enum)\s+[A-Za-z_]/.test(f.getText()));
        if (!main) {
            const file = this.main.createFile("Hauptprogramm.java", code + "\n");
            show(file, "Neues Hauptprogramm mit dem Code aus dem Lernpfad.");
            return;
        }
        const old = main.getText().replace(/\s+$/, "");
        const label = main.name.replace(/\.java$/, "");
        if (norm(old).includes(norm(code))) { show(main, `Der Code steht schon in „${label}“.`); return; }
        main.setText((old ? old + "\n\n\n" : "") + code + "\n");
        show(main, `Code unten im „${label}“ ergänzt.`);
    }

    async removeLernpfad() {
        const ok = await this.dialogs.confirm({
            title: "Lernpfad entfernen?",
            text: "Der Lernpfad wird aus diesem Projekt entfernt. Der Code bleibt erhalten.",
            confirm: "Entfernen"
        });
        if (!ok) return;
        await this.store.writeLernpfad(this.project.id, null);
        this.showLernpfad(null);
        this.markModified();
        this.renderSettings();
        this.toast("Lernpfad entfernt.", "check");
    }

    /**
     * Meldet die eigenen Sprites des Projekts bei Compiler und Grafik an (Code von Martin Pabst)
     * und kompiliert neu, damit SpriteLibrary.<Name> sofort bekannt ist.
     */
    async applyUserSprites(zip: Uint8Array | null) {
        try {
            await new SpritesheetData().initializeSpritesheetForWorkspace(this.main.getCurrentWorkspace(), this.main, zip ?? undefined);
        } catch (e) {
            console.error("Eigene Sprites konnten nicht geladen werden", e);
        }
        this.main.getCompiler()?.triggerCompile();
    }

    /**
     * Projekt als JSON-Datei sichern. Aus dem Lernpfad-Editor („Als JPad-Projekt exportieren“) kommt der
     * bearbeitete Lernpfad mit; die Datei heißt dann nach dem Lernpfad: JPad-Titel.json.
     */
    async exportProject(o: { lernpfadHtml?: string, title?: string } = {}) {
        this.main.flush();
        const files: ProjectFile[] = this.main.getFiles().map(f => ({ name: f.name, text: f.getText() }));
        let exported;
        try {
            exported = await WorkspaceExporter.exportWorkspace(this.main.getCurrentWorkspace());
            exported.name = this.project.name;
        } catch (e) {
            exported = ProjectStore.toExportedWorkspace(this.project.name, files);
        }
        try {
            const zip = await this.store.readSpritesheet(this.project.id);
            if (zip) exported.spritesheetBase64 = bytesToBase64(zip);
        } catch (e) { console.error(e); }
        const lp = o.lernpfadHtml ?? this.lernpfadHtml;
        if (lp) (exported as any).lernpfadHtml = lp;
        if (o.title) exported.name = o.title;
        const json = JSON.stringify(exported, undefined, 2);
        const filename = o.lernpfadHtml
            ? "JPad-" + ((o.title || this.project.name).replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae")
                .replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "Projekt") + ".json"
            : this.project.name.replace(/[\\/:*?"<>|]/g, "_") + ".json";
        const file = new File([json], filename, { type: "application/json" });

        let done = false;
        const nav: any = navigator;
        if (nav.canShare && nav.canShare({ files: [file] })) {
            try {
                await nav.share({ files: [file], title: this.project.name });
                done = true;
            } catch (e: any) {
                if (e && e.name == "AbortError") return; // Teilen abgebrochen
            }
        }
        if (!done) {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(file);
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        }
        if (o.lernpfadHtml) { this.toast(`„${filename}“ exportiert – Lernpfad mit dem Code des Projekts.`, "check", 4000); return; }
        this.project.exported = Date.now();
        this.store.update(this.project.id, { exported: this.project.exported, modified: this.project.modified });
        this.renderProjectTitle();
        this.toast(`„${filename}“ gesichert.`, "check");
    }

    async importProject(file: File) {
        try {
            const text = await file.text();
            const { name, files, spritesheetBase64, lernpfadHtml } = ProjectStore.parseImport(text, file.name);
            const p = this.store.createInfo(name);
            p.exported = p.modified;
            this.store.update(p.id, { exported: p.modified });
            await this.store.writeFiles(p.id, files);
            if (spritesheetBase64) {
                try { await this.store.writeSpritesheet(p.id, base64ToBytes(spritesheetBase64)); }
                catch (e) { console.error("Spritesheet der Projektdatei ist beschädigt", e); }
            }
            if (lernpfadHtml) await this.store.writeLernpfad(p.id, lernpfadHtml);
            this.closeDrawer();
            this.toast(`„${p.name}“ geöffnet.`, "check");
            this.switchToProject(p.id);
        } catch (e: any) {
            this.dialogs.alert({ title: "Datei lässt sich nicht öffnen", text: e?.message || String(e) });
        }
    }

    // =====================================================================
    // Menü & Einstellungen
    // =====================================================================

    openDrawer() {
        this.main.flush();
        this.renderProjectList();
        this.renderSettings();
        this.root.classList.add("drawer-open");
        this.el.drawer.removeAttribute("inert");
        (<HTMLElement>this.el.drawerClose).focus({ preventScroll: true });
    }

    closeDrawer() {
        this.root.classList.remove("drawer-open");
        this.el.drawer.setAttribute("inert", "");
    }

    /** Spaltenaufteilung im Querformat (siehe applyLayout), im Browser gemerkt */
    getViewState(): ViewState {
        try {
            const v = JSON.parse(localStorage.getItem("jpadblox.view") || "null");
            const modes = ["normal", "editorWide", "editorFull", "infoWide", "infoFull"];
            if (v && modes.includes(v.mode)) return { mode: v.mode, blocksWide: !!v.blocksWide, before: v.before };
        } catch (e) { }
        return { mode: "normal", blocksWide: false };
    }

    setViewState(v: ViewState) {
        try { localStorage.setItem("jpadblox.view", JSON.stringify(v)); } catch (e) { }
    }

    getThemeChoice(): ThemeChoice {
        try { return <ThemeChoice>(localStorage.getItem("jpad.theme") || "auto"); } catch (e) { return "auto"; }
    }

    // ----- Themes (Auswahl im Menü „Darstellung“), jeweils hell und dunkel -----

    getSkin(): Skin {
        try {
            const s = localStorage.getItem("jpadblox.skin");
            // früher Theme „Tiny“, jetzt Standard mit Schalter „Tiny“ (gilt für jedes Theme)
            if (s == "tiny") {
                if (localStorage.getItem("jpadblox.tiny") == null) localStorage.setItem("jpadblox.tiny", "1");
                localStorage.setItem("jpadblox.skin", "default");
                return "default";
            }
            // früher „candy“ (Bonbon), jetzt das flache Theme
            return s == "candy" ? "flat" : SKINS.some(k => k.id == s) ? <Skin>s : "default";
        } catch (e) { return "default"; }
    }

    /** Schalter „Tiny“: kleine Knöpfe, Reiter, Bausteine und Leisten für jedes Theme. Ohne eigene Wahl an auf
     *  Touch-Geräten mit kurzer Bildschirmseite unter 1000 px – also allen iPads außer 13″ (und iPhones). */
    tiny(): boolean {
        try {
            this.getSkin(); // altes Theme „Tiny“ übernehmen
            const v = localStorage.getItem("jpadblox.tiny");
            if (v != null) return v == "1";
        } catch (e) { }
        return matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 1000;
    }
    setTiny(on: boolean) {
        try { localStorage.setItem("jpadblox.tiny", on ? "1" : "0"); } catch (e) { }
        this.applyTiny();
        this.alignBulbSoon();
        requestAnimationFrame(() => this.editor?.view.requestMeasure());
    }
    applyTiny() {
        const on = this.tiny();
        if (on) document.documentElement.dataset.tiny = "true"; else delete document.documentElement.dataset.tiny;
        this.el.tinySwitch?.setAttribute("aria-checked", String(on));
    }

    setSkin(skin: Skin) {
        try { localStorage.setItem("jpadblox.skin", skin); } catch (e) { }
        this.applyTheme(this.getThemeChoice());
        this.renderSkinButton();
        this.alignBulbSoon();
        requestAnimationFrame(() => this.editor?.view.requestMeasure());
    }

    /** Das Symbol zeigt, was beim nächsten Tippen kommt. */
    // ------------------------------------------------ Ganz schmale Bausteinleiste

    // ------------------------------------------------ Griff zwischen Editor und Ansicht (Breite frei ziehen)

    /** Gemerkte Breite der Ansicht (Anteil an der Breite des Hauptbereichs) – mit und ohne Lernpfad getrennt */
    private sideWidthKey() { return this.root.dataset.lernpfad ? "jpadblox.sideW.lp" : "jpadblox.sideW"; }
    private sideWidth(): number | null {
        try { const f = parseFloat(localStorage.getItem(this.sideWidthKey()) ?? ""); return f > 0 && f < 1 ? f : null; } catch (e) { return null; }
    }
    /** Spaltenbreite der Ansicht ins Gitter schreiben (ohne gemerkten Wert: mit Lernpfad so breit wie der Editor, sonst 20 %) */
    applySideWidth(f: number | null = this.sideWidth()) {
        const main = this.root.querySelector<HTMLElement>(".jp-main");
        if (!main) return;
        const col = f == null ? (this.root.dataset.lernpfad ? "minmax(0, 1fr)" : "20%")
            // nie schmaler als 240 px und immer genug Platz für Bausteine und Editor
            : `max(240px, min(${(f * 100).toFixed(2)}%, calc(100% - 520px)))`;
        main.style.setProperty("--side-col", col);
        this.placeSplitHandleSoon();
    }

    private handleFrame = 0;
    placeSplitHandleSoon() {
        cancelAnimationFrame(this.handleFrame);
        this.handleFrame = requestAnimationFrame(() => this.placeSplitHandle());
    }

    /** Griff mittig in die Lücke zwischen Editor und Ansicht setzen (nur nebeneinander, beide sichtbar) */
    private placeSplitHandle() {
        const h = this.el.splitHandle, main = this.root.querySelector<HTMLElement>(".jp-main");
        const sideEl = this.root.querySelector(".jp-pane-side"), codeEl = this.root.querySelector(".jp-pane-code");
        if (!h || !main || !sideEl || !codeEl) return;
        const side = sideEl.getBoundingClientRect(), code = codeEl.getBoundingClientRect();
        const show = this.root.dataset.layout == "split" && this.root.dataset.cols == "default" && side.width > 0 && code.width > 0;
        h.hidden = !show;
        if (!show) return;
        const m = main.getBoundingClientRect();
        const mirror = this.root.dataset.mirror == "true";
        const x = mirror ? (side.right + code.left) / 2 : (code.right + side.left) / 2;
        h.style.left = (x - m.left) + "px";
        h.style.top = (side.top - m.top) + "px";
        h.style.height = side.height + "px";
    }

    private wireSplitHandle() {
        const h = this.el.splitHandle;
        let drag: number | null = null, frac: number | null = null, lastTap = 0;
        const fracAt = (x: number) => {
            const main = this.root.querySelector<HTMLElement>(".jp-main")!, m = main.getBoundingClientRect();
            const cs = getComputedStyle(main);
            const left = m.left + parseFloat(cs.paddingLeft), right = m.right - parseFloat(cs.paddingRight);
            const inner = right - left;
            const mirror = this.root.dataset.mirror == "true";
            const sideW = (mirror ? x - left : right - x) - 5;   // halbe Lücke
            const blocks = this.root.querySelector(".jp-pane-blocks")!.getBoundingClientRect().width;
            const max = inner - blocks - 20 - 300;               // Editor mindestens 300 px
            return Math.max(240, Math.min(max, sideW)) / inner;
        };
        h.addEventListener("pointerdown", e => {
            e.preventDefault();
            const now = Date.now();
            if (now - lastTap < 350) {   // Doppeltippen: Standardbreite
                try { localStorage.removeItem(this.sideWidthKey()); } catch (err) { }
                this.applySideWidth(null);
                window.dispatchEvent(new Event("resize"));
                lastTap = 0;
                return;
            }
            lastTap = now;
            drag = e.pointerId;
            h.setPointerCapture(e.pointerId);
            this.root.classList.add("is-resizing");
        });
        h.addEventListener("pointermove", e => {
            if (drag == null || e.pointerId != drag) return;
            frac = fracAt(e.clientX);
            this.applySideWidth(frac);
        });
        const end = (e: PointerEvent) => {
            if (drag == null || e.pointerId != drag) return;
            drag = null;
            this.root.classList.remove("is-resizing");
            if (frac != null) { try { localStorage.setItem(this.sideWidthKey(), String(frac)); } catch (err) { } }
            frac = null;
            window.dispatchEvent(new Event("resize"));   // Ausgabe, Diagramm usw. passen sich an
        };
        h.addEventListener("pointerup", end);
        h.addEventListener("pointercancel", end);
    }

    /**
     * Standard (Rechtshänder): Lernpfad/Ausgabe/Diagramm links, Code in der Mitte, Bausteinleiste am rechten Rand
     * (data-mirror="true"). Schalter „Lefty“ (gemerkt in jpadblox.lefty): Bausteine links, Ansicht rechts.
     */
    private mirrored(): boolean {
        try { return localStorage.getItem("jpadblox.lefty") != "1"; } catch (e) { return true; }
    }
    private setMirror(on: boolean) {
        try { localStorage.setItem("jpadblox.lefty", on ? "0" : "1"); } catch (e) { }
        this.root.dataset.mirror = String(on);
        this.applyLayout?.();
    }

    /** Farbige Blöcke im Editor (BlockBackground.ts), standardmäßig an; gemerkt in jpadblox.blockBg */
    private blockBg(): boolean {
        try { return localStorage.getItem("jpadblox.blockBg") != "0"; } catch (e) { return true; }
    }
    private setBlockBg(on: boolean) {
        try { localStorage.setItem("jpadblox.blockBg", on ? "1" : "0"); } catch (e) { }
        this.root.dataset.blockbg = String(on);
        this.el.blockBgSwitch.setAttribute("aria-checked", String(on));
    }

    private blocksTiny(): boolean {
        try { return localStorage.getItem("jpadblox.blocksTiny") == "1"; } catch (e) { return false; }
    }

    private setBlocksTiny(on: boolean) {
        try { localStorage.setItem("jpadblox.blocksTiny", on ? "1" : "0"); } catch (e) { }
    }

    // ------------------------------------------------ Kompakte Ansicht (Kopfzeilen zugeklappt)

    private loadCompact(): boolean {
        try { return localStorage.getItem("jpadblox.compact") == "1"; } catch (e) { return false; }
    }

    /**
     * JPadBlox: Kopfzeile, Dateireiter, Bausteine-Kopf und Umschalter der rechten Ansicht zuklappen.
     * Knöpfe, Reiter und Umschalter bleiben als antippbare Striche erhalten (siehe CSS [data-compact]).
     */
    setCompact(on: boolean) {
        this.root.dataset.compact = String(on);
        try { localStorage.setItem("jpadblox.compact", on ? "1" : "0"); } catch (e) { }
        const b = this.el.collapseBtn;
        const label = on ? "Kopfzeilen wieder aufklappen" : "Kopfzeilen zuklappen: mehr Platz für Code (Knöpfe und Reiter bleiben als Striche antippbar)";
        b.innerHTML = icon(on ? "foldDown" : "foldUp");
        b.setAttribute("aria-label", label);
        b.setAttribute("aria-pressed", String(on));
        b.title = label;
        b.dataset.tip = label;
        this.alignBulbSoon();
        requestAnimationFrame(() => this.editor?.view.requestMeasure());
    }

    /** Auswahl im Menü: gewähltes Theme markieren */
    renderSkinButton() {
        const s = this.getSkin();
        this.el.skinPicker?.querySelectorAll<HTMLElement>("[data-skin-choice]").forEach(b =>
            b.setAttribute("aria-pressed", String(b.dataset.skinChoice == s)));
    }

    effectiveTheme(): "light" | "dark" {
        const skin = this.getSkin();
        const c = this.getThemeChoice();
        if (c == "auto") return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        return c;
    }

    setThemeChoice(c: ThemeChoice) {
        try { localStorage.setItem("jpad.theme", c); } catch (e) { }
        this.applyTheme(c);
        this.renderSettings();
    }

    applyTheme(c: ThemeChoice) {
        document.documentElement.dataset.theme = c;
        const skin = this.getSkin();
        if (skin == "default") delete document.documentElement.dataset.skin;
        else {
            document.documentElement.dataset.skin = skin;
            loadSkinFonts();
        }
        const eff = this.effectiveTheme();
        document.documentElement.dataset.effective = eff;
        const ide = this.root.querySelector<HTMLDivElement>(".jp-ide");
        if (ide) new ThemeManager(ide).switchTheme(eff);
        if (this.el.variables) new ThemeManager(<HTMLDivElement>this.el.variables).switchTheme(eff);
        const meta = document.querySelectorAll('meta[name="theme-color"]');
        const bar = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
        meta.forEach(m => m.setAttribute("content", bar || (eff == "dark" ? "#151922" : "#F3F5F9")));
    }

    getFontSize(): number {
        // iPad (Touch, kein Handy): standardmäßig zwei Stufen kleiner
        const touch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 1;
        const def = touch && Math.min(screen.width, screen.height) >= 600 ? 14 : 16;
        try { return parseInt(localStorage.getItem("jpad.fontSize") || "") || def; } catch (e) { return def; }
    }

    changeFontSize(delta: number) {
        const size = Math.max(12, Math.min(24, this.getFontSize() + delta));
        try { localStorage.setItem("jpad.fontSize", String(size)); } catch (e) { }
        this.editor?.setFontSize(size);
        this.renderSettings();
    }

    getSpeedIndex(): number {
        try {
            const v = localStorage.getItem("jpad.speed");
            return v == null ? 3 : Math.max(0, Math.min(SPEEDS.length - 1, parseInt(v)));
        } catch (e) { return 3; }
    }

    getSpeed() { return SPEEDS[this.getSpeedIndex()].value; }

    setSpeedIndex(i: number) {
        try { localStorage.setItem("jpad.speed", String(i)); } catch (e) { }
        this.main?.programControlButtons?.speedControl.setSpeedInStepsPerSecond(SPEEDS[i].value);
        this.renderSettings();
    }

    renderSettings() {
        this.el.lernpfadRemoveBtn.hidden = !this.lernpfadHtml;
        this.el.lernpfadEditBtn.querySelector("span")!.textContent = this.editorOpen ? "Lernpfad-Editor schließen" : (pathfinderDoc(this.lernpfadHtml) ? "Lernpfad bearbeiten (PathFinder)" : "Lernpfad-Editor (PathFinder)");
        this.el.lernpfadAddBtn.querySelector("span")!.textContent = this.lernpfadHtml ? "Lernpfad ersetzen" : "Lernpfad einbetten";
        const c = this.getThemeChoice();
        this.el.themeSwitch.querySelectorAll<HTMLElement>("[data-theme-choice]").forEach(b =>
            b.setAttribute("aria-pressed", String(b.dataset.themeChoice == c)));
        this.el.fontSizeLabel.textContent = this.getFontSize() + " pt";
        const s = this.getSpeedIndex();
        this.el.speedSwitch.querySelectorAll<HTMLElement>("[data-speed]").forEach(b =>
            b.setAttribute("aria-pressed", String(parseInt(b.dataset.speed!) == s)));
    }

    // =====================================================================
    // Hinweise
    // =====================================================================

    private toastTimer: any;
    /**
     * Kopiert den Quelltext in die Zwischenablage – alle Dateien nacheinander
     * (Reihenfolge wie die Reiter) oder nur die geöffnete Datei.
     */
    async copyCode(all: boolean) {
        this.main.flush();
        const files = all ? this.main.getFiles() : [this.main.getActiveFile()].filter(f => f != null) as GUIFile[];
        if (files.length == 0) return;
        const text = files.map(f => f.getText().replace(/\s+$/, "")).join("\n\n") + "\n";
        const ok = await copyToClipboard(text);
        const hint = "Füge den Code woanders wieder ein (z.B. bei einer Abgabe in einem Lernkurs).";
        if (!ok) {
            this.toast("Kopieren hat nicht geklappt. Markiere den Code im Editor und kopiere ihn von Hand.", "info", 5000);
        } else if (all) {
            this.toast("Code aller Dateien in die Zwischenablage kopiert. " + hint, "copyAll", 5000);
        } else {
            this.toast(`Code der Datei „${files[0].name.replace(/\.java$/, "")}“ in die Zwischenablage kopiert. ` + hint, "copyFile", 5000);
        }
    }

    private hintTimer: any;
    /** Kurzer, dezenter Hinweis unten (ohne Symbol, verschwindet schnell) */
    hint(text: string, duration: number = 1800) {
        let h = this.root.querySelector<HTMLElement>(".jp-tapnote");
        if (!h) {
            h = document.createElement("div");
            h.className = "jp-tapnote";
            h.setAttribute("role", "status");
            this.root.appendChild(h);
        }
        h.textContent = text;
        h.classList.add("is-visible");
        clearTimeout(this.hintTimer);
        this.hintTimer = setTimeout(() => h!.classList.remove("is-visible"), duration);
    }

    toast(text: string, iconName: string = "info", duration: number = 3200) {
        let t = this.root.querySelector<HTMLElement>(".jp-toast");
        if (!t) {
            t = document.createElement("div");
            t.className = "jp-toast";
            t.setAttribute("role", "status");
            this.root.appendChild(t);
        }
        t.innerHTML = icon(iconName) + `<span>${escapeHtml(text)}</span>`;
        t.classList.add("is-visible");
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => t!.classList.remove("is-visible"), duration);
    }
}

/** Zwischenablage mit Rückfall für ältere Browser (z. B. ohne Clipboard-API im http-Betrieb). */
async function copyToClipboard(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (e) { /* weiter mit dem Rückfall */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.fontSize = "16px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { }
    ta.remove();
    return ok;
}
