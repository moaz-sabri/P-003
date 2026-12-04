/** Hash router (#/name/...). Works on any static host and in subfolders: no server rewrites. */
export function parseHash(hash) {
    const parts = String(hash || "").replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    return { name: parts[0] ?? "", params: parts.slice(1) };
}
export function startRouter({ routes, fallback, onChange }) {
    const resolve = () => {
        const { name, params } = parseHash(location.hash);
        const key = routes.includes(name) ? name : fallback;
        if (key !== name) { location.replace(`#/${key}`); return; }
        onChange(key, params);
    };
    addEventListener("hashchange", resolve);
    resolve();
}
