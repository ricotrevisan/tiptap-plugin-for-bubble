import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Window } from "happy-dom";

const libRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(libRoot, "..");
const window = new Window({ url: "https://example.test" });
Object.assign(globalThis, {
    window, document: window.document, Node: window.Node, Element: window.Element, ClipboardEvent: window.ClipboardEvent, HTMLElement: window.HTMLElement,
    ShadowRoot: window.ShadowRoot, MutationObserver: window.MutationObserver, DOMParser: window.DOMParser,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: callback => setTimeout(() => callback(Date.now()), 0),
    cancelAnimationFrame: clearTimeout,
});
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
await import(pathToFileURL(resolve(libRoot, "dist.js")));

const elementRoot = resolve(root, "src/elements/tiptap-AAC");
const source = name => readFileSync(resolve(elementRoot, `${name}.js`), "utf8");
const initialize = new Function("instance", "context", source("initialize"));

const metadata = JSON.parse(readFileSync(resolve(elementRoot, "AAC.json"), "utf8"));
const defaults = Object.fromEntries(Object.values(metadata.fields).map(field => [field.name, field.default_val]));

async function makeEditor(ext_table) {
    const canvas = document.body.appendChild(document.createElement("div"));
    const instance = {
        data: {}, canvas: { css() {}, append: node => canvas.appendChild(node), parent: () => ({ length: 0 }), height() {} },
        publishState() {}, triggerEvent() {}, publishAutobinding() {}, canUploadFile: () => true, uploadFile() {},
    };
    const context = { reportDebugger: console.warn };
    initialize(instance, context);
    instance.data.setupEditor({
        ...defaults, ext_table, initialContent: "<p></p>", content_is_json: false, isEditable: true, collab_active: false,
        bubble: { auto_binding: () => false, fit_height: () => false, font_size: () => 16, font_color: () => "#111", font_face: () => "Arial:400" },
    }, context);
    await window.happyDOM.whenAsyncComplete();
    return instance.data.editor;
}

const markdown = [
    "| Etapa | Cantidad | Conversión vs etapa anterior |",
    "| :----- | -------: | :------------------------: |",
    "| **Invitaciones** enviadas | 484 | — |",
    "| Aceptadas \\| sí | 129 | 26,7% |",
].join("\r\n");
const editor = await makeEditor(true);
editor.commands.setContent("<ul><li><p>Next actions?</p><ul><li><p></p></li></ul></li></ul>");
editor.commands.setTextSelection(editor.state.doc.firstChild.nodeSize - 5);
assert.equal(editor.state.selection.$from.depth, 5);
editor.view.pasteText(markdown);
const table = editor.view.dom.querySelector("li li table");
assert.ok(table, "a Markdown table pasted in a nested bullet stays in that bullet");
assert.equal(table.querySelectorAll("th").length, 3);
assert.equal(table.querySelectorAll("td").length, 6);
assert.equal(table.querySelector("strong").textContent, "Invitaciones");
assert.equal(table.querySelectorAll("td")[3].textContent, "Aceptadas | sí");
assert.equal(table.querySelectorAll("td")[5].textContent, "26,7%");
assert.deepEqual(Array.from(table.querySelectorAll("th"), cell => cell.style.textAlign), ["left", "right", "center"]);

editor.commands.clearContent();
editor.view.pasteText("A | B\n--- | ---\n<em>literal</em> | *italic*");
assert.match(editor.getHTML(), /&lt;em&gt;literal&lt;\/em&gt;/);
assert.match(editor.getHTML(), /<em>italic<\/em>/);
const plain = markdown.replaceAll("**", "");
for (const text of ["ordinary | text", plain + "\nNotes", "a|b\n---|---\nx|y|extra"]) {
    editor.commands.clearContent();
    editor.view.pasteText(text);
    assert.equal(editor.state.doc.textContent, text.replace(/[\r\n]/g, ""));
}
// Copy actual paragraphs, including ProseMirror's HTML metadata and double newlines.
const header = "<p>| one | two |</p><p>| - | - |</p>";
editor.commands.setContent(header + "<p>| 1 | 2 |</p>");
editor.commands.selectAll();
const copy = editor.view.serializeForClipboard(editor.state.selection.content());
for (const paste of [() => editor.view.pasteHTML(copy.dom.innerHTML), () => editor.view.pasteText(copy.text)]) {
    editor.commands.clearContent();
    paste();
    assert.deepEqual(Array.from(editor.view.dom.querySelectorAll("th,td"), c => c.textContent), ["one", "two", "1", "2"]);
}
editor.commands.clearContent();
editor.view.pasteHTML("<p><strong>Keep | this</strong></p><p>| - | - |</p>");
assert.match(editor.getHTML(), /<strong>Keep \| this<\/strong>/);

editor.commands.setContent("<p>Before</p>" + header + "<p>After</p>");
editor.commands.setTextSelection(editor.state.doc.content.size - editor.state.doc.lastChild.nodeSize - 1);
editor.view.dom.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
assert.equal(editor.state.doc.textContent, "BeforeonetwoAfter");
assert.equal(editor.state.selection.$from.node(-1).type.name, "tableCell");
assert.equal(editor.state.selection.$from.index(-2), 0);
assert.equal(editor.view.dom.querySelectorAll("td").length, 2);
editor.destroy();
const disabled = await makeEditor(false);
disabled.view.pasteText(plain);
assert.equal(disabled.state.doc.textContent, plain.replace(/[\r\n]/g, ""));
disabled.destroy();
