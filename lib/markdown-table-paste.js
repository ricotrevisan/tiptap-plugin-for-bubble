import { Extension } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import MarkdownIt from "markdown-it";
import { DOMParser, Fragment, Slice } from "@tiptap/pm/model";

// Only parse inline formatting, never raw HTML or remote images from plain text.
const inline = new MarkdownIt({ html: false }).disable("image");

function splitRow(line) {
    const cells = line.trim().split(/(?<!\\)\|/);
    if (cells[0] === "") cells.shift();
    if (cells.at(-1) === "") cells.pop();
    return cells.map(cell => cell.trim());
}

function parseTable(text, schema, addBody = false) {
    if (!text.includes("|")) return null;
    // ProseMirror serializes adjacent paragraphs with a blank line between them.
    const lines = text.trim().split(/\r\n?|\n/).filter(line => line.trim());
    if (lines.length < 2 || !lines.every(line => line.includes("|"))) return null;
    const columns = splitRow(lines[1]);
    if (!columns.length || !columns.every(cell => /^:?-+:?$/.test(cell))) return null;

    // Markdown renderers can silently truncate wide rows. Fall back to text
    // for mixed content or mismatched widths instead of losing clipboard data.
    lines.splice(1, 1);
    const rows = lines.map(splitRow);
    if (rows.some(row => row.length !== columns.length)) return null;
    const alignments = columns.map(cell => cell.endsWith(":")
        ? (cell.startsWith(":") ? "center" : "right")
        : (cell.startsWith(":") ? "left" : null));

    if (addBody) rows.push(columns.map(() => ""));
    const { table, tableRow, tableHeader, tableCell, paragraph } = schema.nodes;
    const parser = DOMParser.fromSchema(schema);
    const container = document.createElement("div");
    const content = rows.map((row, index) => {
        const type = index === 0 ? tableHeader : tableCell;
        return tableRow.create(null, row.map((cell, col) => {
            container.innerHTML = inline.renderInline(cell);
            const body = parser.parse(container, { topNode: paragraph.create() });
            return type.create({ align: alignments[col] }, body);
        }));
    });
    return table.create(null, content);
}

function clipboardTextParser(text, $context) {
    const schema = $context.doc.type.schema;
    const node = parseTable(text, schema);
    if (!node) return null;
    // A list item must start with a paragraph. Keep that paragraph open so
    // ProseMirror doesn't lift the table out of a newly created bullet.
    if ($context.depth > 1 && $context.node(-1).type === schema.nodes.listItem && $context.index(-1) === 0) {
        return new Slice(Fragment.fromArray([schema.nodes.paragraph.create(), node]), 1, 0);
    }
    return new Slice(Fragment.from(node), 0, 0);
}

// Only reinterpret text paragraphs. Keep actual tables, links, images, code
// and other rich content intact rather than flattening it to Markdown.
function plainParagraph(node) {
    if (node.type.name !== "paragraph" || node.attrs.textAlign || node.attrs.style || node.attrs.class) return false;
    return node.content.content.every(child =>
        !child.marks.length && (child.isText || child.type.name === "hardBreak"));
}

function transformPasted(slice, view, plain) {
    if (plain || !slice.content.content.every(plainParagraph)) return slice;
    const text = slice.content.textBetween(0, slice.content.size, "\n", "\n");
    return clipboardTextParser(text, view.state.selection.$from) ?? slice;
}

function tableOnEnter({ state, view }) {
    const { $from, empty } = state.selection;
    if (!view.editable || !empty || !$from.parent.isTextblock || $from.parentOffset !== $from.parent.content.size) return false;
    const parent = $from.node(-1);
    const index = $from.index(-1);
    if (!index || !plainParagraph($from.parent) || !$from.parent.textContent.includes("|")) return false;
    const header = parent.child(index - 1);
    if (!plainParagraph(header) || !parent.canReplaceWith(index - 1, index + 1, state.schema.nodes.table)) return false;
    if (header.childCount !== 1 || $from.parent.childCount !== 1) return false;
    const table = parseTable(header.textContent + "\n" + $from.parent.textContent, state.schema, true);
    if (!table) return false;
    const start = $from.before() - header.nodeSize;
    const tr = state.tr.replaceWith(start, $from.after(), table);
    // Step over the table opening and header row, then into the first body cell.
    tr.setSelection(TextSelection.near(tr.doc.resolve(start + 1 + table.firstChild.nodeSize)));
    view.dispatch(tr.scrollIntoView());
    return true;
}

export const MarkdownTable = Extension.create({
    name: "markdownTable",
    addProseMirrorPlugins() {
        return [new Plugin({ props: { clipboardTextParser, transformPasted } })];
    },
    addKeyboardShortcuts() {
        return { Enter: () => tableOnEnter(this.editor) };
    },
});
