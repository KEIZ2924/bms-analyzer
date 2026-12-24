// PatternScope selects an exact chart from its own library using the URL fragment.
export function patternScopeUrl(md5) {
    if (typeof md5 !== "string" || !/^[a-f0-9]{32}$/i.test(md5)) return null;
    return `http://127.0.0.1:8767/#${md5.toLowerCase()}`;
}

export function appendPatternScopeLink(container, md5) {
    const href = patternScopeUrl(md5);
    if (!href) return;

    const link = document.createElement("a");
    link.className = "link-btn pattern-scope";
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "PatternScope · Local ↗";
    link.title = "Open this chart in a new tab. Start PatternScope on this device (port 8767) and make sure the chart is in its library.";
    container.append(link);
}
