// W3C Selection API queues `selectionchange` asynchronously, after both
// Selection.collapse() and Selection.extend() complete. happy-dom dispatches
// it synchronously inside collapse(), which makes prosemirror-view >= 1.46
// read a half-written collapsed selection during DOMSelState.sync() and
// clobber AllSelection / NodeSelection.
export function deferSelectionChange(doc) {
    const dispatch = doc.dispatchEvent.bind(doc);
    let queued = false;
    let flushing = false;
    doc.dispatchEvent = (event) => {
        if (event?.type === "selectionchange" && !flushing) {
            if (!queued) {
                queued = true;
                queueMicrotask(() => {
                    queued = false;
                    flushing = true;
                    try {
                        dispatch(event);
                    } finally {
                        flushing = false;
                    }
                });
            }
            return true;
        }
        return dispatch(event);
    };
}
