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

// ProseMirror calls this for text, not rich HTML or code blocks. Returning
// null leaves the normal clipboard parser in charge of non-table content.
export function markdownTablePaste(text, $context) {
    if (!text.includes("|")) return null;
    const lines = text.trim().split(/\r\n?|\n/);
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

    const schema = $context.doc.type.schema;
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
    const node = table.create(null, content);
    // A list item must start with a paragraph. Keep that paragraph open so
    // ProseMirror doesn't lift the table out of a newly created bullet.
    if ($context.depth > 1 && $context.node(-1).type === schema.nodes.listItem && $context.index(-1) === 0) {
        return new Slice(Fragment.fromArray([paragraph.create(), node]), 1, 0);
    }
    return new Slice(Fragment.from(node), 0, 0);
}
