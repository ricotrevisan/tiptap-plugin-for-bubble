import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Window } from "happy-dom";

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(libRoot, "..");
const window = new Window({ url: "https://example.test" });
Object.assign(globalThis, {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    ShadowRoot: window.ShadowRoot, MutationObserver: window.MutationObserver,
    DOMParser: window.DOMParser, getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: callback => setTimeout(() => callback(Date.now()), 0),
    cancelAnimationFrame: clearTimeout,
});
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
await import(pathToFileURL(resolve(libRoot, "dist.js")));

const source = name => readFileSync(resolve(root, `src/elements/tiptap-AAC/${name}.js`), "utf8");
const initialize = new Function("instance", "context", "setTimeout", "clearTimeout", "setInterval", "clearInterval", source("initialize"));
const update = new Function("instance", "properties", "context", source("update"));
const metadata = JSON.parse(readFileSync(resolve(root, "src/elements/tiptap-AAC/AAC.json"), "utf8"));
const defaults = Object.fromEntries(Object.values(metadata.fields).map(field => [field.name, field.default_val]));

// Deterministic plugin clock; the real editor/provider keep their own async lifecycle.
function makeClock() {
    let now = 0, sequence = 0;
    const timers = new Map();
    const delays = [];
    function schedule(callback, delay = 0, interval = false) {
        const id = ++sequence;
        timers.set(id, { callback, at: now + delay, delay, interval });
        if (!interval && delay >= 1000) delays.push(delay);
        return id;
    }
    return {
        timers, delays, schedule,
        cancel: id => timers.delete(id),
        advance(ms) {
            const end = now + ms;
            for (;;) {
                const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                const [id, timer] = next;
                now = timer.at;
                if (timer.interval) timer.at += timer.delay;
                else timers.delete(id);
                timer.callback();
            }
            now = end;
        },
    };
}

const providers = [];
const RealProvider = window.tiptap.HocuspocusProvider;
class Provider extends RealProvider {
    constructor(options) {
        // Exercise real SDK ownership/disposal, without opening a remote connection.
        super({ ...options, autoConnect: false, WebSocketPolyfill: window.WebSocket });
        this.options = options;
        this.destroyCalls = 0;
        this.documentDestroyCalls = 0;
        this.socketDestroyCalls = 0;
        this.awarenessDestroyCalls = 0;
        this.document.on("destroy", () => this.documentDestroyCalls++);
        this.configuration.websocketProvider.on("destroy", () => this.socketDestroyCalls++);
        this.awareness.on("destroy", () => this.awarenessDestroyCalls++);
        providers.push(this);
    }
    destroy() {
        this.destroyCalls++;
        // Teardown may synchronously deliver queued provider callbacks.
        this.options.onAuthenticationFailed({ reason: "destroy callback" });
        this.options.onAuthenticated();
        this.options.onConnect();
        super.destroy();
    }
}
window.tiptap.HocuspocusProvider = Provider;

async function makeHarness(overrides = {}) {
    const canvas = document.createElement("div");
    document.body.appendChild(canvas);
    const clock = makeClock(), states = new Map(), events = [], messages = [];
    const instance = {
        data: {},
        canvas: { 0: canvas, css() {}, append: node => canvas.appendChild(node), parent: () => ({ length: 0 }), height() {} },
        publishState: (name, value) => states.set(name, value), triggerEvent: name => events.push(name),
        publishAutobinding() {}, canUploadFile: () => true, uploadFile() {},
    };
    const context = { reportDebugger: message => messages.push(String(message)) };
    initialize(instance, context, clock.schedule, clock.cancel,
        (callback, delay) => clock.schedule(callback, delay, true), clock.cancel);
    const properties = {
        ...defaults, initialContent: "<p>Seed</p>", content_is_json: false, isEditable: true,
        collab_active: true, collabProvider: "custom", collab_url: "wss://example.test",
        collab_app_id: "app", collab_doc_id: "doc-fixture", collab_jwt: "token-fixture",
        ...overrides,
        bubble: { auto_binding: () => false, fit_height: () => false, font_size: () => 16,
            font_color: () => "#111111", font_face: () => "Arial:400" },
    };
    const h = {
        instance, properties, states, events, messages, clock, canvas,
        async change(values = {}) {
            Object.assign(properties, values);
            update(instance, properties, context);
            await window.happyDOM.whenAsyncComplete();
        },
        async advance(ms) { clock.advance(ms); await window.happyDOM.whenAsyncComplete(); },
        close() { instance.data.teardownEditor("test complete"); canvas.remove(); },
    };
    await h.change();
    return h;
}


// DEF-2259 drill 2026-12-03: while collaborating, the editor's Bubble field kept changing; then
// the collab provider was switched and the first login on the new provider failed. The retry
// seeded the new (empty) shared document from the page-load content, losing every save made
// since. A switched, never-synced document must be seeded from the current field.
const warn = console.warn;
try {
    console.warn = () => {};
    for (const failFirstLogin of [true, false]) {
        const h = await makeHarness({ collabProvider: "tiptap", initialContent: "<p>Seed</p>" });
        const first = h.instance.data.provider;
        first.options.onAuthenticated();
        first.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), /Seed/);

        // Saves reach the Bubble field while the editor collaborates.
        await h.change({ initialContent: "<p>Seed typed later</p>" });
        assert.match(h.instance.data.editor.getHTML(), /Seed/, "a collaborating editor keeps showing the shared document");

        // Switch provider (Tiptap Cloud -> custom Hocuspocus), same document name.
        await h.change({ collabProvider: "custom", collab_url: "wss://other.test" });
        let provider = h.instance.data.provider;
        assert.notEqual(provider, first);
        if (failFirstLogin) {
            provider.options.onAuthenticationFailed({ reason: "token signed for the other provider" });
            await h.advance(1000);
            assert.notEqual(h.instance.data.provider, provider, "retried after the failed login");
            provider = h.instance.data.provider;
        }
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), /Seed typed later/,
            `seeded from the current field (failFirstLogin=${failFirstLogin}), got ${h.instance.data.editor.getHTML()}`);
        h.close();
    }

    // The field changes between setup and the first sync of an empty shared document: seed the
    // latest value. A field cleared before the first sync seeds nothing.
    for (const [later, expected] of [["<p>Changed before sync</p>", /Changed before sync/], ["", /^<p><\/p>$/]]) {
        const h = await makeHarness({ collabProvider: "custom", initialContent: "<p>Old</p>" });
        await h.change({ initialContent: later });
        const provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), expected, `field "${later}" before sync`);
        h.close();
    }

    // A document that synced, then was cleared while offline, is not reseeded from the field by
    // a retry: the user's deletion stands.
    {
        const h = await makeHarness({ collabProvider: "custom", initialContent: "<p>Seed</p>" });
        const provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), /Seed/);
        provider.options.onDisconnect();
        h.instance.data.editor.commands.clearContent();
        provider.options.onAuthenticationFailed({ reason: "expired" });
        await h.advance(1000);
        const retry = h.instance.data.provider;
        assert.notEqual(retry, provider);
        retry.options.onAuthenticated();
        retry.options.onSynced();
        await h.advance(0);
        assert.doesNotMatch(h.instance.data.editor.getHTML(), /Seed/, "deleted text is not resurrected");
        h.close();
    }

    // Leaving room A for B and coming back: A's "has synced" marker does not survive, so a failed
    // login on A seeds the current field.
    {
        const h = await makeHarness({ collabProvider: "custom", collab_doc_id: "room-a", initialContent: "<p>A first</p>" });
        let provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        await h.change({ collab_doc_id: "room-b" });
        await h.change({ collab_doc_id: "room-a", initialContent: "<p>Back to A</p>" });
        provider = h.instance.data.provider;
        provider.options.onAuthenticationFailed({ reason: "expired" });
        await h.advance(1000);
        provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), /Back to A/, "returning to A seeds the current field");
        h.close();
    }

    // Once the field has been seen, its current value wins even when it is undefined or invalid:
    // page-load content is never seeded. (Invalid JSON makes setup refuse to build an editor.)
    for (const [start, props, label] of [
        [{ initialContent: "<p>Page load</p>" }, { initialContent: undefined }, "undefined"],
        [{ content_is_json: true, initialContent: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Page load" }] }] }) },
            { initialContent: "{not json" }, "invalid JSON"],
    ]) {
        const h = await makeHarness({ collabProvider: "custom", ...start });
        let provider = h.instance.data.provider;
        await h.change(props);
        provider.options.onAuthenticationFailed({ reason: "expired" });
        await h.advance(1000);
        provider = h.instance.data.provider;
        if (label === "undefined") assert.ok(provider, "undefined field still builds the retry editor");
        if (provider) {
            provider.options.onAuthenticated();
            provider.options.onSynced();
            await h.advance(0);
        }
        assert.doesNotMatch(h.instance.data.editor?.getHTML() ?? "", /Page load/, `${label}: page-load content is not seeded`);
        h.close();
    }

    // A shared document that already had content at first sync is never seeded later, even after
    // a user clears it.
    {
        const h = await makeHarness({ collabProvider: "custom", initialContent: "" });
        const provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        h.instance.data.editor.commands.insertContent("<p>Already shared</p>");
        provider.options.onSynced();
        await h.advance(0);
        await h.change({ initialContent: "<p>Later field value</p>" });
        h.instance.data.editor.commands.clearContent();
        provider.options.onSynced();
        await h.advance(0);
        assert.doesNotMatch(h.instance.data.editor.getHTML(), /Later field value/, "a cleared shared document stays cleared");
        h.close();
    }

    // Room B selected without credentials (setup never runs), then back to A: A's marker is gone.
    {
        const h = await makeHarness({ collabProvider: "custom", collab_doc_id: "room-a", initialContent: "<p>A first</p>" });
        let provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        await h.change({ collab_doc_id: "room-b", collab_jwt: "" });
        await h.change({ collab_doc_id: "room-a", collab_jwt: "token-fixture", initialContent: "<p>Back to A again</p>" });
        provider = h.instance.data.provider;
        provider.options.onAuthenticationFailed({ reason: "expired" });
        await h.advance(1000);
        provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.match(h.instance.data.editor.getHTML(), /Back to A again/, "returning to A via a room without credentials seeds the field");
        h.close();
    }

    // Undefined or invalid field before the running editor's first sync: nothing stale is seeded.
    for (const [start, props, label] of [
        [{ initialContent: "<p>Page load</p>" }, { initialContent: undefined }, "undefined"],
        [{ content_is_json: true, initialContent: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Page load" }] }] }) },
            { initialContent: "{not json" }, "invalid JSON"],
    ]) {
        const h = await makeHarness({ collabProvider: "custom", ...start });
        const provider = h.instance.data.provider;
        await h.change(props);
        assert.equal(h.instance.data.provider, provider, `${label}: same editor`);
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        assert.doesNotMatch(h.instance.data.editor.getHTML(), /Page load/, `${label} before first sync: page-load content is not seeded`);
        h.close();
    }

    // Both empty at first sync, then the user types and clears before the field arrives: the field
    // is not poured into the cleared document.
    {
        const h = await makeHarness({ collabProvider: "custom", initialContent: "" });
        const provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        h.instance.data.editor.commands.insertContent("<p>typed</p>");
        h.instance.data.editor.commands.clearContent(true);
        await h.change({ initialContent: "<p>Field arrives later</p>" });
        provider.options.onSynced();
        await h.advance(0);
        assert.doesNotMatch(h.instance.data.editor.getHTML(), /Field arrives later/, "a touched document is not seeded later");
        h.close();
    }

    // Same, but the typing happens while disconnected and the field arrives before reconnecting.
    {
        const h = await makeHarness({ collabProvider: "custom", initialContent: "" });
        const provider = h.instance.data.provider;
        provider.options.onAuthenticated();
        provider.options.onSynced();
        await h.advance(0);
        provider.options.onDisconnect();
        h.instance.data.editor.commands.insertContent("<p>typed offline</p>");
        h.instance.data.editor.commands.clearContent(true);
        await h.change({ initialContent: "<p>Field while offline</p>" });
        provider.options.onSynced();
        await h.advance(0);
        assert.doesNotMatch(h.instance.data.editor.getHTML(), /Field while offline/, "offline edits end the seed wait too");
        h.close();
    }
    console.log("collaboration-switch-seed: ok");
} finally {
    console.warn = warn;
}
