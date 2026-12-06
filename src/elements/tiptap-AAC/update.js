// Update debug mode flag so the debug helper picks it up
instance.data._debug_mode = properties.debug_mode;

// Store latest properties/context for collab auth retry mechanism
instance.data._lastProperties = properties;
instance.data._lastContext = context;

const collaborationConfiguration = instance.data.collaborationConfiguration(properties);
// The latest field value, for seeding a shared document that has not synced yet (DEF-2259).
// Kept apart from instance.data.initialContent, which detects record switches.
instance.data._latestFieldContent = properties.bubble.auto_binding() ? properties.autobinding : properties.initialContent;
instance.data._latestContentIsJson = !!properties.content_is_json;
instance.data._latestFieldSeen = true;
// A different requested shared destination drops the "has synced" marker even before setup can
// run (for example while its credentials load), so returning later seeds from the field (DEF-2259).
if (instance.data._collabSyncedKey && instance.data._collabSyncedKey !== instance.data.collabDestinationKey(collaborationConfiguration)) {
    instance.data._collabSyncedKey = null;
}
const previousCollaboration = instance.data._currentCollaborationConfiguration;
const collaborationChanged = previousCollaboration &&
    JSON.stringify(previousCollaboration) !== JSON.stringify(collaborationConfiguration);
const sameSharedDocument = previousCollaboration?.active && collaborationConfiguration.active &&
    ["provider", "document", "url", "app"].every(key => previousCollaboration[key] === collaborationConfiguration[key]) &&
    // A Liveblocks public key identifies a project, not just a session token.
    (collaborationConfiguration.provider !== "liveblocks" || previousCollaboration.credential === collaborationConfiguration.credential);

// A prior rebuild may be waiting for credentials with no editor left to tear
// down. Still discard its saved CRDT when the destination changes.
if (!sameSharedDocument && instance.data._pendingCollabDocument) {
    instance.data._pendingCollabDocument.destroy();
    instance.data._pendingCollabDocument = null;
}
if (previousCollaboration?.active && collaborationConfiguration.active && !sameSharedDocument) {
    delete instance.data._pendingRebuildContent;
    delete instance.data._pendingRebuildInitialContent;
    delete instance.data._pendingRebuildSave;
}
// A snapshot saved for a local -> shared rebuild that is still waiting for
// credentials belongs to that destination and record only.
const pendingTarget = instance.data._pendingRebuildTarget;
if (pendingTarget && !instance.data.isEditorSetup &&
    (pendingTarget.document !== (collaborationConfiguration.active ? collaborationConfiguration.document : null) ||
     (!properties.bubble.auto_binding() && (properties.initialContent ?? "") !== pendingTarget.initialContent))) {
    delete instance.data._pendingRebuildContent;
    delete instance.data._pendingRebuildInitialContent;
    delete instance.data._pendingRebuildSave;
}
if (instance.data.isEditorSetup || !instance.data._pendingRebuildContent) delete instance.data._pendingRebuildTarget;

// Construction-time extensions require a full rebuild when their dynamic
// Bubble toggle changes. Run this before collaboration prerequisite checks so
// disabling one always clears stale state, even while credentials are loading.
// Gate on isEditorSetup (not editor_is_ready) so a toggle that arrives while the
// editor is still being created asynchronously is not silently lost.
const aiToolkitChanged =
    instance.data._currentAiToolkitEnabled !== !!properties.ext_ai_toolkit;
const findReplaceChanged =
    instance.data._currentFindReplaceEnabled !== !!properties.ext_find_replace;
const tableOfContentsChanged =
    instance.data._currentTableOfContentsEnabled !== !!properties.ext_table_of_contents;
const mathChanged =
    instance.data._currentMathEnabled !== !!properties.ext_math;
const emojiChanged =
    instance.data._currentEmojiEnabled !== !!properties.ext_emoji;
const menuConfiguration = instance.data.menuConfiguration(properties);
const menusChanged = instance.data._currentMenuConfiguration?.some((value, index) => value !== menuConfiguration[index]);
// Terminal authentication failure also owns a configuration: only an explicit
// construction-configuration change may clear it and start a fresh budget.
if ((instance.data.isEditorSetup || instance.data._collabRetryPending || instance.data._collabAuthFailed) && (collaborationChanged || aiToolkitChanged || findReplaceChanged || tableOfContentsChanged || mathChanged || emojiChanged || menusChanged)) {
    instance.data._collabAuthFailed = false;
    const changedExtensions = [];
    if (collaborationChanged) changedExtensions.push("Collaboration configuration");
    if (previousCollaboration?.active && collaborationConfiguration.active &&
        previousCollaboration.document !== collaborationConfiguration.document) {
        instance.triggerEvent("collab_doc_changed");
    }
    if (sameSharedDocument) {
        instance.data.preserveCollabDocument();
    }
    if (menusChanged) changedExtensions.push("Menus");
    if (aiToolkitChanged) changedExtensions.push("AI Toolkit");
    if (findReplaceChanged) changedExtensions.push("Find & Replace");
    if (tableOfContentsChanged) changedExtensions.push("Table of Contents");
    if (mathChanged) changedExtensions.push("Mathematics");
    if (emojiChanged) changedExtensions.push("Emoji");
    const rebuildReason = changedExtensions.join(" and ") + " changed";
    instance.data.debug(rebuildReason + " — rebuilding editor");

    // Rebuilding must not reset an unsaved local document back to the element's
    // initialContent property. Record the prior initialContent too so a
    // simultaneous property change is still applied after the rebuild.
    const bindingChange = instance.data._autobindingSave.classify(properties.autobinding_record_id, properties.autobinding);
    const boundDocumentChanged = properties.bubble.auto_binding() &&
        (bindingChange === "record" || bindingChange === "external");
    // Local → shared: seed only an empty synced document. Shared → local:
    // retain the visible snapshot. Shared → another room: never carry content.
    // Crossing between local and shared carries the snapshot only for the same
    // record: a changed initialContent, or a shared document other than the one
    // this editor last left, means the element moved on and the snapshot
    // belongs to the previous record.
    const crossesCollaboration = !!previousCollaboration?.active !== !!collaborationConfiguration.active;
    const initialContentChanged = !properties.bubble.auto_binding() &&
        (properties.initialContent ?? "") !== (instance.data.initialContent ?? "");
    if (previousCollaboration?.active && !collaborationConfiguration.active) {
        // Leaving a shared document for another record: the local editor starts
        // fresh for that record, so it has no shared document to return to.
        instance.data._lastSharedDocument = initialContentChanged ? null : previousCollaboration.document;
    }
    const enteringOtherDocument = collaborationConfiguration.active && !!instance.data._lastSharedDocument &&
        instance.data._lastSharedDocument !== collaborationConfiguration.document;
    const recordChanged = crossesCollaboration && (initialContentChanged || enteringOtherDocument);
    if (recordChanged) {
        instance.data.debug("collaboration changed together with the record — not carrying the previous content");
    }
    if ((!previousCollaboration?.active || !collaborationConfiguration.active) && !recordChanged && !boundDocumentChanged && instance.data.editor_is_ready && instance.data.editor) {
        // Turning a node extension off removes its schema: JSON with those
        // nodes cannot load. Convert to HTML, keeping readable text in place
        // of emoji nodes (their HTML may contain only a fallback <img>).
        if ((mathChanged && !properties.ext_math) || (emojiChanged && !properties.ext_emoji)) {
            const container = document.createElement("div");
            container.innerHTML = instance.data.editor.getHTML();
            if (emojiChanged && !properties.ext_emoji) {
                const catalog = instance.data.editor.storage.emoji?.emojis || [];
                for (const span of container.querySelectorAll('span[data-type="emoji"]')) {
                    const name = span.getAttribute("data-name") || "";
                    const item = catalog.find(emoji => emoji.name === name || emoji.shortcodes?.includes(name));
                    span.replaceWith(document.createTextNode(item?.emoji || `:${name}:`));
                }
            }
            instance.data._pendingRebuildContent = container.innerHTML;
        } else {
            instance.data._pendingRebuildContent = instance.data.editor.getJSON();
        }
        instance.data._pendingRebuildInitialContent = instance.data.initialContent;
        instance.data._pendingRebuildTarget = {
            document: collaborationConfiguration.active ? collaborationConfiguration.document : null,
            initialContent: properties.initialContent ?? "",
        };
        if (!collaborationConfiguration.active) instance.data._pendingRebuildSave = instance.data._autobindingSave.checkpoint();
    } else if (boundDocumentChanged || recordChanged || (previousCollaboration?.active && collaborationConfiguration.active && !sameSharedDocument)) {
        // A simultaneous extension toggle must not carry A's local document
        // into the editor being rebuilt for B.
        delete instance.data._pendingRebuildContent;
        delete instance.data._pendingRebuildInitialContent;
        delete instance.data._pendingRebuildSave;
    }
    instance.data.teardownEditor(rebuildReason);
}

if (!instance.data.collaborationReady(collaborationConfiguration)) {
    instance.data.clearSetupFailure();
    context.reportDebugger("Collaboration is waiting for a supported provider, document name, credentials, and endpoint configuration.");
    return;
}

// Collaboration and auto-binding may both be configured for conditional use.
// The binding handlers below ignore auto-binding while collaboration is active.

// Exhaustion must survive ordinary Bubble updates, even though teardown cleared
// isEditorSetup. Changed configuration above explicitly restarts authentication.
if (instance.data._collabAuthFailed) return;

// First run: set up the editor (defined in initialize.js)
// Also re-runs after a collab auth failure retry (isEditorSetup is reset to false)
if (!instance.data.isEditorSetup) {
    // If a retry is pending (timer hasn't fired yet), wait for it
    if (instance.data._collabRetryPending) {
        instance.data.debug("collab retry pending — waiting for backoff timer before re-setup");
        return;
    }
    instance.data.setupEditor(properties, context);
}

/*
    PROPERTY CHANGE HANDLERS
    (run on every update after the editor is ready)
*/

if (!!instance.data.editor_is_ready && properties.isEditable != instance.data.editor.isEditable) {
    instance.data.debug("editable state changing to:", properties.isEditable);
    let isEditable = properties.isEditable;
    instance.data.editor.setEditable(isEditable);
}

if (
    instance.data.editor_is_ready &&
    properties.initialContent !== "" &&
    instance.data.initialContent !== properties.initialContent &&
    !properties.bubble.auto_binding()
) {
    instance.data.debug("initialContent has changed");

    if (!properties.collab_active) {
        instance.data.initialContent = properties.initialContent;
        instance.data._lastSharedDocument = null;
        let content = properties.content_is_json ? JSON.parse(instance.data.initialContent) : instance.data.initialContent;

        // Clear any pending debounce timeout before programmatic update
        instance.data.cancelPendingContent();

        // Save cursor position before setContent
        const { from, to } = instance.data.editor.state.selection;

        instance.data.editor.commands.setContent(content, { emitUpdate: true });

        // Restore cursor position (clamped to document bounds)
        const docSize = instance.data.editor.state.doc.content.size;
        const newFrom = Math.min(from, Math.max(1, docSize - 1));
        const newTo = Math.min(to, Math.max(1, docSize - 1));
        instance.data.editor.commands.setTextSelection({ from: newFrom, to: newTo });
        instance.data.refreshTableOfContents();
    } else {
        instance.data.debug("initialContent has changed but collaboration is active -- not updating content");
    }
}

if (instance.data.editor_is_ready && instance.data.delay !== properties.update_delay) {
    instance.data.debug("updating debounce delay from", instance.data.delay + "ms to", properties.update_delay + "ms");
    instance.data.delay = properties.update_delay;
}

if (instance.data.editor_is_ready && properties.bubble.auto_binding() && !properties.collab_active) {
    const recordId = properties.autobinding_record_id || "";
    const change = instance.data._autobindingSave.receive(recordId, properties.autobinding);
    const recordChanged = change === "record";
    instance.data._lastBoundContent = properties.autobinding;

    if (recordChanged || change === "external") {
        instance.data.cancelPendingContent();
        instance.data._boundRecordId = recordId;
        const editor = instance.data.editor;
        const { from, to } = editor.state.selection;
        instance.data.isProgrammaticUpdate = true;
        try {
            editor.chain().setMeta("addToHistory", false)
                .setContent(properties.autobinding || "", { emitUpdate: true }).run();
            const maxPosition = Math.max(1, editor.state.doc.content.size - 1);
            editor.commands.setTextSelection(recordChanged ? 1 : {
                from: Math.min(from, maxPosition), to: Math.min(to, maxPosition),
            });
        } finally {
            instance.data.isProgrammaticUpdate = false;
        }
        instance.data.refreshTableOfContents();
    }
}

if (!!instance.data.editor_is_ready) {
    if (!properties.bubble.fit_height()) {
        instance.canvas.css({ overflow: "scroll" });
    } else {
        instance.canvas.css({ overflow: "auto" });
    }
}

if (instance.data.editor_is_ready && typeof instance.data.editor?.commands.updateUser === "function") {
    const collabUser = instance.data.getCollabUser(properties);
    instance.data.debug("updating collab user:", collabUser.name, "color:", collabUser.color);
    instance.data.editor.commands.updateUser(collabUser);
}

instance.data.applyStylesheet(properties);