try {
    // Debug logging helper — only logs when debug_mode is enabled
    instance.data.debug = function (...args) {
        if (instance.data._debug_mode) {
            console.log("[Tiptap]", ...args);
        }
    };

    // add display: flex to main element
    instance.canvas.css("display", "flex");

    // this boolean turns true after the setup has been done, but the editor might not yet be initialized.
    // if the setup runs twice, it can add double initial data, etc.
    instance.data.isEditorSetup = false;

    // this boolean turns true when the editor is initialized and ready.
    instance.data.editor_is_ready = false;

    // Operation results, not a registry of every image in the document.
    // Upload batches reset this list; Insert image appends without uploading.
    instance.data.fileUploadUrls = [];
    instance.publishState("fileUploadUrls", []);
    instance.publishState("removed_image_urls", []);

    instance.data.emptyFindReplaceState = function () {
        return {
            searchTerm: "",
            replaceTerm: "",
            currentMatch: 0,
            matchCount: 0,
            caseSensitive: false,
            useRegex: false,
            wholeWord: false,
        };
    };

    instance.data.resetTableOfContentsState = function () {
        instance.data._tableOfContentsJSON = "[]";
        instance.publishState("table_of_contents", instance.data._tableOfContentsJSON);
    };

    instance.publishState("is_ready", false);
    instance.publishState("is_empty", true);
    instance.publishState("can_undo", false);
    instance.publishState("can_redo", false);
    instance.publishState("ai_editor_context", "");
    instance.publishState("find_replace_state", JSON.stringify(instance.data.emptyFindReplaceState()));
    instance.data.resetTableOfContentsState();
    instance.publishState("collab_status", "disconnected");
    instance.publishState("collab_synced", false);
    instance.publishState("collab_connected_users", 0);
    // Latest mention created from the suggestion list. Kept until the next one
    // so a Mention created workflow can still read it (docs/wtf-261).
    instance.publishState("mentioned_id", "");
    instance.publishState("mentioned_label", "");
    instance.publishState("mentioned_trigger_char", "");
    // The formula selected in the editor, or empty (docs/wtf-234).
    instance.publishState("selected_math_latex", "");
    instance.publishState("selected_math_type", "");

    //    instance.canvas.cfss({'overflow':'scroll'});

    instance.data.stylesheet = document.createElement("style");
    instance.canvas.append(instance.data.stylesheet);

    // Reusable function to populate the editor stylesheet.
    // Called from update.js on every property change and from the collab retry path.
    // Rules typed into an override must not close the editor's scope early.
    const balancedCss = (css) => {
        if (!css) return false;
        let depth = 0;
        for (const ch of css) {
            if (ch === "{") depth++;
            else if (ch === "}" && --depth < 0) return false;
        }
        return depth === 0;
    };

    instance.data.applyStylesheet = function (properties) {
        const codeHighlight = properties.code_highlight && properties.ext_codeblock !== false;
        const codeTheme = codeHighlight ? (window.tiptap?.codeThemes || {})[properties.code_highlight_theme || "GitHub"] || "" : "";
        instance.data.stylesheet.innerHTML = `
#tiptapEditor-${instance.data.randomId} {

    ${codeTheme}

    .ProseMirror {

        h1 {
            font-size: ${properties.h1_size};
            color: ${properties.h1_color};
            margin: ${properties.h1_margin};
            font-weight: ${properties.h1_font_weight};
            ${properties.h1_adv}
        }

		h2 {
            font-size: ${properties.h2_size};
            color: ${properties.h2_color};
            margin: ${properties.h2_margin};
            font-weight: ${properties.h2_font_weight};
            ${properties.h2_adv}
		}

		h3 {
            font-size: ${properties.h3_size};
            color: ${properties.h3_color};
            margin: ${properties.h3_margin};
            font-weight: ${properties.h3_font_weight};
            ${properties.h3_adv}
        }

		h4 {
            font-size: ${properties.h4_size};
            color: ${properties.h4_color};
            margin: ${properties.h4_margin};
            font-weight: ${properties.h4_font_weight};
            ${properties.h4_adv}
        }

        h5 {
            font-size: ${properties.h5_size};
            color: ${properties.h5_color};
            margin: ${properties.h5_margin};
            font-weight: ${properties.h5_font_weight};
            ${properties.h5_adv}
        }

        h6 {
            font-size: ${properties.h6_size};
            color: ${properties.h6_color};
            margin: ${properties.h6_margin};
            font-weight: ${properties.h6_font_weight};
            ${properties.h6_adv}
        }

        p {
            font-size: ${properties.bubble.font_size()};
            color: ${properties.bubble.font_color()};
            font-family: ${properties.bubble.font_face().match(/^(.*?):/)[1]};
            margin: 1rem 0;
            font-weight: 400;
            ${properties.p_adv}
		}

        p.is-editor-empty:first-child::before {
            color: ${properties.placeholder_color || "#adb5bd"};
            content: attr(data-placeholder);
            float: left;
            height: 0;
            pointer-events: none;
        }

        /* No placeholder text next to an upload chip. */
        p.is-editor-empty:has(.tiptap-upload-placeholder)::before {
            content: none;
        }

        mark {
	        ${properties.mark_adv || ""}
        }

        a {
            text-decoration: underline;
            cursor: pointer;
            ${properties.link_adv}
        }

        a:link {
            color: ${properties.link_color};
            ${properties.link_unvisited_adv}
        }

        a:visited {
            color: ${properties.link_color_visited};
            ${properties.link_visited_adv}
        }

        a:focus {
	        ${properties.link_focus_adv}
        }

        a:hover {
            color: ${properties.link_color_hover};
            ${properties.link_hover_adv};
        }

	        a:active {
        }

        iframe {
	        ${properties.iframe}
        }

        img {
    	    ${properties.image_css}
        }

		blockquote {
        	${properties.blockquote_adv}
        }

        hr {
            ${properties.hr_adv || ""}
        }

        :not(pre) > code {
            ${properties.code_adv || ""}
        }

        pre {
            ${properties.codeblock_adv || ""}
        }

        sub {
            ${properties.sub_adv || ""}
        }

        sup {
            ${properties.sup_adv || ""}
        }

        [data-type="details"] {
            border: 1px solid #e2e8f0;
            border-radius: 4px;
            padding: 0.5rem;
            margin: 0.5rem 0;
            ${properties.details_adv || ""}
        }

        [data-type="details"] > button {
            cursor: pointer;
            font-weight: 600;
            padding: 0.25rem 0;
            background: none;
            border: none;
            font-size: 0.75rem;
        }

        [data-type="details"] > button::before {
            content: "►";
            display: inline-block;
            transition: transform 0.2s;
        }

        [data-type="details"].is-open > button::before {
            transform: rotate(90deg);
        }

        [data-type="details"] > div > [data-type="detailsSummary"] {
            display: inline;
            font-weight: 600;
            ${properties.details_summary_adv || ""}
        }

        [data-type="details"].is-open > div > [data-type="detailsContent"] {
            margin-top: 0.5rem;
        }

        .tiptap-invisible-character {
            ${properties.invisiblecharacters_adv || ""}
        }

        .tiptap-mathematics-render.ProseMirror-selectednode {
            outline: 2px solid #68cef8;
            border-radius: 2px;
        }

        .inline-math-error, .block-math-error {
            color: #cc0000;
        }

        /* KaTeX's stylesheet hides its MathML copy; keep it hidden if that file fails. */
        .tiptap-mathematics-render .katex-mathml {
            position: absolute;
            clip: rect(1px, 1px, 1px, 1px);
            width: 1px;
            height: 1px;
            overflow: hidden;
            padding: 0;
            border: 0;
        }

		ul[data-type="taskList"] {
            list-style: none;
            padding: 0;
        }

		ul[data-type="taskList"] p {
        	margin: 0;
        }

		ul[data-type="taskList"] li {
        	display: flex;
        }

		ul[data-type="taskList"] li > label {
            flex: 0 0 auto;
            margin-right: 0.5rem;
            user-select: none;
        }

		ul[data-type="taskList"] li > div {
        	flex: 1 1 auto;
        }

        ul[data-type="taskList"] li > label input[type="checkbox"] {
            ${properties.tasklist_checkbox_adv || ""}
        }

		ul:not([data-type="taskList"]) {
        	${properties.ul_adv}
        }

		ol {
        	${properties.ol_adv}
        }

		table {
            width: 100%;
            border-collapse: collapse;
            border-spacing: 0;
            text-indent: 0;
        }
		th, td {
            padding: ${properties.table_th_td_padding};
            text-align: start;
            border-bottom: ${properties.table_th_td_border_bottom} ${properties.table_row_border_color};
        }

		th {
            font-weight: ${properties.table_th_font_weight};
            text-align: left;
            background: ${properties.table_th_background};
        }

		th * {
            color: ${properties.table_header_font_color};
            font-weight: ${properties.table_th_font_weight};
        }

		tr:nth-of-type(odd) {
        	background: ${properties.table_zebra_background};
        }

            ${properties.baseDiv || ""}

    }

    .ProseMirror[contenteditable="true"] .tiptap-mathematics-render {
        cursor: pointer;
    }

    .ProseMirror .selection {
        background: #accef7;
        ${properties.ext_selection_css || ""}
    }

    /* The drag handle sits beside the blocks, outside .ProseMirror. 14px plus the
       2px shift fit a 16px editor padding. */
    .tiptap-drag-handle {
        align-items: center;
        border-radius: .25rem;
        color: rgba(0, 0, 0, 0.35);
        cursor: grab;
        display: flex;
        font-size: 14px;
        height: 1.25rem;
        justify-content: center;
        line-height: 1;
        transform: translateX(-2px);
        width: 14px;
    }

    .tiptap-drag-handle:hover {
        background: rgba(0, 0, 0, 0.06);
        color: rgba(0, 0, 0, 0.6);
    }

    .tiptap-drag-handle:active {
        cursor: grabbing;
    }

    /* Upload placeholder: shown where a dropped or pasted file will land while it uploads. */
    .tiptap-upload-placeholder {
        background: rgba(0, 0, 0, 0.06);
        border-radius: .25rem;
        color: rgba(0, 0, 0, 0.55);
        display: inline-block;
        font-size: 0.9em;
        margin: 0 .15em;
        padding: 0 .4em;
        user-select: none;
        white-space: nowrap;
    }

    /* Code highlighting override: relative to the code block and after the theme, so it wins at equal specificity. */
    ${codeHighlight && balancedCss(properties.code_highlight_adv) ? ".ProseMirror pre {\n" + properties.code_highlight_adv + "\n}" : ""}

    /* Last, so the override also wins for &:hover and &:active. */
    .tiptap-drag-handle {
        ${properties.draghandle_adv || ""}
    }

    .mention {
        border: 1px solid;
        border-color: ${properties.mention_border_color};
        background-color: ${properties.mention_background_color || "transparent"};
        border-radius: 0.4rem;
        padding: 0.1rem 0.3rem;
        box-decoration-break: clone;
    }

    .suggestions {
        border: 1px solid #ccc;
        background-color: white;
        padding: 5px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        border-radius: 4px;
        display: block;
        position: absolute;
        z-index: 1000;
    }

    .suggestion-item {
        padding: 8px 10px;
        cursor: pointer;
        list-style: none;
    }

    .suggestion-item:hover {
	    background-color: #eee;
    }

    .suggestion {
        background-color: black;
        color: white;
    }
}

.selectedCell:after {
    z-index: 2;
    position: absolute;
    content: "";
    left: 0;
    right: 0;
    top: 0;
    bottom: 0;
    background: rgba(200, 200, 255, 0.4);
    pointer-events: none;
}

.column-resize-handle {
    position: absolute;
    right: -2px;
    top: 0;
    bottom: -2px;
    width: 4px;
    background-color: #adf;
    pointer-events: none;
}

.tableWrapper {
    overflow-x: auto;
}

.resize-cursor {
    cursor: ew-resize;
    cursor: col-resize;
}

.collaboration-carets__caret {
    position: relative;
    margin-left: -1px;
    margin-right: -1px;
    border-left: 1px solid #0D0D0D;
    border-right: 1px solid #0D0D0D;
    word-break: normal;
    pointer-events: none;
}

.collaboration-carets__label {
    position: absolute;
    top: -1.4em;
    left: -1px;
    font-size: 12px;
    font-style: normal;
    font-weight: 600;
    line-height: normal;
    user-select: none;
    color: #0D0D0D;
    padding: 0.1rem 0.3rem;
    border-radius: 3px 3px 3px 0;
    white-space: nowrap;
    ${properties.collab_cursor_css || ""}
}

.items_${instance.data.randomId} {
    padding: 0.2rem;
    position: relative;
    border-radius: 0.5rem;
    background: #FFF;
    color: rgba(0, 0, 0, 0.8);
    overflow: hidden;
    font-size: 0.9rem;
    box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.05),
    0px 10px 20px rgba(0, 0, 0, 0.1);

    .item {
        display: block;
        margin: 0;
        width: 100%;
        text-align: left;
        background: transparent;
        border-radius: 0.4rem;
        border: 1px solid transparent;
        padding: 0.2rem 0.4rem;

        &.is-selected {
        	border-color: #000;
        }
    }
}
`;
    };

    // Shared across Bubble instances, including separately initialized reusables.
    const menuOwnersKey = Symbol.for("tiptap.bubble.menuOwners");
    const menuOwners = window[menuOwnersKey] || (window[menuOwnersKey] = new WeakMap());
    instance.data._menuLeases = [];

    instance.data.resolveMenu = function (id) {
        if (!id) return null;
        const candidates = Array.from(document.querySelectorAll("#" + window.CSS.escape(id)));
        // Portalled nodes remain candidates, but a lease whose Bubble parent
        // disappeared must not beat a replacement rendered in the new reusable.
        const currentCandidates = candidates.filter((node) => {
            const lease = menuOwners.get(node);
            return !lease || lease.parent.isConnected;
        });
        let parent = instance.canvas[0]?.parentElement;
        while (parent) {
            const nearest = currentCandidates.find((node) => {
                const lease = menuOwners.get(node);
                return parent.contains(lease ? lease.placeholder : node);
            });
            if (nearest) return nearest;
            parent = parent.parentElement;
        }
        return currentCandidates[0] || null;
    };

    instance.data.menuConfiguration = function (properties) {
        return [
            properties.bubbleMenu || "", !!properties.ext_bubblemenu,
            properties.ext_bubblemenu ? instance.data.resolveMenu(properties.bubbleMenu) : null,
            properties.floatingMenu || "", !!properties.ext_floatingmenu,
            properties.ext_floatingmenu ? instance.data.resolveMenu(properties.floatingMenu) : null,
        ];
    };

    instance.data.acquireMenu = function (node) {
        if (!node || !node.parentNode || menuOwners.has(node)) return null;
        const lease = {
            node,
            parent: node.parentNode,
            nextSibling: node.nextSibling,
            placeholder: document.createComment("Tiptap menu position"),
            wrapper: document.createElement("div"),
            // Tiptap skips hiding on blur when the menu's parent contains the
            // newly focused element. Shown directly in <body>, that is every
            // element, so a menu stayed visible after focus moved to another
            // editor or input. This box holds only the menu and has no layout.
            portal: document.createElement("div"),
            style: node.getAttribute("style"),
            tabindex: node.getAttribute("tabindex"),
            active: true,
        };
        lease.parent.insertBefore(lease.placeholder, node);
        // Floating UI promises may finish after destroy. Only this disposable
        // wrapper is handed to Tiptap, so late writes cannot touch Bubble's node.
        lease.parent.insertBefore(lease.wrapper, node);
        lease.wrapper.appendChild(node);
        lease.wrapper.style.position = "absolute";
        lease.portal.style.display = "contents";
        lease.portal.setAttribute("data-tiptap-menu-portal", "");
        node.style.position = "relative";
        node.style.left = "0";
        node.style.top = "0";
        menuOwners.set(node, lease);
        lease.restorePosition = function (element = lease.wrapper) {
            if (!lease.active || menuOwners.get(node) !== lease || !lease.parent.isConnected || lease.stale) return;
            const anchor = lease.placeholder.parentNode === lease.parent
                ? lease.placeholder
                : lease.nextSibling?.parentNode === lease.parent ? lease.nextSibling : null;
            lease.parent.insertBefore(element, anchor);
        };
        lease.release = function () {
            if (!lease.active || menuOwners.get(node) !== lease) return;
            lease.restorePosition(node);
            // A removed Bubble parent must not leave its old menu portalled in body.
            if (!lease.parent.isConnected || lease.stale) node.remove();
            for (const [name, value] of [["style", lease.style], ["tabindex", lease.tabindex]]) {
                if (value === null) node.removeAttribute(name);
                else node.setAttribute(name, value);
            }
            lease.wrapper.remove();
            lease.portal.remove();
            lease.placeholder.remove();
            lease.active = false;
            menuOwners.delete(node);
        };
        instance.data._menuLeases.push(lease);
        return lease;
    };
    instance.data.releaseMenus = function () {
        instance.data._menuLeases.forEach((lease) => lease.release());
        instance.data._menuLeases = [];
    };

    instance.data.isProgrammaticUpdate = false;
    instance.data.delay = 300;

    instance.data.debounce = function debounce(cb, delay = instance.data.delay) {
        let timeout;
        return (...args) => {
            clearTimeout(timeout); // Clear the existing timeout
            timeout = setTimeout(() => {
                cb(...args);
            }, instance.data.delay);
            instance.data.debounceTimeout = timeout; // Store the timeout ID
        };
    };

    // A Bubble save targets the currently bound Thing, not the Thing that was
    // bound when a debounce started. Invalidate callbacks before replacing data.
    instance.data._contentGeneration = 0;
    instance.data._pendingContent = null;
    instance.data._boundRecordId = undefined;
    instance.data._lastBoundContent = undefined;
    instance.data.isDebouncingDone = true;

    instance.data.cancelPendingContent = function () {
        clearTimeout(instance.data.debounceTimeout);
        instance.data.debounceTimeout = null;
        instance.data._pendingContent = null;
        instance.data._contentGeneration++;
        instance.data._autobindingSave.cancel();
        instance.data.isDebouncingDone = true;
    };

    instance.data.publishBoundContent = content => instance.publishAutobinding(content);
    instance.data._autobindingSave = window.tiptap.createAutobindingSaveController({
        getContent: () => instance.data.editor.getHTML(),
        getDelay: () => instance.data._lastProperties?.autobinding_save_delay ?? 2200,
        isActive: () => instance.data.editor_is_ready && !instance.data.editor?.isDestroyed &&
            instance.canvas[0]?.isConnected !== false && !instance.data._lastProperties?.collab_active &&
            !!instance.data._lastProperties?.bubble.auto_binding() &&
            (instance.data._lastProperties?.autobinding_record_id || "") === instance.data._autobindingSave.bindingId,
        publish: content => instance.data.publishBoundContent(content),
        notify: () => {
            instance.data.isDebouncingDone = true;
            instance.triggerEvent("contentUpdated");
        },
        setTimer: (callback, delay) => setTimeout(callback, delay),
        clearTimer: timer => clearTimeout(timer),
    });
    instance.data.hasPendingContent = () => !!instance.data._pendingContent || instance.data._autobindingSave.pending;

    instance.data.flushPendingContent = function () {
        if (instance.data._lastProperties?.bubble.auto_binding() && !instance.data._lastProperties?.collab_active) {
            instance.data._autobindingSave.flush();
            return;
        }
        const pending = instance.data._pendingContent;
        if (!pending || pending.generation !== instance.data._contentGeneration ||
            !instance.data.editor_is_ready || instance.data.editor?.isDestroyed ||
            instance.canvas[0]?.isConnected === false) {
            instance.data.cancelPendingContent();
            return;
        }
        clearTimeout(instance.data.debounceTimeout);
        instance.data.debounceTimeout = null;
        instance.data._pendingContent = null;
        instance.data.isDebouncingDone = true;
        const current = instance.data._lastProperties;
        if (current?.collab_active) return;
        // Settle state before triggering a workflow: it may switch records or
        // queue another edit synchronously.
        instance.triggerEvent("contentUpdated");
    };

    instance.data.updateContent = function (content) {
        if (instance.data._lastProperties?.bubble.auto_binding() && !instance.data._lastProperties?.collab_active) {
            instance.data.isDebouncingDone = false;
            instance.data._autobindingSave.edit();
            return;
        }
        clearTimeout(instance.data.debounceTimeout);
        instance.data._pendingContent = { content, generation: instance.data._contentGeneration };
        instance.data.isDebouncingDone = false;
        const generation = instance.data._contentGeneration;
        instance.data.debounceTimeout = setTimeout(() => {
            if (generation === instance.data._contentGeneration) instance.data.flushPendingContent();
        }, instance.data.delay);
    };

    // throttle function: to take it easy on the autobinding.
    // 1. writes to autobinding
    // 2. then waits a certain delay
    // 3. then writes again if the user created more changes
    // source: from https://blog.webdevsimplified.com/2022-03/debounce-vs-throttle

    function throttle(mainFunction, delay = 2000) {
        let timerFlag = null; // Variable to keep track of the timer

        // Returning a throttled version
        return (...args) => {
            if (timerFlag === null) {
                // If there is no timer currently running
                mainFunction(...args); // Execute the main function
                timerFlag = setTimeout(() => {
                    // Set a timer to clear the timerFlag after the specified delay
                    mainFunction(...args);
                    timerFlag = null; // Clear the timerFlag to allow the main function to be executed again
                }, delay);
            }
        };
    }
    instance.data.throttle = throttle;

    instance.data.throttledContentUpdated = instance.data.throttle(() => {
        instance.triggerEvent("contentUpdated");
        // console.log("getHTML", instance.data.editor.getHTML());
        instance.data.throttle(instance.publishAutobinding(instance.data.editor.getHTML()));
    });

    function returnAndReportErrorIfEditorNotReady(errorFragment = "error") {
        const message = "Tried to run " + errorFragment + " before editor was ready. Crash prevented. Returning";
        instance.data.debug(message);
        context.reportDebugger(message);
        return;
    }
    instance.data.returnAndReportErrorIfEditorNotReady = returnAndReportErrorIfEditorNotReady;

    function returnAndReportErrorIfExtensionNotActive(actionName, extensionName) {
        const message =
            "Tried to run '" + actionName + "' but the " + extensionName +
            " extension is not enabled. Enable it on the Tiptap element (Extensions > " +
            extensionName + ") first. Returning";
        instance.data.debug(message);
        context.reportDebugger(message);
        return;
    }
    instance.data.returnAndReportErrorIfExtensionNotActive = returnAndReportErrorIfExtensionNotActive;

    // Helper to set initial content on a new (empty) collab document.
    // Called from both the provider's onSynced and the editor's onCreate,
    // because either can fire first depending on network timing.
    instance.data.collabDestinationKey = function (config) {
        if (!config || !config.active) return null;
        // A Liveblocks public key identifies a project, like the rebuild logic in update.js.
        return [config.provider, config.url, config.app, config.document, config.provider === "liveblocks" ? config.credential : ""].join("|");
    };
    // The seed for an empty shared document: a preserved snapshot as captured, otherwise the
    // field's value now, not when setup ran (DEF-2259). Once update() has seen the field, its
    // value wins: empty or undefined seeds nothing, and invalid JSON seeds nothing rather than
    // older content.
    instance.data.collabSeed = function () {
        if (instance.data._collabSeedIsSnapshot || !instance.data._latestFieldSeen) return instance.data.collabInitialContent;
        const raw = instance.data._latestFieldContent;
        if (!instance.data._latestContentIsJson) return raw || "";
        try {
            return raw?.trim() ? JSON.parse(raw) : "";
        } catch {
            return "";
        }
    };
    instance.data.maybeSetCollabInitialContent = function () {
        if (!instance.data.collabHasSynced) return;
        instance.data._collabSyncedKey = instance.data.collabDestinationKey(instance.data._currentCollaborationConfiguration);
        if (!instance.data.editor_is_ready) return;
        if (instance.data.collabInitialContentSet) return;
        const seed = instance.data.collabSeed();
        if (!seed) {
            // A shared document that already has content is never seeded later (a user may clear
            // it). An empty document with an empty field waits, because the field may still be
            // loading, but only while it stays untouched: its first content ends the wait.
            const editor = instance.data.editor;
            if (!editor.isEmpty) instance.data.collabInitialContentSet = true;
            else if (instance.data._seedWatchEditor !== editor) {
                instance.data._seedWatchEditor = editor;
                const onUpdate = () => {
                    if (instance.data.editor !== editor || instance.data.collabInitialContentSet) return editor.off("update", onUpdate);
                    // Armed only after the first sync: any content since then counts, connected or not.
                    if (!editor.isEmpty) {
                        instance.data.collabInitialContentSet = true;
                        editor.off("update", onUpdate);
                    }
                };
                editor.on("update", onUpdate);
            }
            return;
        }

        if (instance.data.editor.isEmpty) {
            instance.data.debug("collab document is empty after sync — setting initial content");
            instance.data.collabInitialContentSet = true;
            instance.data.editor.commands.setContent(seed);
            instance.data.refreshTableOfContents();
        } else {
            instance.data.collabInitialContentSet = true; // prevent further checks
        }
    };

    // Helper to publish collab status as a state and fire the status changed event
    instance.data.publishCollabStatus = function (status) {
        instance.data.debug("collab status:", status);
        instance.publishState("collab_status", status);
        instance.triggerEvent("collab_status_changed");
    };

    // ── Doc Server ID ─────────────────────────────────────────
    // The element has two Doc Server ID fields: a static one (collab_app_id)
    // and a dynamic one (collab_app_id_dynamic). Bubble merges Test into Live by
    // copying static values as-is, and has no runtime "which environment" value,
    // so an app that uses one Tiptap Cloud app per environment needs an
    // expression-capable field. The dynamic value wins when it is not empty;
    // otherwise the static value applies exactly as before.
    instance.data.collaborationAppId = function (properties) {
        const dynamic = String(properties.collab_app_id_dynamic ?? "").trim();
        if (dynamic) return dynamic;
        return properties.collab_app_id || "";
    };

    // ── Collab auth-failure retry mechanism ──────────────────
    // Five total authentication attempts: the initial connection plus four
    // timer-driven rebuilds. Exhaustion stays failed until configuration changes.
    // Only include settings used by the selected provider. Keep credentials out
    // of logs; compare this normalized construction configuration in update().
    instance.data.collaborationConfiguration = function (properties) {
        if (!properties.collab_active) return { active: false };
        const provider = properties.collabProvider || "";
        return {
            active: true,
            provider,
            document: properties.collab_doc_id || "",
            url: provider === "custom" ? (properties.collab_url || "").replace(/\/+$/, "") : "",
            app: provider === "liveblocks" ? "" : instance.data.collaborationAppId(properties),
            credential: provider === "liveblocks" ? properties.liveblocksPublicApiKey || "" : properties.collab_jwt || "",
        };
    };
    instance.data.collaborationReady = function (config) {
        return !config.active || (!!config.document && !!config.credential &&
            (config.provider === "liveblocks" ||
             (config.provider === "tiptap" && !!config.app) ||
             (config.provider === "custom" && !!config.url)));
    };
    instance.data.preserveCollabDocument = function () {
        if (!instance.data._collabDocument) return;
        // Liveblocks owns and destroys its Y.Doc. Copy CRDT state (including
        // unsent operations), rather than reusing a provider-owned document.
        // An empty editor whose shared document never synced holds nothing to keep: carrying it would
        // seed the shared document empty (DEF-2259); the current field seeds it instead. Text typed
        // before the first sync, and a document that synced at least once, are still carried.
        const everSynced = instance.data._collabSyncedKey === instance.data.collabDestinationKey(instance.data._currentCollaborationConfiguration);
        if (instance.data.editor_is_ready && instance.data.editor && (everSynced || !instance.data.editor.isEmpty)) {
            instance.data._pendingRebuildContent = instance.data.editor.getJSON();
            instance.data._pendingRebuildInitialContent = instance.data.initialContent;
        }
        const { Y } = window.tiptap;
        const document = new Y.Doc();
        Y.applyUpdate(document, Y.encodeStateAsUpdate(instance.data._collabDocument));
        instance.data._pendingCollabDocument?.destroy();
        instance.data._pendingCollabDocument = document;
    };
    instance.data._collabGeneration = 0;
    // Providers can deliver queued callbacks after destroy(). Invalidate them
    // before disposing any resources, including synchronous destroy callbacks.
    instance.data.guardCollabCallbacks = function (options) {
        const generation = instance.data._collabGeneration;
        return Object.fromEntries(Object.entries(options).map(([key, value]) => [key,
            typeof value === "function" && key.startsWith("on")
                ? (...args) => { if (generation === instance.data._collabGeneration) return value(...args); }
                : value,
        ]));
    };

    // Provider-specific resources (rooms, subscriptions) are released in
    // reverse acquisition order, exactly once, however often teardown runs.
    instance.data._collabDisposers = [];
    instance.data.disposeCollabResources = function () {
        const disposers = instance.data._collabDisposers;
        instance.data._collabDisposers = [];
        while (disposers.length) {
            try { disposers.pop()(); }
            catch (error) { instance.data.debug("error disposing collaboration resource:", error); }
        }
    };

    instance.data._collabRetryCount = 0;
    instance.data._collabAuthFailed = false;
    const COLLAB_MAX_ATTEMPTS = 5;
    const COLLAB_RETRY_DELAYS = [1000, 2000, 4000, 8000]; // four retries

    instance.data.teardownEditor = function (reason, authAttempt = 0) {
        instance.data.debug("tearing down editor:", reason);
        instance.data._collabGeneration++;

        // Clear the collab sync polling interval
        if (instance.data._collabSyncPollInterval) {
            clearInterval(instance.data._collabSyncPollInterval);
            instance.data._collabSyncPollInterval = null;
        }

        // Clear any pending collab retry timer
        if (instance.data._collabRetryTimer) {
            clearTimeout(instance.data._collabRetryTimer);
            instance.data._collabRetryTimer = null;
        }

        instance.data.cancelPendingContent();
        instance.publishState("removed_image_urls", []);

        // Tear down provider (if in collab mode)
        if (instance.data.provider) {
            try {
                instance.data.provider.destroy();
            } catch (e) {
                instance.data.debug("error destroying provider:", e);
            }
            instance.data.provider = null;
        }

        // Bubble may already have replaced a Group. Do not resurrect it from
        // an extension destroy callback during this generation's teardown.
        instance.data._menuLeases.forEach((lease) => {
            lease.stale = !lease.node.isConnected || !lease.parent.isConnected;
        });

        // Tear down editor
        if (instance.data.editor) {
            try {
                instance.data.editor.destroy();
            } catch (e) {
                instance.data.debug("error destroying editor:", e);
            }
            instance.data.editor = null;
        }

        instance.data.disposeCollabResources();
        // Liveblocks destroys the document it was given; destroy only once.
        const collabDocument = instance.data._collabDocument;
        if (collabDocument && collabDocument !== instance.data._pendingCollabDocument && !collabDocument.isDestroyed) {
            collabDocument.destroy();
        }
        instance.data._collabDocument = null;

        instance.data.releaseMenus();

        // Remove the editor DOM element so setupEditor can recreate it. Keep a
        // reference: an id lookup misses wrappers in a detached Bubble canvas.
        (instance.data._editorElement || document.getElementById(instance.data.tiptapEditorID))?.remove();
        instance.data._editorElement = null;

        // Reset collab state
        instance.data.collabHasSynced = false;
        instance.data.collabInitialContentSet = false;
        // Install retry state before publishing events: a synchronous Bubble
        // update must wait for backoff unless it explicitly changes configuration.
        instance.data._collabRetryCount = authAttempt;
        instance.data._collabRetryPending = authAttempt > 0 && !instance.data._collabAuthFailed;
        instance.data._currentCollabDocId = null;

        // Reset flags for re-initialization
        instance.data.isEditorSetup = false;
        instance.data.editor_is_ready = false;

        // Publish states - reset to initial values
        instance.publishState("is_ready", false);
        instance.publishState("is_empty", true);
        instance.publishState("can_undo", false);
        instance.publishState("can_redo", false);
        instance.publishState("ai_editor_context", "");
        instance.publishState("find_replace_state", JSON.stringify(instance.data.emptyFindReplaceState()));
        instance.data.resetTableOfContentsState();
        instance.publishState("collab_synced", false);
        instance.publishState("collab_connected_users", 0);
        instance.data.publishCollabStatus(instance.data._collabAuthFailed ? "failed" : "disconnected");
    };

    instance.data.handleCollabAuthFailure = function (providerLabel) {
        if (instance.data._collabAuthFailed) return;
        instance.data._collabRetryCount++;
        const attempt = instance.data._collabRetryCount;
        const message =
            providerLabel +
            " authentication failed (attempt " +
            attempt +
            "/" +
            COLLAB_MAX_ATTEMPTS +
            ").";
        // Provider-supplied reasons can contain credentials or document names.
        // Report the bounded attempt only, never the raw authentication payload.
        instance.data.debug(message);
        console.warn("[Tiptap]", message);

        // Teardown advances the generation once. Bubble status workflows may
        // synchronously rebuild again; never write retry state over that editor.
        const generation = instance.data._collabGeneration + 1;
        if (attempt >= COLLAB_MAX_ATTEMPTS) {
            // Latch before disposal: synchronous destroy callbacks and ordinary
            // Bubble updates must not revive an exhausted connection.
            instance.data._collabAuthFailed = true;
            instance.data.teardownEditor("collab authentication exhausted", attempt);
            if (generation !== instance.data._collabGeneration) return;
            const giveUpMsg =
                providerLabel +
                " authentication failed after " +
                COLLAB_MAX_ATTEMPTS +
                " attempts. Giving up. Please check your JWT token configuration.";
            instance.data.debug(giveUpMsg);
            context.reportDebugger(giveUpMsg);
            return;
        }

        // Use shared teardown
        instance.data.preserveCollabDocument();
        instance.data.teardownEditor("collab auth failure, attempt " + attempt, attempt);
        if (generation !== instance.data._collabGeneration) return;

        // Schedule a re-trigger after a backoff delay.
        // We call setupEditor directly because publishState does not trigger update() in Bubble.
        const delay = COLLAB_RETRY_DELAYS[attempt - 1];
        instance.data.debug("scheduling collab retry in " + delay + "ms");
        instance.data._collabRetryTimer = setTimeout(() => {
            if (generation !== instance.data._collabGeneration || instance.data._collabAuthFailed) return;
            instance.data._collabRetryTimer = null;
            instance.data.debug("collab retry timer fired — re-running setupEditor");
            instance.data.publishCollabStatus("retrying");
            if (generation !== instance.data._collabGeneration) return;
            instance.data._collabRetryPending = false;
            if (instance.data._lastProperties && instance.data._lastContext) {
                instance.data.setupEditor(instance.data._lastProperties, instance.data._lastContext);
                instance.data.applyStylesheet(instance.data._lastProperties);
            }
        }, delay);
    };

    function normalizeCollabColor(color) {
        const value = color || "#958DF1";
        const rgb = value.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*[\d.]+)?\s*\)$/i);
        if (!rgb) return value;
        return `#${rgb.slice(1, 4).map(channel => Math.max(0, Math.min(255, Math.round(Number(channel))))
            .toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    }

    function getCollabUser(properties) {
        return {
            name: properties.collab_user_name || "Anonymous",
            color: normalizeCollabColor(properties.collab_cursor_color),
        };
    }
    instance.data.getCollabUser = getCollabUser;

    function collaborationCaret(provider, properties) {
        // CollaborationCaret forwards only `user` to its render option, while
        // yCursorPlugin provides both `user` and `clientId`. Use the raw plugin
        // so retained ProseMirror widgets can be repainted by stable client ID
        // when a collaborator changes their name or color.
        const cursors = new Map();
        let storage = null;
        function usersFromAwareness() {
            return Array.from(provider.awareness.getStates().entries()).map(([clientId, value]) => ({
                clientId,
                ...(value?.user || {}),
            }));
        }
        function paint(cursor, user) {
            const color = user.color || "#958DF1";
            cursor.style.borderColor = color;
            cursor.firstChild.style.backgroundColor = color;
            cursor.firstChild.textContent = user.name || "Anonymous";
        }
        function refresh() {
            const states = provider.awareness.getStates();
            if (storage) storage.users = usersFromAwareness();
            for (const [clientId, cursor] of cursors) {
                if (!states.has(clientId)) cursors.delete(clientId);
                else paint(cursor, states.get(clientId).user || {});
            }
        }
        return window.tiptap.CollaborationCaret.extend({
            onCreate() {
                this.parent?.();
                storage = this.storage;
                provider.awareness.on("update", refresh);
                provider.awareness.setLocalStateField("user", this.options.user);
                refresh();
            },
            onDestroy() {
                provider.awareness.off("update", refresh);
                cursors.clear();
                if (storage) storage.users = [];
                storage = null;
                this.parent?.();
            },
            addProseMirrorPlugins() {
                return [window.tiptap.yCursorPlugin(provider.awareness, {
                    cursorBuilder: (user, clientId) => {
                        let cursor = cursors.get(clientId);
                        if (!cursor) {
                            cursor = document.createElement("span");
                            cursor.className = "collaboration-carets__caret";
                            const label = document.createElement("div");
                            label.className = "collaboration-carets__label";
                            cursor.appendChild(label);
                            cursors.set(clientId, cursor);
                        }
                        paint(cursor, user);
                        return cursor;
                    },
                    selectionBuilder: (user) => this.options.selectionRender(user),
                })];
            },
        }).configure({
            provider,
            user: getCollabUser(properties),
        });
    }

    function maybeSetupCollaboration(instance, properties, options, extensions) {
        if (!properties.collab_active) return;
        instance.data.debug("collaboration is active, provider:", properties.collabProvider);
        // A different shared destination starts without the "has synced" marker (DEF-2259); a retry
        // of the same destination keeps it.
        const destination = instance.data.collabDestinationKey(instance.data._currentCollaborationConfiguration);
        if (instance.data._collabSyncedKey !== destination) instance.data._collabSyncedKey = null;
        // Store initial content before removing — used to populate new (empty) collab documents
        instance.data.collabInitialContent = options.content;
        instance.data.collabHasSynced = false;
        instance.data.collabInitialContentSet = false;
        // removes initialContent -- normally a collab document will have some document in the cloud.
        delete options.content;

        if (!properties.collab_active) {
            instance.data.debug("collab is not active");
            return;
        }
        if (properties.collabProvider === "liveblocks") {
            setupLiveblocks(extensions, properties);
            return;
        }

        if (properties.collabProvider === "tiptap") {
            setupTiptapCloud(extensions, properties);
            return;
        }

        if (properties.collabProvider === "custom") {
            setupCustomHocuspocus(extensions, properties);
            return;
        }
    }
    instance.data.maybeSetupCollaboration = maybeSetupCollaboration;

    function setupCustomHocuspocus(extensions, properties) {
        instance.data.debug("setting up custom Hocuspocus collab");
        const { HocuspocusProvider, Collaboration } = window.tiptap;
        const custom_url = (properties.collab_url || "").replace(/\/+$/, "") + "/" + instance.data.collaborationAppId(properties);
        try {
            instance.data.provider = new HocuspocusProvider(instance.data.guardCollabCallbacks({
                document: instance.data._collabDocument,
                url: custom_url,
                name: properties.collab_doc_id,
                token: properties.collab_jwt,
                onStatus: ({ status }) => {
                    instance.data.publishCollabStatus(status);
                },
                onConnect() {
                    instance.data.publishCollabStatus("connected");
                },
                onAuthenticated() {
                    instance.data.debug("custom collab authenticated");
                    instance.data._collabRetryCount = 0; // reset on success
                },
                onAuthenticationFailed: () => {
                    instance.data.handleCollabAuthFailure("Custom collab");
                },
                onSynced: () => {
                    instance.data.debug("custom collab synced");
                    instance.data.collabHasSynced = true;
                    instance.publishState("collab_synced", true);
                    instance.triggerEvent("collab_synced");
                    instance.data.maybeSetCollabInitialContent();
                },
                onDisconnect: () => {
                    instance.data.publishCollabStatus("disconnected");
                    instance.publishState("collab_synced", false);
                    instance.data.collabHasSynced = false;
                },
                onDestroy() {
                    instance.data.debug("custom collab destroyed");
                },
                onAwarenessChange: ({ states }) => {
                    instance.publishState("collab_connected_users", states.length);
                },
                onStateless: ({ payload }) => {
                    instance.data.debug("custom collab stateless message:", payload);
                },
            }));

            // Also register synced handler via .on() as backup
            const generation = instance.data._collabGeneration;
            instance.data.provider.on("synced", () => {
                if (generation !== instance.data._collabGeneration) return;
                instance.data.collabHasSynced = true;
                instance.publishState("collab_synced", true);
                instance.data.maybeSetCollabInitialContent();
            });

            extensions.push(
                Collaboration.configure({
                    document: instance.data.provider.document,
                }),
                collaborationCaret(instance.data.provider, properties),
            );
            instance.data.debug("custom Hocuspocus provider created successfully");
        } catch (error) {
            const message = "Error setting up custom collab: ";
            context.reportDebugger(message + error);
            throw error;
        }
        return;
    }

    function setupTiptapCloud(extensions, properties) {
        instance.data.debug("setting up Tiptap Cloud collab");

        const { HocuspocusProvider, Collaboration } = window.tiptap;
        const url = `wss://${instance.data.collaborationAppId(properties)}.collab.tiptap.cloud`;
        try {
            instance.data.provider = new HocuspocusProvider(instance.data.guardCollabCallbacks({
                document: instance.data._collabDocument,
                url: url,
                name: properties.collab_doc_id,
                token: properties.collab_jwt,
                onConnect: () => {
                    instance.data.publishCollabStatus("connected");
                },
                onAuthenticated: () => {
                    instance.data.debug("Tiptap Cloud authenticated");
                    instance.data._collabRetryCount = 0; // reset on success
                },
                onAuthenticationFailed: () => {
                    instance.data.handleCollabAuthFailure("Tiptap Cloud");
                },
                onStatus: ({ status }) => {
                    instance.data.publishCollabStatus(status);
                },
                onSynced: () => {
                    instance.data.debug("Tiptap Cloud synced");
                    instance.data.collabHasSynced = true;
                    instance.publishState("collab_synced", true);
                    instance.triggerEvent("collab_synced");
                    instance.data.maybeSetCollabInitialContent();
                },
                onDisconnect: () => {
                    instance.data.publishCollabStatus("disconnected");
                    instance.publishState("collab_synced", false);
                    instance.data.collabHasSynced = false;
                },
                onAwarenessChange: ({ states }) => {
                    instance.publishState("collab_connected_users", states.length);
                },
            }));

            // Also register synced handler via .on() as backup
            const generation = instance.data._collabGeneration;
            instance.data.provider.on("synced", () => {
                if (generation !== instance.data._collabGeneration) return;
                instance.data.collabHasSynced = true;
                instance.publishState("collab_synced", true);
                instance.data.maybeSetCollabInitialContent();
            });

            instance.data.debug("Tiptap Cloud provider created successfully");
        } catch (error) {
            const message = "Error setting up Tiptap Cloud collab: ";
            context.reportDebugger(message + error);
            throw error;
        }

        extensions.push(
            Collaboration.configure({
                document: instance.data.provider.document,
            }),
            collaborationCaret(instance.data.provider, properties),
        );

        return;
    }

    function setupLiveblocks(extensions, properties) {
        instance.data.debug("setting up collab with Liveblocks");
        if (!properties.liveblocksPublicApiKey) {
            context.reportDebugger("Liveblocks is selected but there's no plublic API key");
            return;
        }

        const { createClient, LiveblocksProvider, Collaboration } = window.tiptap;

        const generation = instance.data._collabGeneration;
        const current = (handler) => (...args) => {
            if (generation === instance.data._collabGeneration) handler(...args);
        };
        const own = (dispose) => instance.data._collabDisposers.push(dispose);

        try {
            const client = createClient({
                publicApiKey: properties.liveblocksPublicApiKey,
            });

            const { room, leave } = client.enterRoom(properties.collab_doc_id, {
                initialPresence: {},
            });
            own(leave);

            // Liveblocks' room status is the connection state; the provider's
            // sync event says whether the shared document has loaded.
            let Provider = null;
            const publishUsers = () => {
                if (Provider) instance.publishState("collab_connected_users", Provider.awareness.getStates().size);
            };
            // Report connection errors once until the room connects again, without
            // the raw payload: provider messages can contain room names or credentials.
            let errorReported = false;
            const publishRoomStatus = (status) => {
                if (status === "connected") errorReported = false;
                publishUsers();
                instance.data.publishCollabStatus(status === "connected" || status === "disconnected" ? status : "connecting");
                if (status !== "connected" && instance.data.collabHasSynced) publishSynced(false);
            };
            const publishSynced = (synced) => {
                if (synced === instance.data.collabHasSynced) return;
                instance.data.collabHasSynced = synced;
                instance.publishState("collab_synced", synced);
                if (!synced) return;
                instance.data.debug("Liveblocks synced");
                instance.triggerEvent("collab_synced");
                instance.data.maybeSetCollabInitialContent();
            };
            own(room.subscribe("status", current(publishRoomStatus)));
            own(room.subscribe("others", current(publishUsers)));
            own(room.subscribe("my-presence", current(publishUsers)));
            own(room.subscribe("error", current((error) => {
                let message;
                if (error?.context?.type === "ROOM_CONNECTION_ERROR") {
                    if (errorReported) return;
                    errorReported = true;
                    const code = error.context.code;
                    message = "Liveblocks connection error" + (code === undefined ? "" : " (code " + code + ")") +
                        ". Check the public API key and the room's permissions.";
                } else {
                    message = "Liveblocks error" + (error?.context?.type ? " (" + error.context.type + ")" : "") + ".";
                }
                instance.data.debug(message);
                context.reportDebugger(message);
            })));

            const yDoc = instance.data._collabDocument;
            Provider = new LiveblocksProvider(room, yDoc);
            instance.data.provider = Provider;
            Provider.on("sync", current(publishSynced));
            publishRoomStatus(room.getStatus());
            if (Provider.synced) publishSynced(true);

            extensions.push(
                Collaboration.configure({
                    document: yDoc,
                }),
                collaborationCaret(Provider, properties),
            );
        } catch (error) {
            context.reportDebugger("There was an error setting up Liveblocks. " + error);
            throw error;
        }

        return extensions;
    }
    instance.data.setupLiveblocks = setupLiveblocks;
} catch (error) {
    console.error("[Tiptap] error in initialize:", error);
}

// MentionList
instance.data.MentionList = class MentionList {
    constructor(stuff) {
        const { props, editor } = stuff;
        this.items = props.items;
        this.command = props.command;
        this.selectedIndex = 0;
        this.randomId = props.randomId;
        this.triggerChar = props.triggerChar;
        this.editor = editor;
        this.initElement();
        this.updateItems(this);
    }

    initElement() {
        this.element = document.createElement("div");
        this.element.className = "items_" + this.randomId;

        this.element.addEventListener("click", this.handleClick.bind(this));
        this.element.addEventListener("keydown", this.handleKeyDown.bind(this));
    }

    handleClick(event) {
        const target = event.target.closest(".item");
        const index = Array.from(this.element.children).indexOf(target);
        if (index !== -1) {
            this.selectItem(index);
            this.updateSelection(index);
        }
    }

    updateItems(props) {
        this.items = props.items;
        this.selectedIndex = 0;
        this.redraw();
    }

    updateProps(props) {
        this.range = props.range;
        this.editor = props.editor;
    }

    redraw() {
        this.element.innerHTML = "";
        const fragment = document.createDocumentFragment();

        this.items.forEach((item, index) => {
            const button = document.createElement("button");
            button.textContent = item.label;
            button.className = "item" + (index === this.selectedIndex ? " is-selected" : "");
            fragment.appendChild(button);
        });

        this.element.appendChild(fragment);
    }

    selectItem(index) {
        const item = this.items[index];
        const editor = this.editor;
        const range = this.range;
        // Nothing matched (or items are still loading): insert nothing rather
        // than an empty mention.
        if (!item) return;

        let inserted;
        if (range) {
            inserted = editor.commands.insertContentAt(range, {
                type: "mention",
                attrs: {
                    label: item.label,
                    id: item.id,
                },
            });
            editor.commands.insertContent(" ");
            editor.commands.setTextSelection(range.from + 1);
        } else {
            const docBefore = editor.state.doc;
            this.command(item);
            inserted = editor.state.doc !== docBefore;
        }

        // Only a user's local suggestion acceptance announces a mention; paste,
        // undo/redo, loaded content and remote edits never reach this path.
        if (inserted) {
            instance.publishState("mentioned_id", item.id == null ? "" : String(item.id));
            instance.publishState("mentioned_label", item.label == null ? "" : String(item.label));
            instance.publishState("mentioned_trigger_char", this.triggerChar);
            instance.triggerEvent("mention_created");
        }
    }

    updateSelection(index) {
        const previouslySelected = this.element.querySelector(".is-selected");
        if (previouslySelected) previouslySelected.classList.remove("is-selected");

        const newSelected = this.element.children[index];
        if (newSelected) newSelected.classList.add("is-selected");

        this.selectedIndex = index;
    }

    handleKeyDown(event) {
        switch (event.key) {
            case "ArrowUp":
                this.moveSelection(-1);
                event.preventDefault();
                break;
            case "ArrowDown":
                this.moveSelection(1);
                event.preventDefault();
                break;
            case "Enter":
                this.selectItem(this.selectedIndex);
                event.preventDefault();
                break;
            case "Tab":
                this.selectItem(this.selectedIndex);
                event.preventDefault();
                break;
        }
    }

    moveSelection(direction) {
        const itemLength = this.items.length;
        const newIndex = (this.selectedIndex + direction + itemLength) % itemLength;
        this.updateSelection(newIndex);
        this.redraw();
    }
};

function configureSuggestion(instance, properties) {
    const char = properties.mention_triggerChar || "@";
    return {
        char,
        items: ({ query }) => {
            if (typeof query !== "string") {
                // console.log("thing passed to Mention is not a string, returning. Typeof query: ", typeof query);
                return [];
            }
            const length = properties.mention_list.length();
            const source_list = properties.mention_list.get(0, length);
            const mention_list = source_list.map((item) => {
                return {
                    label: item.get(properties.mention_field_label),
                    id: item.get(properties.mention_field_id),
                };
            });
            // console.log("mention_list", mention_list);
            const query_result = mention_list.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

            return query_result;
        },

        render: () => {
            let popup, component;

            return {
                onStart: (props) => {
                    // Submit on Enter leaves Enter to the open list.
                    instance.data.suggestionOpen = true;
                    props.randomId = instance.data.randomId;
                    props.triggerChar = char;
                    component = new instance.data.MentionList({
                        props,
                        editor: props.editor,
                    });
                    popup = window.tiptap.tippy("body", {
                        getReferenceClientRect: props.clientRect,
                        appendTo: () => document.body,
                        content: component.element,
                        showOnCreate: true,
                        interactive: true,
                        trigger: "manual",
                        placement: "bottom-start",
                    });
                },

                onUpdate: (props) => {
                    if (!props.clientRect) {
                        return;
                    }

                    component.updateProps(props);

                    popup[0].setProps({
                        getReferenceClientRect: props.clientRect,
                    });

                    const newItems = component.updateItems(props);
                    popup[0].setContent(newItems);
                },

                onKeyDown: ({ event, editor }) => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        component.selectItem(component.selectedIndex);
                        return true;
                    }

                    return component.handleKeyDown(event);
                },

                onExit: () => {
                    instance.data.suggestionOpen = false;
                    popup[0].destroy();
                    component.element.remove();
                },
            };
        },
    };
}
instance.data.configureSuggestion = configureSuggestion;

instance.data.rgbToHex = function (colorString) {
    instance.data.debug("rgbToHex", colorString);

    // Regular expressions for RGB and RGBA
    const rgbRegex = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/;
    const rgbaRegex = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/;

    let match = colorString.match(rgbRegex) || colorString.match(rgbaRegex);

    if (!match) {
        console.error('Invalid color string format. Expected "rgb(r, g, b)" or "rgba(r, g, b, a)"');
        return null;
    }

    // Convert the extracted values to integers
    const r = parseInt(match[1], 10);
    const g = parseInt(match[2], 10);
    const b = parseInt(match[3], 10);

    // Handle alpha if present (for RGBA)
    let a = match[4] ? parseFloat(match[4]) : 1;

    // Ensure the values are within the valid range
    const clamp = (val) => Math.min(255, Math.max(0, val));

    // Convert to hex and pad with zeros if necessary
    const toHex = (val) => clamp(val).toString(16).padStart(2, "0");

    // Combine the hex values
    let hex = "#" + toHex(r) + toHex(g) + toHex(b);

    // Add alpha to hex if it's less than 1
    if (a < 1) {
        const alpha = Math.round(a * 255)
            .toString(16)
            .padStart(2, "0");
        hex += alpha;
    }

    return hex;
};

// Publish the Find & Replace extension storage as one JSON state so Bubble
// workflows can render their own search UI without reaching into the editor.
function publishFindReplaceState(editor) {
    const storage = editor.storage.findAndReplace;
    const state = storage
        ? {
            searchTerm: storage.searchTerm,
            replaceTerm: storage.replaceTerm,
            currentMatch: storage.currentIndex === null ? 0 : storage.currentIndex + 1,
            matchCount: storage.results.length,
            caseSensitive: storage.caseSensitive,
            useRegex: storage.useRegex,
            wholeWord: storage.wholeWord,
        }
        : instance.data.emptyFindReplaceState();

    instance.publishState("find_replace_state", JSON.stringify(state));
}
instance.data.publishFindReplaceState = publishFindReplaceState;

// Publish only the serializable Table of Contents fields. Tiptap's storage also
// contains Editor, ProseMirror Node, and HTMLElement references that cannot be
// exposed through a Bubble text state.
function publishTableOfContentsState(editor, anchors, forceEvent = false) {
    const content = anchors || editor.storage.tableOfContents?.content || [];
    const state = content.map((anchor) => ({
        id: anchor.id,
        textContent: anchor.textContent,
        level: anchor.level,
        originalLevel: anchor.originalLevel,
        itemIndex: anchor.itemIndex,
        pos: anchor.pos,
        isActive: anchor.isActive,
        isScrolledOver: anchor.isScrolledOver,
    }));
    const json = JSON.stringify(state);
    const changed = json !== instance.data._tableOfContentsJSON;

    if (changed) {
        instance.data._tableOfContentsJSON = json;
        instance.publishState("table_of_contents", json);
    }
    if ((changed || forceEvent) && instance.data.editor_is_ready) {
        instance.triggerEvent("table_of_contents_updated");
    }
}
instance.data.publishTableOfContentsState = publishTableOfContentsState;

instance.data.refreshTableOfContents = function (forceEvent = false) {
    const editor = instance.data.editor;
    if (!editor || !instance.data.ext?.tableofcontents) return;
    try {
        if (typeof editor.commands.updateTableOfContents === "function") {
            editor.commands.updateTableOfContents();
        }
    } catch (error) {
        instance.data.debug("updateTableOfContents failed", error);
    }
    instance.data.publishTableOfContentsState(editor, null, forceEvent);
};

function scrollToTableOfContentsHeading(headingId, options) {
    const headings = instance.data.editor.storage.tableOfContents?.content || [];
    const heading = headings.find((item) => item.id === headingId);

    if (!heading) return false;
    heading.dom.scrollIntoView(options);
    return true;
}
instance.data.scrollToTableOfContentsHeading = scrollToTableOfContentsHeading;

// Publish all formatting-related active states for the current cursor/selection.
// Called from both onTransaction and onSelectionUpdate to avoid duplication.
function publishActiveStates(editor) {
    instance.publishState("bold", editor.isActive("bold"));
    instance.publishState("italic", editor.isActive("italic"));
    instance.publishState("strike", editor.isActive("strike"));
    instance.publishState("h1", editor.isActive("heading", { level: 1 }));
    instance.publishState("h2", editor.isActive("heading", { level: 2 }));
    instance.publishState("h3", editor.isActive("heading", { level: 3 }));
    instance.publishState("h4", editor.isActive("heading", { level: 4 }));
    instance.publishState("h5", editor.isActive("heading", { level: 5 }));
    instance.publishState("h6", editor.isActive("heading", { level: 6 }));
    instance.publishState("body", !editor.isActive("heading"));
    instance.publishState("orderedList", editor.isActive("orderedList"));
    instance.publishState("bulletList", editor.isActive("bulletList"));
    instance.publishState("sinkListItem", editor.can().sinkListItem("listItem"));
    instance.publishState("liftListItem", editor.can().liftListItem("listItem"));
    instance.publishState("blockquote", editor.isActive("blockquote"));
    instance.publishState("codeBlock", editor.isActive("codeBlock"));
    instance.publishState("taskList", editor.isActive("taskList"));
    instance.publishState("taskItem", editor.isActive("taskItem"));
    instance.publishState("link", editor.isActive("link"));
    instance.publishState("url", editor.getAttributes("link").href);
    instance.publishState("align_left", editor.isActive({ textAlign: "left" }));
    instance.publishState("align_center", editor.isActive({ textAlign: "center" }));
    instance.publishState("align_right", editor.isActive({ textAlign: "right" }));
    instance.publishState("align_justified", editor.isActive({ textAlign: "justify" }));
    instance.publishState("highlight", editor.isActive("highlight"));
    instance.publishState("underline", editor.isActive("underline"));
    instance.publishState("table", editor.isActive("table"));
    instance.publishState("subscript", editor.isActive("subscript"));
    instance.publishState("superscript", editor.isActive("superscript"));
    instance.publishState("details", editor.isActive("details"));

    const textStyle = editor.getAttributes("textStyle");
    if (textStyle && textStyle.color) {
        const color = textStyle.color;
        try {
            const hexColor = instance.data.rgbToHex(color);
            instance.data.textStyleColor = hexColor;
        } catch (error) {
            console.warn(`Failed to convert color to hex: ${color}`, error);
            instance.data.textStyleColor = color; // Fallback to original color value
        }
    } else {
        instance.data.textStyleColor = "";
    }
    instance.publishState("color", instance.data.textStyleColor);

    const publishTextStyleAttr = (attr, stateName) => {
        instance.publishState(stateName, textStyle && textStyle[attr] ? textStyle[attr] : "");
    };
    publishTextStyleAttr("fontFamily", "font_family");
    publishTextStyleAttr("fontSize", "font_size");
    publishTextStyleAttr("lineHeight", "line_height");
    publishTextStyleAttr("backgroundColor", "background_color");
    publishMathStates(editor);
}
instance.data.publishActiveStates = publishActiveStates;

// Selected math LaTeX / type describe the selected formula, or are empty.
function publishMathStates(editor) {
    const node = editor.state.selection.node;
    const type = { inlineMath: "inline", blockMath: "block" }[node?.type.name];
    instance.publishState("selected_math_latex", type ? node.attrs.latex || "" : "");
    instance.publishState("selected_math_type", type || "");
}
instance.data.publishMathStates = publishMathStates;

// A click on a formula in an editable editor selects it, publishes the math
// states, then fires Math clicked (Bubble events carry no payload). Read-only
// editors ignore it.
instance.data.clickMath = function (pos) {
    const editor = instance.data.editor;
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    editor.commands.setNodeSelection(pos);
    publishMathStates(editor);
    instance.triggerEvent("math_clicked");
};

function findParentBlock(state, pos) {
    const $pos = state.doc.resolve(pos);
    for (let depth = $pos.depth; depth > 0; depth--) {
        const node = $pos.node(depth);
        if (node.type.isBlock) {
            return { node, pos: $pos.before(depth), depth };
        }
    }
    return null;
}
instance.data.findParentBlock = findParentBlock;

function getSelection(editor) {
    const { state, view } = editor;
    const { from, to } = view.state.selection;
    const text = state.doc.textBetween(from, to, "");
    instance.publishState("selected_text", text);
    instance.publishState("from", from);
    instance.publishState("to", to);

    if (from === to) {
        // No selection, clear states
        instance.publishState("selectedContent", null);
        instance.publishState("selectedHTML", null);
        instance.publishState("selectedJSON", null);
        return;
    }

    try {
        const $from = state.doc.resolve(from);
        const $to = state.doc.resolve(to);
        let parentNode = $from.parent;
        let parentNodeType = parentNode.type.name;

        // Map ProseMirror node types to HTML tags
        const nodeTypeToHtmlTag = {
            paragraph: "p",
            heading: "h" + (parentNode.attrs.level || "1"), // h1, h2, etc.
            bulletList: "ul",
            orderedList: "ol",
            listItem: "li",
            blockquote: "blockquote",
            codeBlock: "pre",
            horizontalRule: "hr",
            table: "table",
            tableRow: "tr",
            tableCell: "td",
            tableHeader: "th",
        };

        const selectedNode = state.doc.slice(from, to);
        const selectedJSON = selectedNode.toJSON();
        const content = selectedJSON.content;

        // Use the same extensions the editor was built with
        const extensions = instance.data.editorExtensions;

        // Generate HTML from the JSON using the utility function
        let selectedHTML = window.tiptap.generateHTML({ type: "doc", content: content }, extensions);

        // If the selection is just text, wrap it with the appropriate HTML tag
        if (content.length === 1 && content[0].type === "text") {
            const htmlTag = nodeTypeToHtmlTag[parentNodeType] || "p";
            selectedHTML = `<${htmlTag}>${selectedHTML}</${htmlTag}>`;
        }

        instance.publishState("selectedContent", text);
        instance.publishState("selectedHTML", selectedHTML);
        instance.publishState("selectedJSON", JSON.stringify(selectedJSON));
    } catch (error) {
        console.error("Error generating JSON or HTML:", error);
    }
}
instance.data.getSelection = getSelection;

// ─────────────────────────────────────────────────────────────
// setupEditor — called from update.js on first property load and rebuilds
// ─────────────────────────────────────────────────────────────

// Scalar properties, Bubble's flags, and the Bubble data construction reads.
// Other Things and lists are only read later, from editor callbacks.
instance.data.setupFingerprint = function (properties, bubbleData) {
    const values = Object.keys(properties).filter((key) => key !== "bubble").sort().map((key) => {
        const value = properties[key];
        return [key, (value !== null && typeof value === "object") || typeof value === "function" ? typeof value : value];
    });
    values.push(["auto_binding", !!properties.bubble.auto_binding()], ["fit_height", !!properties.bubble.fit_height()],
        ["bubble_data", bubbleData]);
    return JSON.stringify(values);
};

// Setup that is not attempted (for example while collaboration settings load)
// must not keep showing an earlier configuration's error.
instance.data.clearSetupFailure = function () {
    if (!instance.data._setupFailure) return;
    instance.data._setupFailure = null;
    instance.publishState("setup_error", "");
};

// Setup either builds a complete editor or leaves nothing behind. Invalid
// settings are rejected before any side effect; everything staged afterwards
// (wrapper, menus, provider, Y.Doc, editor) shares one rollback. An unchanged
// failed configuration is not retried on every Bubble update: changing a
// property or resetting the element retries it.
instance.data.setupEditor = function (properties, context) {
    const collaborationConfiguration = instance.data.collaborationConfiguration(properties);
    if (instance.data._collabAuthFailed || !instance.data.collaborationReady(collaborationConfiguration)) {
        instance.data.clearSetupFailure();
        return;
    }
    instance.data._currentCollaborationConfiguration = collaborationConfiguration;

    // Bubble throws from list reads while data is loading and re-runs update()
    // once it arrives. Read before any side effect so that signal escapes
    // without staging resources or latching a setup failure.
    const bubbleData = {
        allowedMimeTypes: properties.allowedMimeTypes
            ? properties.allowedMimeTypes.get(0, properties.allowedMimeTypes.length())
            : undefined,
    };
    const fingerprint = instance.data.setupFingerprint(properties, bubbleData);
    if (instance.data._setupFailure === fingerprint) return;

    function failSetup(message, error) {
        instance.data._setupFailure = fingerprint;
        instance.publishState("setup_error", message);
        instance.publishState("is_ready", false);
        instance.data.debug(message, error ?? "");
        context.reportDebugger(error ? message + " " + (error?.message || error) : message);
    }

    const initialContent = properties.bubble.auto_binding() ? properties.autobinding : properties.initialContent;
    let content = initialContent;
    if (properties.content_is_json && !instance.data._pendingRebuildContent) {
        // An empty JSON document starts empty instead of failing to parse.
        try {
            content = initialContent?.trim() ? JSON.parse(initialContent) : "";
        } catch (error) {
            failSetup("Initial content is not valid JSON. Provide Tiptap JSON or turn off \"Content is JSON?\".");
            return;
        }
    }

    let uniqueIdTypes = [];
    if (properties.ext_uniqueid) {
        uniqueIdTypes = (properties.extension_uniqueid_types || "").split(",").map((item) => item.trim()).filter(Boolean);
        if (uniqueIdTypes.length === 0) {
            failSetup("UniqueID extension is active but there are no types for it to target. You could target `paragraph, heading`, for example.");
            return;
        }
    }

    // buildEditor consumes these; a failed attempt hands them to the next one.
    const pendingRebuild = {
        content: instance.data._pendingRebuildContent,
        initialContent: instance.data._pendingRebuildInitialContent,
        collabDocument: instance.data._pendingCollabDocument,
    };
    try {
        buildEditor(properties, context, collaborationConfiguration, initialContent, content, uniqueIdTypes, bubbleData);
    } catch (error) {
        console.error("[Tiptap] failed trying to create the Editor:", error);
        // Copy CRDT state (including unsent operations) before disposal; the
        // provider may own and destroy the document it was given.
        if (pendingRebuild.collabDocument && instance.data._collabDocument) instance.data.preserveCollabDocument();
        instance.data.teardownEditor("editor setup failed");
        if (pendingRebuild.content && !instance.data._pendingRebuildContent) {
            instance.data._pendingRebuildContent = pendingRebuild.content;
            instance.data._pendingRebuildInitialContent = pendingRebuild.initialContent;
        }
        failSetup("The editor could not be created with the current settings.", error);
        return;
    }
    instance.data._setupFailure = null;
    instance.publishState("setup_error", "");
};

function buildEditor(properties, context, collaborationConfiguration, initialContent, content, uniqueIdTypes, bubbleData) {
    instance.data._collabGeneration++;
    instance.data.debug("starting editor setup");

    instance.data._lastProperties = properties;
    instance.publishState("removed_image_urls", []);
    instance.data.delay = properties.update_delay ?? 300;
    instance.data._boundRecordId = properties.autobinding_record_id || "";
    instance.data._lastBoundContent = properties.autobinding;
    instance.data._autobindingSave.receive(instance.data._boundRecordId, properties.autobinding);

    // A runtime AI Toolkit toggle tears down the editor and rebuilds it with a
    // new schema. Rebuilding must not reset an unsaved local document back to
    // this element's initialContent property. Prefer the preserved snapshot.
    instance.data._collabSeedIsSnapshot = !!instance.data._pendingRebuildContent;
    if (instance.data._pendingRebuildContent) {
        instance.data.initialContent = instance.data._pendingRebuildInitialContent ?? initialContent;
        content = instance.data._pendingRebuildContent;
        instance.data._pendingRebuildContent = null;
        instance.data._pendingRebuildInitialContent = null;
    } else {
        instance.data.initialContent = initialContent;
    }

    let placeholder = properties.placeholder;
    let bubbleMenu = properties.bubbleMenu;
    let floatingMenu = properties.floatingMenu;

    let preserveWhitespace =
        properties.parseOptions_preserveWhitespace === "true" ? true : properties.parseOptions_preserveWhitespace === "false" ? false : "full";

    // create the editor div
    const randomId = (Math.random() + 1).toString(36).substring(3);
    instance.data.randomId = randomId;
    var d = document.createElement("div");
    d.id = "tiptapEditor-" + randomId;
    d.style = "flex-grow: 1; display: flex;";
    instance.data.tiptapEditorID = d.id;
    instance.data._editorElement = d;
    instance.canvas.append(d);

    // pull libraries from window.tiptap
    const {
        Editor,
        Node,
        Extension,
        mergeAttributes,
        Plugin,
        PluginKey,
        Decoration,
        DecorationSet,
        ySyncPluginKey,
        absolutePositionToRelativePosition,
        relativePositionToAbsolutePosition,
        Document,
        HardBreak,
        Paragraph,
        Text,
        Bold,
        Italic,
        Strike,
        Underline,
        Code,
        Heading,
        Blockquote,
        CodeBlock,
        CodeBlockHighlight,
        lowlight,
        codeThemes,
        HorizontalRule,
        BulletList,
        OrderedList,
        ListItem,
        TaskList,
        TaskItem,
        FontFamily,
        Color,
        TextStyle,
        LineHeight,
        BackgroundColor,
        TextAlign,
        Highlight,
        Image,
        Resizable,
        Link,
        Youtube,
        Emoji,
        Table,
        TableRow,
        TableHeader,
        TableCell,
        Mention,
        CharacterCount,
        Dropcursor,
        Gapcursor,
        UndoRedo,
        Placeholder,
        TrailingNode,
        Focus,
        Selection,
        BubbleMenu,
        FloatingMenu,
        UniqueID,
        Subscript,
        Superscript,
        Typography,
        ListKeymap,
        FontSize,
        Details,
        DetailsContent,
        DetailsSummary,
        InvisibleCharacters,
        DragHandle,
        InlineMath,
        BlockMath,
        FindAndReplace,
        TableOfContents,
        ServerAiToolkit,
        getEditorContext,
    } = window.tiptap;

    // Store extension states for action files to reference
    instance.data.ext = {
        bold: properties.ext_bold,
        italic: properties.ext_italic,
        strike: properties.ext_strike,
        underline: properties.ext_underline,
        code: properties.ext_code,
        highlight: properties.ext_highlight,
        fontfamily: properties.ext_fontfamily,
        color: properties.ext_color,
        lineheight: properties.ext_lineheight,
        backgroundcolor: properties.ext_backgroundcolor,
        heading: properties.ext_heading,
        blockquote: properties.ext_blockquote,
        horizontalrule: properties.ext_horizontalrule,
        codeblock: properties.ext_codeblock,
        bulletlist: properties.ext_bulletlist,
        orderedlist: properties.ext_orderedlist,
        tasklist: properties.ext_tasklist,
        image: properties.ext_image,
        youtube: properties.ext_youtube,
        emoji: !!properties.ext_emoji,
        link: properties.ext_link,
        table: properties.ext_table,
        bubblemenu: properties.ext_bubblemenu,
        floatingmenu: properties.ext_floatingmenu,
        placeholder: properties.ext_placeholder,
        textalign: properties.ext_textalign,
        dropcursor: properties.ext_dropcursor,
        gapcursor: properties.ext_gapcursor,
        history: properties.ext_history,
        hardbreak: properties.ext_hardbreak,
        mention: properties.ext_mention,
        uniqueid: properties.ext_uniqueid,
        subscript: properties.ext_subscript,
        superscript: properties.ext_superscript,
        fontsize: properties.ext_fontsize,
        details: properties.ext_details,
        invisiblecharacters: properties.ext_invisiblecharacters,
        draghandle: properties.ext_draghandle,
        // Only report Find & Replace as active when the runtime really provides it,
        // so its actions report "extension not active" instead of throwing.
        findreplace: !!properties.ext_find_replace && !!window.tiptap?.FindAndReplace,
        tableofcontents: properties.ext_table_of_contents,
        math: !!properties.ext_math,
    };

    // parse heading levels
    instance.data.headings = [];
    if (properties.ext_heading) {
        properties.headings.split(",").map((item) => {
            instance.data.headings.push(parseInt(item));
        });
    }

    // ── Build extensions ─────────────────────────────────────

    const extensions = [
        Document,
        Paragraph,
        Text,
        ListItem,
        TextStyle,
        CharacterCount.configure({
            limit: properties.characterLimit || null,
        }),
    ];

    if (properties.ext_uniqueid) {
        let attributeName = properties.extension_uniqueid_attrName || "id";
        instance.data.debug("UniqueID attributeName:", attributeName);

        extensions.push(
            UniqueID.configure({
                types: uniqueIdTypes,
                attributeName: attributeName,
            }),
        );
    }

    // ── Extension toggles (each controlled by its own yes/no property) ──

    if (properties.ext_dropcursor) {
        const dropcursorConfig = {};
        if (properties.dropcursor_color) dropcursorConfig.color = properties.dropcursor_color;
        if (properties.dropcursor_width) dropcursorConfig.width = properties.dropcursor_width;
        extensions.push(Dropcursor.configure(dropcursorConfig));
    }
    if (properties.ext_gapcursor) extensions.push(Gapcursor);
    if (properties.ext_trailingnode) extensions.push(TrailingNode);
    if (properties.ext_focus) extensions.push(Focus.configure({ className: "has-focus", mode: properties.ext_focus_mode || "deepest" }));
    if (properties.ext_selection) extensions.push(Selection);
    if (properties.ext_ai_toolkit) extensions.push(ServerAiToolkit);
    if (properties.ext_find_replace) {
        // The Find & Replace extension is optional in the runtime bundle. A
        // missing export must degrade to "not active" instead of throwing here:
        // this code runs after teardownEditor on a rebuild, so a throw leaves the
        // element with no editor, no content states and is_ready false.
        if (window.tiptap?.FindAndReplace) {
            extensions.push(FindAndReplace.configure({ searchDebounceMs: 0 }));
        } else {
            context.reportDebugger(
                "The Find & Replace toggle is on, but this runtime version does not include the Find & Replace extension. The toggle and its Find, Replace and Replace all actions stay inactive until the runtime that provides it is loaded.",
            );
        }
    }
    if (properties.ext_table_of_contents) {
        const canvas = instance.canvas[0] || instance.canvas.get?.(0);
        let tableOfContentsScrollParent = window;
        if (canvas && !properties.bubble.fit_height()) {
            tableOfContentsScrollParent = canvas;
        } else {
            for (let element = canvas?.parentElement; element; element = element.parentElement) {
                if (element === document.body || element === document.documentElement) {
                    break;
                }
                const overflowY = window.getComputedStyle(element).overflowY;
                const inlineHeight = element.style.height.trim().toLowerCase();
                const inlineMaxHeight = element.style.maxHeight.trim().toLowerCase();
                const hasConstrainedHeight = (
                    inlineHeight && !/^(auto|max-content|min-content|fit-content)$/.test(inlineHeight)
                ) || (inlineMaxHeight && inlineMaxHeight !== "none");
                if (
                    /^(auto|scroll|overlay)$/.test(overflowY) &&
                    (element.scrollHeight > element.clientHeight || hasConstrainedHeight)
                ) {
                    tableOfContentsScrollParent = element;
                    break;
                }
            }
        }
        extensions.push(TableOfContents.configure({
            scrollParent: () => tableOfContentsScrollParent,
            onUpdate: (anchors) => instance.data.publishTableOfContentsState(instance.data.editor, anchors),
        }));
    }
    if (properties.ext_hardbreak) {
        extensions.push(HardBreak.configure({ keepMarks: properties.hardBreakKeepMarks }));
    }
    // Submit on Enter, for chat composers: Enter fires Enter pressed instead of
    // starting a new paragraph. Enter keeps its meaning with a modifier, while
    // an IME is composing, while a mention list is open, and in code blocks and
    // list items. Submit on Cmd+Enter fires it on Cmd/Ctrl+Enter, from anywhere.
    // The properties are read per keypress, so dynamic values apply without a
    // rebuild; when both are off this plugin does nothing.
    extensions.push(Extension.create({
        name: "submitOnEnter",
        priority: 1000,
        addProseMirrorPlugins() {
            const editor = this.editor;
            const enterHasMeaning = ({ $from }) => {
                for (let depth = $from.depth; depth > 0; depth--) {
                    if (["codeBlock", "listItem", "taskItem"].includes($from.node(depth).type.name)) return true;
                }
                return false;
            };
            return [new Plugin({
                key: new PluginKey("submitOnEnter"),
                props: {
                    handleKeyDown(view, event) {
                        const props = instance.data._lastProperties ?? properties;
                        if (event.key !== "Enter" || !(props.submit_on_enter || props.submit_on_mod_enter)) return false;
                        if (event.isComposing || event.keyCode === 229 || event.altKey) return false;
                        if (!view.editable || instance.data.suggestionOpen) return false;
                        if (event.ctrlKey || event.metaKey) {
                            if (!props.submit_on_mod_enter || event.shiftKey) return false;
                        } else {
                            if (!props.submit_on_enter || enterHasMeaning(view.state.selection)) return false;
                            if (event.shiftKey) {
                                // Hard Break inserts a line break. Without it, Shift+Enter
                                // starts a new paragraph, as Enter did before.
                                if (view.state.schema.nodes.hardBreak) return false;
                                return editor.commands.first(({ commands }) => [
                                    () => commands.createParagraphNear(),
                                    () => commands.liftEmptyBlock(),
                                    () => commands.splitBlock(),
                                ]);
                            }
                        }
                        // As on blur: settle pending content before the workflow runs.
                        if (!props.collab_active) instance.data.flushPendingContent();
                        instance.triggerEvent("enter_pressed");
                        return true;
                    },
                },
            })];
        },
    }));
    if (properties.ext_history && !properties.collab_active) extensions.push(UndoRedo);
    if (properties.ext_bold) extensions.push(Bold);
    if (properties.ext_italic) extensions.push(Italic);
    if (properties.ext_strike) extensions.push(Strike);
    if (properties.ext_fontfamily) extensions.push(FontFamily);
    if (properties.ext_color) extensions.push(Color);
    if (properties.ext_lineheight) extensions.push(LineHeight);
    if (properties.ext_backgroundcolor) extensions.push(BackgroundColor);
    if (properties.ext_heading) extensions.push(Heading.configure({ levels: instance.data.headings }));
    if (properties.ext_bulletlist) extensions.push(BulletList.configure({
        keepMarks: properties.list_keepMarks || false,
        keepAttributes: properties.list_keepAttributes || false,
    }));
    if (properties.ext_orderedlist) extensions.push(OrderedList.configure({
        keepMarks: properties.list_keepMarks || false,
        keepAttributes: properties.list_keepAttributes || false,
    }));
    if (properties.ext_tasklist) extensions.push(TaskList, TaskItem.configure({ nested: true }));

    if (properties.ext_mention) {
        if (!properties.mention_list) {
            instance.data.debug("tried to use Mention extension, but mention_list is empty. Mention extension not loaded");
        } else {
            const suggestion_config = instance.data.configureSuggestion(instance, properties);
            const mentionBaseUrl = typeof properties.mention_base_url === "string" && properties.mention_base_url.trim()
                ? properties.mention_base_url
                : "";
            extensions.push(
                Mention.extend({
                    parseHTML() {
                        return [
                            { tag: `span[data-type="${this.name}"]` },
                            { tag: `a[data-type="${this.name}"]`, priority: 60 },
                        ];
                    },
                }).configure({
                    HTMLAttributes: {
                        class: "mention",
                    },
                    renderHTML({ options, node }) {
                        const label = `${options.suggestion.char}${node.attrs.label ?? node.attrs.id}`;
                        if (!mentionBaseUrl) {
                            return ["span", options.HTMLAttributes, label];
                        }
                        return [
                            "a",
                            mergeAttributes({ href: `${mentionBaseUrl}${node.attrs.id}` }, options.HTMLAttributes),
                            label,
                        ];
                    },
                    deleteTriggerWithBackspace: true,
                    suggestion: suggestion_config,
                }),
            );
        }
    }

    if (properties.ext_highlight) extensions.push(Highlight.configure({ multicolor: properties.highlight_multicolor !== false }));
    if (properties.ext_underline) extensions.push(Underline);
    if (properties.ext_codeblock) {
        const codeBlockOptions = {
            exitOnTripleEnter: properties.codeblock_exitOnTripleEnter !== false,
            exitOnArrowDown: properties.codeblock_exitOnArrowDown !== false,
            defaultLanguage: properties.codeblock_defaultLanguage || null,
            enableTabIndentation: properties.codeblock_tabIndentation || false,
            tabSize: properties.codeblock_tabSize || 4,
        };
        // Syntax highlighting colours code with decorations only; the saved HTML is the same.
        // Needs lowlight from the runtime bundle; without it, plain code blocks.
        extensions.push(properties.code_highlight && CodeBlockHighlight
            ? CodeBlockHighlight.configure(codeBlockOptions)
            : CodeBlock.configure(codeBlockOptions));
    }
    if (properties.ext_code) extensions.push(Code);
    if (properties.ext_blockquote) extensions.push(Blockquote);
    if (properties.ext_horizontalrule) extensions.push(HorizontalRule);
    if (properties.ext_emoji) extensions.push(Emoji);
    if (properties.ext_youtube) extensions.push(Youtube.configure({
        nocookie: properties.youtube_nocookie !== false,
        allowFullscreen: properties.youtube_allowFullscreen !== false,
        addPasteHandler: properties.youtube_addPasteHandler !== false,
        width: properties.youtube_defaultWidth || 640,
        height: properties.youtube_defaultHeight || 480,
    }));
    if (properties.ext_table) {
        const tableResizable = properties.table_resizable !== false;
        extensions.push(
            Table.configure({
                resizable: tableResizable,
                handleWidth: properties.table_handleWidth || 5,
                cellMinWidth: properties.table_cellMinWidth || 25,
                lastColumnResizable: properties.table_lastColumnResizable !== false,
                allowTableNodeSelection: properties.table_allowNodeSelection || false,
            }),
            TableRow, TableHeader, TableCell, window.tiptap.MarkdownTable
        );
    }
    if (properties.ext_image) {
        const ImageExtension = properties.ext_textalign
            ? Image.extend({
                renderHTML({ HTMLAttributes }) {
                    const alignment = /text-align:\s*(left|center|right)/.exec(HTMLAttributes.style || "")?.[1];
                    const margins = {
                        left: "margin-left: 0; margin-right: auto",
                        center: "margin-left: auto; margin-right: auto",
                        right: "margin-left: auto; margin-right: 0",
                    }[alignment];
                    const alignedAttributes = margins
                        ? mergeAttributes(HTMLAttributes, { style: `display: block; ${margins}` })
                        : HTMLAttributes;

                    return ["img", mergeAttributes(this.options.HTMLAttributes, alignedAttributes)];
                },
            })
            : Image;

        extensions.push(ImageExtension.configure({ inline: properties.image_inline || false, allowBase64: properties.allowBase64 }), Resizable);
    }
    // Text typed at a link's right edge is plain text (WTF-262). Tiptap makes
    // links "inclusive" while autolink is on, so that text used to join the
    // link. Text typed as a link (after Set link with nothing selected, or over
    // a selected link) keeps the link until the caret moves.
    // Contract: docs/wtf-262/link-boundary-contract.md.
    function linkWithPlainRightEdge() {
        const typingLinkKey = new PluginKey("typingLink");
        return Link.extend({
            inclusive: () => false,
            addKeyboardShortcuts() {
                return {
                    ...this.parent?.(),
                    // At the end of a paragraph ArrowRight ends the link being
                    // typed; the caret still moves if it can.
                    ArrowRight: () => {
                        const typing = typingLinkKey.getState(this.editor.state);
                        const { $from, empty } = this.editor.state.selection;
                        if (typing && empty && $from.pos === $from.end()) {
                            this.editor.view.dispatch(this.editor.state.tr.removeStoredMark(typing.link));
                        }
                        return false;
                    },
                };
            },
            addProseMirrorPlugins() {
                const linkType = this.type;
                // The link on every character of a non-empty selection, if any.
                // Inline nodes without text (hard breaks, mentions) are ignored.
                const selectedLink = ({ doc, selection }) => {
                    if (selection.empty) return null;
                    let link = linkType.isInSet(selection.$from.nodeAfter?.marks || []);
                    doc.nodesBetween(selection.from, selection.to, node => {
                        if (link && node.isText && !link.isInSet(node.marks)) link = null;
                    });
                    return link;
                };
                const parentPlugins = (this.parent?.() || []).map((plugin) => {
                    if (!plugin.key?.startsWith("autolink$") || !plugin.spec?.appendTransaction) return plugin;
                    const appendTransaction = plugin.spec.appendTransaction;
                    return new Plugin({
                        ...plugin.spec,
                        appendTransaction(transactions, oldState, newState) {
                            // Tiptap >= 3.35 unlinks trailing whitespace in autolink's
                            // appendTransaction; keep spaces linked while actively typing
                            // a link (WTF-262).
                            if (typingLinkKey.getState(newState)) return null;
                            return appendTransaction.call(this, transactions, oldState, newState);
                        },
                    });
                });
                return [...parentPlugins, new Plugin({
                    key: typingLinkKey,
                    state: {
                        init: () => null,
                        // Text the user is typing as a link: { link, from, to }.
                        apply(tr, typing, oldState, newState) {
                            const own = tr.getMeta(typingLinkKey);
                            if (own) return own;
                            if (!tr.docChanged) {
                                // Moving the caret or dropping the stored link ends it.
                                if (!typing || tr.selectionSet) return null;
                                return tr.storedMarksSet && !typing.link.isInSet(tr.storedMarks || []) ? null : typing;
                            }
                            if (!newState.selection.empty) return null;
                            // Paste, drop, cut, remote collaboration edits and IME
                            // composition are not handled here. ProseMirror >= 1.46 marks
                            // ordinary DOM typing/Backspace with uiEvent: "input".
                            const uiEvent = tr.getMeta("uiEvent");
                            if ((uiEvent && uiEvent !== "input") || tr.getMeta("addToHistory") === false || tr.getMeta("composition")) return null;
                            // Only one text edit (typing, Backspace, an input rule); not
                            // mentions, images or several changes at once.
                            const step = tr.steps.length === 1 && tr.steps[0].toJSON();
                            if (!step || step.stepType !== "replace" || (step.slice?.content || []).some(node => node.type !== "text")) return null;
                            const $cursor = newState.selection.$from;
                            const { selection, storedMarks } = oldState;
                            let link, start;
                            if (typing) {
                                // Edits inside the link being typed keep it going.
                                if (step.from < typing.from || step.to > typing.to) return null;
                                ({ link } = typing);
                                start = typing.from;
                            } else {
                                // Text typed at the caret with Set link's stored mark, or
                                // typed over a whole selected link (it must replace it).
                                if (step.from !== selection.from) return null;
                                link = linkType.isInSet(storedMarks || [])
                                    || (!selection.empty && step.to === selection.to && selectedLink(oldState));
                                start = selection.from;
                            }
                            if (!link) return null;
                            const from = tr.mapping.map(start, -1);
                            if (from >= $cursor.pos || newState.doc.resolve(from).parent !== $cursor.parent) return null;
                            return { link, from, to: $cursor.pos };
                        },
                    },
                    appendTransaction(_transactions, _oldState, newState) {
                        const typing = typingLinkKey.getState(newState);
                        if (!typing || newState.storedMarks) return null;
                        const { link, from, to } = typing;
                        // Typing over a whole link drops it in ProseMirror; put it back.
                        return newState.tr.addMark(from, to, link)
                            .setStoredMarks(link.addToSet(newState.selection.$from.marks()))
                            .setMeta(typingLinkKey, typing);
                    },
                })];
            },
        });
    }

    if (properties.ext_link) {
        const linkConfig = {
            openOnClick: properties.link_openOnClick || false,
            autolink: properties.link_autolink !== false,
            linkOnPaste: properties.link_linkOnPaste !== false,
            defaultProtocol: properties.link_defaultProtocol || "https",
            HTMLAttributes: {},
        };
        if (properties.link_target) {
            linkConfig.HTMLAttributes.target = properties.link_target;
        }
        if (properties.link_rel) {
            linkConfig.HTMLAttributes.rel = properties.link_rel;
        }
        if (properties.link_protocols) {
            const protocols = properties.link_protocols.split(",").map(p => p.trim()).filter(Boolean)
                .map(p => ({ scheme: p, optionalSlashes: true }));
            if (protocols.length > 0) linkConfig.protocols = protocols;
        }
        extensions.push(linkWithPlainRightEdge().configure(linkConfig));
        if (!linkConfig.openOnClick) {
            // With Open on click off, a plain click selects the link for editing; Ctrl/⌘+click
            // (⌘ on Apple devices, where Ctrl+click is a right-click) opens it in a new tab.
            // Tiptap opens links only when openOnClick is on. Read-only editors and
            // non-editable anchors such as mentions are left to the browser, which opens them.
            const appleModifier = /Mac|iPhone|iPad/.test(navigator.platform);
            extensions.push(Extension.create({
                name: "openLinkOnModifierClick",
                addProseMirrorPlugins() {
                    return [new Plugin({
                        key: new PluginKey("openLinkOnModifierClick"),
                        props: {
                            handleClick(view, _pos, event) {
                                const modifier = appleModifier ? event.metaKey : event.ctrlKey;
                                if (!view.editable || event.button !== 0 || !modifier) return false;
                                const link = event.target?.closest?.("a[href]");
                                if (!link || !view.dom.contains(link) || !link.isContentEditable || !link.getAttribute("href")) return false;
                                const noreferrer = /noreferrer/.test(link.getAttribute("rel") || "");
                                window.open(link.href, "_blank", noreferrer ? "noopener,noreferrer" : "noopener");
                                return true;
                            },
                        },
                    })];
                },
            }));
        }
    }
    if (properties.ext_placeholder) extensions.push(Placeholder.configure({
        placeholder: placeholder,
        showOnlyWhenEditable: properties.placeholder_showOnlyWhenEditable !== false,
        showOnlyCurrent: properties.placeholder_showOnlyCurrent !== false,
        includeChildren: properties.placeholder_includeChildren || false,
    }));
    if (properties.ext_textalign) {
        const alignableTypes = ["heading", "paragraph"];
        if (properties.ext_image) alignableTypes.push("image");
        extensions.push(TextAlign.configure({ types: alignableTypes }));
    }

    // ── Phase 2 extensions ───────────────────────────────────

    if (properties.ext_subscript) extensions.push(Subscript);
    if (properties.ext_superscript) extensions.push(Superscript);
    if (properties.ext_fontsize) extensions.push(FontSize);
    if (properties.ext_typography) extensions.push(Typography);
    if (properties.ext_listkeymap) extensions.push(ListKeymap);
    if (properties.ext_details) {
        extensions.push(
            Details.configure({ persist: properties.details_persist || false }),
            DetailsContent,
            DetailsSummary,
        );
    }
    if (properties.ext_invisiblecharacters) {
        extensions.push(InvisibleCharacters.configure({
            visible: properties.invisiblecharacters_visible !== false,
        }));
    }
    if (properties.ext_draghandle) {
        // Centre the handle on the hovered block's first line: the first character of its
        // first non-blank text node, or for a block without text its first line box. The default aligns the handle with the
        // block's top edge, which sits above the text and differs per font size.
        let dragHandleBlock = null;
        const firstLineRect = (block) => {
            const box = block.getBoundingClientRect();
            const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
                // Document text only: skips widgets such as task checkbox labels and
                // collaboration caret names, which sit elsewhere on screen.
                acceptNode: (node) => (node.pmViewDesc && node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
            });
            const text = walker.nextNode();
            let top = box.top;
            let height = 0;
            if (text) {
                const range = document.createRange();
                range.setStart(text, 0);
                range.setEnd(text, 1);
                const glyph = range.getClientRects()[0];
                if (glyph) {
                    top = glyph.top;
                    height = glyph.height;
                }
            }
            if (!height) {
                const style = getComputedStyle(block);
                const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2 || 20;
                top = box.top + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0);
                height = Math.min(lineHeight, box.height || lineHeight);
            }
            return { x: box.left, y: top, left: box.left, top, right: box.right, bottom: top + height, width: box.width, height };
        };
        const dragHandleConfig = {
            render() {
                const el = document.createElement("div");
                el.classList.add("tiptap-drag-handle");
                el.innerHTML = "⠿";
                return el;
            },
            computePositionConfig: { placement: "left" },
            onNodeChange: ({ editor, pos }) => {
                dragHandleBlock = pos >= 0 ? editor.view.nodeDOM(pos) : null;
            },
            getReferencedVirtualElement: () => {
                const block = dragHandleBlock;
                if (!block || block.nodeType !== 1 || !block.isConnected) return null;
                return { getBoundingClientRect: () => firstLineRect(block) };
            },
        };

        if (properties.draghandle_nested) {
            dragHandleConfig.nested = true;
        }

        extensions.push(DragHandle.configure(dragHandleConfig));
    }

    // Mathematics (docs/wtf-234/math-contract.md). KaTeX loads from a pinned CDN
    // only here; formulas show raw LaTeX until it arrives. Invalid LaTeX renders
    // red instead of throwing. Stored HTML also carries the raw LaTeX as text so
    // it stays readable outside the editor. Added before CustomDiv so block
    // math keeps its own <div> parse rule.
    const mathKatexOptions = {
        inline: { throwOnError: false },
        block: { throwOnError: false, displayMode: true },
    };
    if (properties.ext_math) {
        window.tiptap.loadKatex().catch((error) => {
            context.reportDebugger("Mathematics: KaTeX could not be loaded, so formulas show their LaTeX source. " + error.message);
        });
        const mathNode = (extension, tag, type, katexOptions) => extension.extend({
            addAttributes() {
                return {
                    latex: {
                        default: "",
                        // HTML without data-latex (for example edited by hand) keeps its text as the formula.
                        parseHTML: (element) => element.getAttribute("data-latex") ?? element.textContent ?? "",
                        renderHTML: (attributes) => ({ "data-latex": attributes.latex }),
                    },
                };
            },
            renderHTML({ node, HTMLAttributes }) {
                return [tag, mergeAttributes(HTMLAttributes, { "data-type": type }), node.attrs.latex || ""];
            },
            addProseMirrorPlugins() {
                // Read-only: the browser would still select a clicked formula, and
                // ProseMirror would turn that into a formula selection.
                return [...(this.parent?.() || []), new Plugin({
                    props: {
                        handleDOMEvents: {
                            mousedown: (view, event) => {
                                if (view.editable || !event.target.closest?.(`[data-type="${type}"]`)) return false;
                                event.preventDefault();
                                return true;
                            },
                        },
                    },
                })];
            },
        }).configure({
            katexOptions,
            onClick: (node, pos) => instance.data.clickMath(pos),
        });
        extensions.push(
            mathNode(InlineMath, "span", "inline-math", mathKatexOptions.inline),
            mathNode(BlockMath, "div", "block-math", mathKatexOptions.block),
        );
    }

    // ── PreserveAttributes extension ─────────────────────────

    const PreserveAttributes = Extension.create({
        name: "preserveAttributes",

        addGlobalAttributes() {
            return [
                {
                    // Apply to all block nodes
                    types: ["paragraph", "heading", "blockquote", "codeBlock", "listItem", "table", "tableRow", "tableCell", "tableHeader"],
                    attributes: {
                        class: {
                            default: null,
                            parseHTML: (element) => element.getAttribute("class"),
                            renderHTML: (attributes) => {
                                if (!attributes.class) return {};
                                return { class: attributes.class };
                            },
                        },
                        style: {
                            default: null,
                            parseHTML: (element) => element.getAttribute("style"),
                            renderHTML: (attributes) => {
                                if (!attributes.style) return {};
                                return { style: attributes.style };
                            },
                        },
                        id: {
                            default: null,
                            parseHTML: (element) => element.getAttribute("id"),
                            renderHTML: (attributes) => {
                                if (!attributes.id) return {};
                                return { id: attributes.id };
                            },
                        },
                        "data-attributes": {
                            default: null,
                            parseHTML: (element) => {
                                const dataAttrs = {};
                                Array.from(element.attributes).forEach((attr) => {
                                    if (attr.name.startsWith("data-")) {
                                        dataAttrs[attr.name] = attr.value;
                                    }
                                });
                                return Object.keys(dataAttrs).length ? dataAttrs : null;
                            },
                            renderHTML: (attributes) => {
                                if (!attributes["data-attributes"]) return {};
                                return attributes["data-attributes"];
                            },
                        },
                    },
                },
                {
                    // Apply to inline marks
                    types: ["bold", "italic", "strike", "code", "link"],
                    attributes: {
                        class: {
                            default: null,
                            parseHTML: (element) => element.getAttribute("class"),
                            renderHTML: (attributes) => {
                                if (!attributes.class) return {};
                                return { class: attributes.class };
                            },
                        },
                        style: {
                            default: null,
                            parseHTML: (element) => element.getAttribute("style"),
                            renderHTML: (attributes) => {
                                if (!attributes.style) return {};
                                return { style: attributes.style };
                            },
                        },
                    },
                },
            ];
        },
    });

    // ── CustomDiv extension ──────────────────────────────────

    const CustomDivExtension = Node.create({
        name: "customDiv",
        group: "block",
        content: "block*",
        defining: true,

        addAttributes() {
            return {
                class: {
                    default: null,
                    parseHTML: (element) => element.getAttribute("class"),
                },
                style: {
                    default: null,
                    parseHTML: (element) => element.getAttribute("style"),
                },
                id: {
                    default: null,
                    parseHTML: (element) => element.getAttribute("id"),
                },
                "data-attributes": {
                    default: null,
                    parseHTML: (element) => {
                        const dataAttrs = {};
                        Array.from(element.attributes).forEach((attr) => {
                            if (attr.name.startsWith("data-")) {
                                dataAttrs[attr.name] = attr.value;
                            }
                        });
                        return Object.keys(dataAttrs).length ? dataAttrs : null;
                    },
                },
            };
        },

        parseHTML() {
            return [{ tag: "div" }];
        },

        renderHTML({ node, HTMLAttributes }) {
            const attrs = { ...node.attrs };

            // Merge data attributes
            if (attrs["data-attributes"]) {
                Object.assign(attrs, attrs["data-attributes"]);
                delete attrs["data-attributes"];
            }

            // Remove null/undefined attributes
            Object.keys(attrs).forEach((key) => {
                if (attrs[key] === null || attrs[key] === undefined) {
                    delete attrs[key];
                }
            });

            return ["div", { ...attrs, ...HTMLAttributes }, 0];
        },
    });

    if (properties.preserve_attributes) {
        extensions.push(PreserveAttributes);

        if (properties.preserve_unknown_tags) {
            // Add custom div support
            extensions.push(CustomDivExtension);
        }
    }

    // ── Image removal notifications ──────────────────────────

    function imageUrlsInDocument(doc) {
        const urls = new Set();
        doc.descendants((node) => {
            if (node.type.name === "image" && typeof node.attrs.src === "string" && node.attrs.src) {
                urls.add(node.attrs.src);
            }
        });
        return urls;
    }

    function publishImageRemovals(editor, transaction, appendedTransactions = []) {
        if (editor !== instance.data.editor || editor.isDestroyed) return;
        const transactions = [transaction, ...appendedTransactions];
        if (!transactions.some((item) => item.docChanged)) return;

        // setContent (including clearContent) always sets preventUpdate, even
        // when emitUpdate is true. Do not confuse replacing/resetting a whole
        // document with editing images. Still clear any old notification state.
        const replacement = transactions.some((item) => item.getMeta("preventUpdate") !== undefined);
        const remoteChange = properties.collab_active && transactions.some((item) =>
            typeof window.tiptap.isChangeOrigin !== "function" || window.tiptap.isChangeOrigin(item),
        );
        if (replacement || instance.data.isProgrammaticUpdate || remoteChange || !instance.data.editor_is_ready) {
            instance.publishState("removed_image_urls", []);
            return;
        }

        // Compare documents rather than upload history: loaded images count,
        // and deleting one copy of a repeated URL is not the last reference.
        // Undo restores images silently; redo removal and undo insertion notify.
        // History remains unchanged: this also applies when undo/redo crosses
        // an earlier setContent/clearContent document replacement.
        // Yjs-origin changes (including collab undo/redo) are suppressed above.
        const before = imageUrlsInDocument(transaction.before);
        const after = imageUrlsInDocument(editor.state.doc);
        const removed = [...before].filter((url) => !after.has(url));
        instance.publishState("removed_image_urls", removed);
        if (removed.length) {
            // Notification only. Never delete a file: undo, other documents,
            // and collaborators can still reference the same stored URL.
            instance.triggerEvent("image_deleted");
        }
    }

    // ── File upload handling ─────────────────────────────────

    // Upload placeholders: a chip with the file name and progress where the file will land.
    // A decoration, so it is never part of the document, its HTML or collaboration. Needs
    // Decoration from the runtime bundle; without it uploads work as before, without chips.
    const placeholderKey = new PluginKey("uploadPlaceholders");
    const placeholders = typeof Decoration === "function" && typeof DecorationSet === "function";
    let placeholderCounter = 0;

    function placeholderWidget(pos, spec) {
        const pct = Math.round((spec.progress || 0) * 100);
        const label = "Uploading " + spec.name + "\u2026" + (pct > 0 ? " " + pct + "%" : "");
        return Decoration.widget(pos, () => {
            const chip = document.createElement("span");
            chip.className = "tiptap-upload-placeholder";
            chip.contentEditable = "false";
            chip.textContent = label;
            return chip;
        }, { id: spec.id, key: spec.id + ":" + pct, side: spec.side, ignoreSelection: true });
    }

    function findPlaceholder(state, id) {
        return (placeholderKey.getState(state) || []).find((item) => item.id === id);
    }

    // In a collaborative editor a remote change replaces the whole document, which maps every
    // position to its start. Chips also keep a Yjs relative position, refreshed after each of
    // our own changes (y-tiptap writes local edits to Yjs during the dispatch) and resolved on
    // remote changes, as y-tiptap does for the cursor.
    function ySyncBinding(state) {
        const sync = ySyncPluginKey && relativePositionToAbsolutePosition ? ySyncPluginKey.getState(state) : null;
        return sync?.binding && !sync.binding.isDestroyed ? sync.binding : null;
    }

    function placeholderAction(editor, action) {
        if (!placeholders || editor.isDestroyed) return;
        try {
            editor.view.dispatch(editor.state.tr.setMeta(placeholderKey, action).setMeta("addToHistory", false));
            if (!action.update) refreshPlaceholderRels(editor);
        } catch (error) {
            instance.data.debug("upload placeholder:", error.message);
        }
    }

    function refreshPlaceholderRels(editor) {
        if (!placeholders || editor.isDestroyed) return;
        const binding = ySyncBinding(editor.state);
        const items = placeholderKey.getState(editor.state) || [];
        if (!binding || !items.length) return;
        const rels = {};
        for (const item of items) {
            try {
                rels[item.id] = absolutePositionToRelativePosition(item.pos, binding.type, binding.mapping);
            } catch (error) {
                rels[item.id] = null;
            }
        }
        editor.view.dispatch(editor.state.tr.setMeta(placeholderKey, { rels }).setMeta("addToHistory", false));
    }

    // Uploads in flight across this element (and its rebuilds): published as Files uploading,
    // and the page asks for confirmation before closing while any are left.
    instance.data.warnBeforeUnload ??= (event) => {
        event.preventDefault();
        event.returnValue = "";
    };
    function countUpload(delta) {
        const before = instance.data.uploadsInFlight || 0;
        const after = Math.max(0, before + delta);
        instance.data.uploadsInFlight = after;
        instance.publishState("files_uploading", after);
        if (!before && after) window.addEventListener("beforeunload", instance.data.warnBeforeUnload);
        if (before && !after) window.removeEventListener("beforeunload", instance.data.warnBeforeUnload);
    }

    // Insert an uploaded file where it was dropped (drop.pos, kept current while uploads run)
    // or at the cursor. Images as images; other files, with Insert links for uploaded files on,
    // as their name linked to the upload, or "name (address)" where links aren't allowed.
    function insertUploaded(editor, file, url, drop) {
        const isImage = file.type.startsWith("image/");
        if (isImage ? !editor.schema.nodes.image : !properties.insert_file_links) return;
        const size = editor.state.doc.content.size;
        const pos = drop && typeof drop.pos === "number" ? Math.min(drop.pos, size) : null;
        let content;
        if (isImage) {
            content = { type: "image", attrs: { src: url } };
        } else {
            const link = editor.schema.marks.link;
            const parent = editor.state.doc.resolve(pos ?? editor.state.selection.from).parent;
            const canLink = link && (!parent.inlineContent || (!parent.type.spec.code && parent.type.allowsMarkType(link)));
            content = canLink
                ? [{ type: "text", text: file.name, marks: [{ type: "link", attrs: { href: url } }] }, { type: "text", text: " " }]
                : [{ type: "text", text: file.name + " (" + url + ") " }];
        }
        try {
            if (pos === null) {
                if (isImage) editor.commands.setImage({ src: url });
                else editor.commands.insertContent(content);
            } else {
                // The range this insert covers, from its own mapping: Tiptap may replace more than
                // the drop point (a block dropped on an empty line replaces that line).
                // Includes appended transactions (e.g. Emoji turning characters into nodes).
                let mapping = null;
                const grab = ({ transaction, appendedTransactions = [] }) => {
                    if (!transaction.docChanged || mapping) return;
                    const trs = [transaction, ...appendedTransactions];
                    mapping = { map: (at, assoc) => trs.reduce((q, t) => t.mapping.map(q, assoc), at) };
                };
                editor.on("transaction", grab);
                try {
                    editor.commands.insertContentAt(pos, content);
                } finally {
                    editor.off("transaction", grab);
                }
                const from = mapping ? mapping.map(pos, -1) : pos;
                const to = mapping ? mapping.map(pos, 1) : pos;
                // The next file of this drop goes after this one.
                drop.pos = to;
                return { from, to };
            }
        } catch (error) {
            context.reportDebugger("Could not insert the uploaded file " + file.name + ": " + error.message);
        }
        return null;
    }

    function handleUpload(file, editor, drop, order = 0, count = 1, dropId = 0) {
        return new Promise((resolve, reject) => {
            if (!properties.attachFilesTo) {
                context.reportDebugger(
                    "Uploading a file, but there's no object to attach to. This file could be accessible by anyone. Consider the privacy implications.",
                );
            }

            const id = "upload-" + ++placeholderCounter;
            const at = typeof drop?.pos === "number" ? Math.min(drop.pos, editor.state.doc.content.size) : editor.state.selection.from;
            // Negative sides keep chips in drop order and before content inserted at the same spot.
            placeholderAction(editor, { add: { id, dropId, order, pos: at, name: file.name, side: order - count } });
            countUpload(1);
            let finished = false;
            const finish = (landed) => {
                if (finished) return;
                finished = true;
                placeholderAction(editor, { remove: id, landed });
                countUpload(-1);
            };
            let lastPct = 0;

            instance.publishState("fileUploadProgress", 0);
            try {
                instance.uploadFile(
                    file,
                    (err, url) => {
                        if (err) {
                            finish();
                            context.reportDebugger(err.message);
                            instance.publishState("fileUploadErrorMessage", err.message);
                            reject(err);
                            return;
                        }

                        let landed = null;
                        try {
                            if (!editor.isDestroyed) {
                                // Land where the chip is (it moved with any edits); else the tracked drop position.
                                const chip = placeholders ? findPlaceholder(editor.state, id) : undefined;
                                const range = insertUploaded(editor, file, url, chip ? { pos: chip.pos } : drop);
                                if (range) landed = { dropId, order, ...range };
                            }
                        } catch (error) {
                            context.reportDebugger("Could not insert the uploaded file " + file.name + ": " + error.message);
                        } finally {
                            finish(landed);
                        }
                        instance.data.fileUploadUrls.push(url);
                        instance.publishState("fileUploadUrls", instance.data.fileUploadUrls.slice());
                        instance.triggerEvent("fileUploaded");
                        resolve(url);
                    },
                    properties.attachFilesTo,
                    (progress) => {
                        instance.publishState("fileUploadProgress", progress);
                        const pct = Math.round(progress * 100);
                        if (pct === lastPct) return;
                        lastPct = pct;
                        placeholderAction(editor, { update: { id, progress } });
                    },
                );
            } catch (error) {
                finish();
                reject(error);
            }
        });
    }

    const allowedMimeTypes = bubbleData.allowedMimeTypes;

    // File drops and pastes. Replaces FileHandler, which drops files outside Allowed MIME
    // Types silently and, when none are left, does not prevent the event, so the browser
    // opened a dropped file and left the page. A file is refused only when nothing else would
    // happen with it; a drop or paste that also carries content (a web image's HTML, a file
    // name as text) falls back to ProseMirror as before. Refusals are expected, so they are
    // reported once through File upload error, without console or debugger noise.
    const typeAllowed = (file) => !allowedMimeTypes || !allowedMimeTypes.length || allowedMimeTypes.includes(file.type);
    const uploadable = (file) => {
        try {
            return typeAllowed(file) && instance.canUploadFile(file);
        } catch (error) {
            context.reportDebugger("Could not check whether this file may be uploaded: " + error.message);
            return false;
        }
    };
    const hasType = (data, ...types) => types.some((type) => Array.from(data.types).includes(type));

    function reportFileErrors(messages) {
        if (!messages.length) return;
        instance.publishState("fileUploadErrorMessage", messages.join(" "));
        instance.triggerEvent("fileUploadError");
    }

    async function uploadFiles(editor, files, pos) {
        instance.data.fileUploadUrls = [];
        const accepted = files.filter(uploadable);
        const refused = files.filter((file) => !accepted.includes(file));
        const messages = refused.length ? [refused.map((file) => '"' + file.name + '"').join(", ") + " can't be added here."] : [];
        // The drop position, mapped through every change made while the uploads run. A drop
        // just before a paragraph (e.g. into an empty editor) goes into that paragraph, so the
        // chip and file land inside it. Never into a code block.
        if (typeof pos === "number" && pos <= editor.state.doc.content.size) {
            const $pos = editor.state.doc.resolve(pos);
            const next = $pos.nodeAfter;
            if (!$pos.parent.inlineContent && next?.isTextblock && !next.type.spec.code) pos += 1;
        }
        const drop = { pos };
        let refreshQueued = false;
        const track = ({ transaction }) => {
            if (!transaction.docChanged) return;
            if (typeof drop.pos === "number") drop.pos = transaction.mapping.map(drop.pos);
            // Local edits (not remote ones, which are resolved from the Yjs positions) can move a
            // chip in ways Yjs positions don't follow, e.g. splitting its paragraph: refresh them
            // once this dispatch is done.
            if (ySyncPluginKey && !transaction.getMeta(ySyncPluginKey)?.isChangeOrigin && !refreshQueued) {
                refreshQueued = true;
                queueMicrotask(() => {
                    refreshQueued = false;
                    try {
                        refreshPlaceholderRels(editor);
                    } catch (error) {
                        instance.data.debug("upload placeholder:", error.message);
                    }
                });
            }
        };
        if (accepted.length) editor.on("transaction", track);
        try {
            if (accepted.length) {
                const dropId = ++placeholderCounter;
                const uploads = accepted.map((file, i) => handleUpload(file, editor, drop, i, accepted.length, dropId));
                instance.triggerEvent("upload_started");
                const urls = await Promise.all(uploads);
                instance.data.debug("file upload URLs:", urls);
                instance.publishState("fileUploadUrls", urls);
            }
        } catch (error) {
            console.error("Upload error:", error);
            context.reportDebugger(error.message);
            messages.push(error.message);
        } finally {
            editor.off("transaction", track);
        }
        reportFileErrors(messages);
    }

    extensions.push(
        Extension.create({
            name: "fileDropAndPaste",
            addProseMirrorPlugins() {
                const editor = this.editor;
                const plugins = [];
                if (placeholders) {
                    plugins.push(new Plugin({
                        key: placeholderKey,
                        // Chip positions are kept here and mapped through every change (never
                        // dropped, unlike widgets inside a replaced range); the decorations are
                        // rebuilt from them.
                        state: {
                            init: () => [],
                            apply(tr, items, _old, state) {
                                if (tr.docChanged && items.length) {
                                    const binding = ySyncPluginKey && tr.getMeta(ySyncPluginKey)?.isChangeOrigin ? ySyncBinding(state) : null;
                                    const size = tr.doc.content.size;
                                    items = items.map((item) => {
                                        let pos = null;
                                        if (binding && item.rel) {
                                            try {
                                                pos = relativePositionToAbsolutePosition(binding.doc, binding.type, item.rel, binding.mapping);
                                            } catch (error) {
                                                pos = null;
                                            }
                                        }
                                        return { ...item, pos: Math.min(pos ?? tr.mapping.map(item.pos, -1), size) };
                                    });
                                }
                                const action = tr.getMeta(placeholderKey);
                                if (!action) return items;
                                if (action.add) items = [...items, action.add];
                                if (action.remove) items = items.filter((item) => item.id !== action.remove);
                                if (action.landed) {
                                    // Later files of the same drop still waiting at that spot go after it.
                                    const { dropId, order, from, to } = action.landed;
                                    items = items.map((item) => (item.dropId === dropId && item.order > order && item.pos === from ? { ...item, pos: to } : item));
                                }
                                if (action.update) items = items.map((item) => (item.id === action.update.id ? { ...item, progress: action.update.progress } : item));
                                if (action.rels) items = items.map((item) => (item.id in action.rels ? { ...item, rel: action.rels[item.id] } : item));
                                return items;
                            },
                        },
                        props: {
                            decorations: (state) => {
                                const items = placeholderKey.getState(state);
                                return items.length ? DecorationSet.create(state.doc, items.map((item) => placeholderWidget(item.pos, item))) : null;
                            },
                        },
                    }));
                }
                return [
                    ...plugins,
                    new Plugin({
                        key: new PluginKey("fileDropAndPaste"),
                        props: {
                            handleDrop(view, event) {
                                const data = event.dataTransfer;
                                if (!data || !data.files.length || hasType(data, "application/x-prosemirror-slice")) return false;
                                const files = Array.from(data.files);
                                if (!files.some(uploadable) && hasType(data, "text/html", "text/uri-list", "text/plain")) return false;
                                event.preventDefault();
                                event.stopPropagation();
                                let pos;
                                try {
                                    pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
                                } catch (error) {
                                    pos = undefined; // no layout (e.g. tests): insert at the selection
                                }
                                uploadFiles(editor, files, pos);
                                return true;
                            },
                            handlePaste(_view, event) {
                                const data = event.clipboardData;
                                if (!data || !data.files.length || hasType(data, "text/html")) return false;
                                const files = Array.from(data.files);
                                if (!files.some(uploadable) && hasType(data, "text/plain")) return false;
                                event.preventDefault();
                                event.stopPropagation();
                                // A paste replaces the selection, as pasting text does.
                                if (!editor.state.selection.empty && files.some(uploadable)) editor.commands.deleteSelection();
                                uploadFiles(editor, files);
                                return true;
                            },
                        },
                    }),
                ];
            },
        }),
    );

    // Store extensions for use by getSelection's generateHTML
    instance.data.editorExtensions = extensions;

    // ── Parse options ────────────────────────────────────────

    const parseOptions = {
        preserveWhitespace: preserveWhitespace,
    };

    // If attribute preservation is enabled, add custom parsing
    if (properties.preserve_html_attributes) {
        parseOptions.transformPastedHTML = (html) => {
            // Pre-process HTML to ensure better attribute preservation
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, "text/html");

            // Find all div elements and ensure they're properly structured
            const divs = doc.querySelectorAll("div");
            divs.forEach((div) => {
                // Mark divs for preservation
                if (div.hasAttribute("style") || div.hasAttribute("class")) {
                    div.setAttribute("data-preserve-div", "true");
                }
            });

            return doc.body.innerHTML;
        };
    }

    // ── Editor options & callbacks ───────────────────────────

    // UndoRedo is optional (ext_history; also disabled while collab is active).
    // Lifecycle callbacks must never invoke commands that are not installed,
    // so publish false whenever undo/redo are unavailable.
    const publishUndoRedoStates = (editor) => {
        const can = editor.can();
        instance.publishState("can_undo", typeof can.undo === "function" ? can.undo() : false);
        instance.publishState("can_redo", typeof can.redo === "function" ? can.redo() : false);
    };

    const options = {
        element: d,
        editable: properties.isEditable,
        content: content,
        extensions: extensions,
        parseOptions: parseOptions,
        injectCSS: true,
        onCreate({ editor }) {
            if (editor !== instance.data.editor || editor.isDestroyed) return;
            instance.data.debug("editor created and ready");
            instance.data.editor_is_ready = true;
            // A user-property update can arrive before this async callback.
            if (typeof editor.commands.updateUser === "function") {
                const current = instance.data._lastProperties || properties;
                editor.commands.updateUser({
                    name: current.collab_user_name || "Anonymous",
                    color: current.collab_cursor_color || "#958DF1",
                });
            }
            instance.data._autobindingSave.resume(instance.data._pendingRebuildSave);
            delete instance.data._pendingRebuildSave;
            instance.publishState("files_uploading", instance.data.uploadsInFlight || 0);
            instance.triggerEvent("is_ready");
            instance.publishState("is_ready", true);

            instance.publishState("contentHTML", editor.getHTML());
            instance.publishState("contentText", editor.getText());
            instance.publishState("contentJSON", JSON.stringify(instance.data.editor.getJSON()));
            instance.publishState("isEditable", editor.isEditable);
            instance.publishState("is_empty", editor.isEmpty);
            publishUndoRedoStates(editor);
            // CharacterCount is always loaded as a core extension
            instance.publishState("characterCount", editor.storage.characterCount.characters());
            instance.publishState("wordCount", editor.storage.characterCount.words());
            instance.data.publishFindReplaceState(editor);
            instance.data.publishTableOfContentsState(editor, null, properties.ext_table_of_contents === true);

            // AI Toolkit REST calls require editorContext generated from the exact
            // extension configuration used by this live editor.
            if (properties.ext_ai_toolkit) {
                try {
                    const editorContext = getEditorContext(editor);
                    instance.publishState("ai_editor_context", JSON.stringify(editorContext));
                } catch (error) {
                    instance.publishState("ai_editor_context", "");
                    const message = "Failed to generate AI editor context: " + (error?.message || error);
                    instance.data.debug(message);
                    context.reportDebugger(message);
                }
            }

            // Publish initial invisible characters state
            if (properties.ext_invisiblecharacters) {
                instance.publishState("invisible_characters_visible", properties.invisiblecharacters_visible !== false);
            }

            // If collaboration is active, try to set initial content
            if (properties.collab_active && instance.data.maybeSetCollabInitialContent) {
                // Try immediately (in case provider already synced)
                instance.data.maybeSetCollabInitialContent();

                // Poll as a fallback — onSynced may not fire reliably in all providers
                if (instance.data.provider && !instance.data.collabInitialContentSet) {
                    let pollAttempts = 0;
                    const maxAttempts = 50; // 50 * 200ms = 10 seconds
                    instance.data._collabSyncPollInterval = setInterval(() => {
                        pollAttempts++;
                        // Safety: stop polling if provider was destroyed (e.g. auth retry teardown)
                        if (!instance.data.provider) {
                            clearInterval(instance.data._collabSyncPollInterval);
                            instance.data._collabSyncPollInterval = null;
                            return;
                        }
                        const providerSynced = instance.data.provider.synced || instance.data.provider.isSynced;
                        if (providerSynced && !instance.data.collabHasSynced) {
                            instance.data.debug("collab sync detected via polling");
                            instance.data.collabHasSynced = true;
                            instance.publishState("collab_synced", true);
                            instance.triggerEvent("collab_synced");
                        }
                        if (instance.data.collabHasSynced) {
                            instance.data.maybeSetCollabInitialContent();
                        }
                        if (instance.data.collabInitialContentSet || pollAttempts >= maxAttempts) {
                            clearInterval(instance.data._collabSyncPollInterval);
                            instance.data._collabSyncPollInterval = null;
                        }
                    }, 200);
                }
            }
        },
        onUpdate({ editor }) {
            if (editor !== instance.data.editor || editor.isDestroyed) return;
            const contentHTML = editor.getHTML();
            instance.publishState("contentHTML", contentHTML);
            instance.publishState("contentText", editor.getText());
            instance.publishState("contentJSON", JSON.stringify(editor.getJSON()));
            instance.publishState("isEditable", editor.isEditable);
            instance.publishState("is_empty", editor.isEmpty);
            publishUndoRedoStates(editor);
            instance.publishState("characterCount", editor.storage.characterCount.characters());
            instance.publishState("wordCount", editor.storage.characterCount.words());

            if (!instance.data.isProgrammaticUpdate) {
                if (!properties.collab_active) {
                    instance.data.updateContent(contentHTML);
                } else {
                    instance.triggerEvent("contentUpdated");
                }
            }
        },
        onFocus({ editor, event }) {
            instance.data.debug("editor focused");
            instance.triggerEvent("isFocused");
            instance.publishState("isFocused", true);
            instance.data.is_focused = true;
        },
        onBlur({ editor, event }) {
            // Submit while the old Thing is still bound; blur workflows may
            // immediately replace the parent record.
            if (!instance.data._lastProperties?.collab_active) instance.data.flushPendingContent();
            instance.data.debug("editor blurred");
            instance.triggerEvent("isntFocused");
            instance.publishState("isFocused", false);
            instance.data.is_focused = false;
        },
        onTransaction({ editor, transaction, appendedTransactions }) {
            publishImageRemovals(editor, transaction, appendedTransactions);
            instance.data.getSelection(editor);
            instance.data.publishActiveStates(editor);
            instance.data.publishFindReplaceState(editor);
            instance.publishState("is_empty", editor.isEmpty);
            publishUndoRedoStates(editor);
            instance.publishState("characterCount", editor.storage.characterCount.characters());
            instance.publishState("wordCount", editor.storage.characterCount.words());
        },
        onSelectionUpdate({ editor }) {
            instance.data.getSelection(editor);
            instance.data.publishActiveStates(editor);
        },
    };

    // ── Menu setup ───────────────────────────────────────────

    const menuErrorMessage = " not found. Is the entered id correct? FYI: the Bubble element should default to visible.";

    // Helper: Tiptap v3 uses Floating UI instead of tippy.js for BubbleMenu/FloatingMenu.
    // v3 does NOT initially hide the element (isVisible starts false, so hide() is a no-op).
    // We must hide menu elements ourselves before passing them to the extension.
    function hideMenuElement(el) {
        el.style.visibility = "hidden";
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
    }

    // Floating UI repositioning (debounced resize/scroll) can flip an extension-hidden
    // menu back to visibility:visible while it is still logically hidden, leaving a
    // transparent but click-intercepting hit box. Upstream FloatingMenu lacks the
    // isVisible guards BubbleMenu has (see GitHub issue #20), so we keep hidden menu
    // elements pointer-events:none and only restore interactivity from the
    // extension's onShow/onHide callbacks.
    function menuInteractionGuards(el, lease) {
        const originalZIndex = el.style.zIndex;

        return {
            onShow() {
                if (!lease.active) return;
                // Bubble renders its page and floating groups as top-level stacking
                // contexts. Once Tiptap appends a menu to <body>, the menu can be
                // logically visible and interactive but still paint underneath the
                // editor. Put it just above the highest visible body layer instead of
                // using a permanent global maximum that would cover later popups.
                // Hidden layers (a closed popup) don't count: the menu would cover
                // them when they open again.
                const highestBodyZIndex = Array.from(document.body.children)
                    .filter((child) => child !== lease.portal)
                    .map((child) => child.hasAttribute("data-tiptap-menu-portal") ? child.firstElementChild : child)
                    .filter(Boolean)
                    .map((child) => window.getComputedStyle(child))
                    .filter((style) => style.display !== "none" && style.visibility !== "hidden")
                    .map((style) => Number.parseInt(style.zIndex, 10))
                    .filter(Number.isFinite)
                    .reduce((highest, zIndex) => Math.max(highest, zIndex), 0);

                lease.wrapper.style.zIndex = String(Math.min(highestBodyZIndex + 1, 2147483647));
                el.style.zIndex = lease.wrapper.style.zIndex;
                el.style.visibility = "visible";
                el.style.opacity = "1";
                lease.wrapper.style.pointerEvents = "";
                el.style.pointerEvents = "";
            },
            onHide() {
                if (!lease.active) return;
                hideMenuElement(el);
                lease.wrapper.style.pointerEvents = "none";
                el.style.zIndex = originalZIndex;
                lease.restorePosition();
                lease.portal.remove();
            },
        };
    }

    instance.data._currentMenuConfiguration = instance.data.menuConfiguration(properties);
    for (const [id, enabled, extension, label] of [
        [bubbleMenu, properties.ext_bubblemenu, BubbleMenu, "BubbleMenu"],
        [floatingMenu, properties.ext_floatingmenu, FloatingMenu, "FloatingMenu"],
    ]) {
        if (!id || !enabled) continue;
        const node = instance.data.resolveMenu(id);
        const lease = instance.data.acquireMenu(node);
        if (!lease) {
            const message = node
                ? `${label}: Group "${id}" is already owned by another editor or menu.`
                : label + menuErrorMessage;
            context.reportDebugger(message);
            instance.data.debug(message);
            continue;
        }
        hideMenuElement(node);
        hideMenuElement(lease.wrapper);
        // Tiptap hides a menu only when its editor blurs. Once focus is inside
        // the menu (for example a link input), leaving the menu for anything
        // but its own editor must hide it too, or it stays open until the
        // editor is used again.
        const pluginKey = label === "BubbleMenu" ? "bubbleMenu" : "floatingMenu";
        lease.wrapper.addEventListener("focusout", (event) => {
            const next = event.relatedTarget;
            // Tiptap's hide() sets visibility before removing the menu, and
            // Chromium fires focusout during that removal. Hiding again from
            // inside hide() throws and loses the transaction's update.
            if (!lease.active || lease.wrapper.style.visibility === "hidden") return;
            const editor = instance.data.editor;
            if (!editor || editor.isDestroyed) return;
            if (next && (lease.wrapper.contains(next) || editor.view.dom.contains(next))) return;
            // Never dispatch from inside another transaction or DOM removal.
            queueMicrotask(() => {
                if (!lease.active || editor.isDestroyed || instance.data.editor !== editor) return;
                if (lease.wrapper.contains(document.activeElement) || editor.view.hasFocus()) return;
                editor.view.dispatch(editor.state.tr.setMeta(pluginKey, "hide"));
            });
        });
        options.extensions.push(extension.configure({
            element: lease.wrapper,
            appendTo: () => {
                if (lease.active) document.body.appendChild(lease.portal);
                return lease.portal;
            },
            options: menuInteractionGuards(node, lease),
        }));
    }

    // Collaboration and editor construction can fail after menu acquisition;
    // setupEditor rolls back everything staged so far.
    if (collaborationConfiguration.active) {
        instance.data._collabDocument = instance.data._pendingCollabDocument || new window.tiptap.Y.Doc();
        instance.data._pendingCollabDocument = null;
    }
    instance.data.maybeSetupCollaboration(instance, properties, options, extensions);

    instance.data.editor = new Editor(options);
    instance.data.isEditorSetup = true;
    if (properties.ext_math && !window.katex) {
        // Formulas rendered before KaTeX arrived show their LaTeX: typeset them
        // once it does (also after a failed attempt and a later editor's
        // successful one, or if the editor was detached). A rebuilt editor
        // registers its own callback.
        const editor = instance.data.editor;
        window.tiptap.whenKatexLoaded().then((katex) => {
            if (instance.data.editor !== editor || editor.isDestroyed) return;
            for (const element of editor.view.dom.querySelectorAll(".tiptap-mathematics-render")) {
                const block = element.dataset.type === "block-math";
                const target = block ? element.querySelector(".block-math-inner") : element;
                if (!target) continue;
                const latex = element.getAttribute("data-latex") || "";
                const errorClass = block ? "block-math-error" : "inline-math-error";
                // As the extension does: a formula KaTeX throws on shows its LaTeX.
                try {
                    katex.render(latex, target, block ? mathKatexOptions.block : mathKatexOptions.inline);
                    element.classList.remove(errorClass);
                } catch {
                    target.textContent = latex;
                    element.classList.add(errorClass);
                }
            }
        });
    }
    instance.data._currentAiToolkitEnabled = !!properties.ext_ai_toolkit;
    instance.data._currentFindReplaceEnabled = !!properties.ext_find_replace;
    instance.data._currentTableOfContentsEnabled = !!properties.ext_table_of_contents;
    instance.data._currentMathEnabled = !!properties.ext_math;
    instance.data._currentEmojiEnabled = !!properties.ext_emoji;
    instance.data._currentCollabDocId = properties.collab_doc_id;
    instance.data.debug("editor instance created, waiting for onCreate");
}