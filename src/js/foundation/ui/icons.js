// Managed by Foundation — one line-icon set for every project (24px grid, text colour).
// icon("settings") → <svg class="icon">. A project adds its own with registerIcons({ name: "M…" }).
const PATHS = {
    home: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6",
    today: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
    tasks: "M9 6h11M9 12h11M9 18h11M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2",
    timer: "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9v4l3 2M9 2h6",
    note: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
    repeat: "M4 11a8 8 0 0 1 14-5l2 2M20 4v4h-4M20 13a8 8 0 0 1-14 5l-2-2M4 20v-4h4",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    settings: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
    help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01",
    plus: "M12 5v14M5 12h14",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4",
    wallet: "M3 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 13h1",
    swap: "M4 8h14l-3-3M20 16H6l3 3",
    cart: "M3 4h2l2 11h11l2-8H6.5M9 20h.01M17 20h.01",
    calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    cards: "M7 4h11v14H7zM4 7v13h11",
    folder: "M3 6h6l2 2h10v11H3z",
    book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11",
    grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9",
    compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M15.5 8.5l-2 5-5 2 2-5z",
    cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5",
    user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21a8 8 0 0 1 16 0",
    users: "M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M18 14a6 6 0 0 1 4 7",
    layout: "M4 4h16v16H4zM4 9h16M9 9v11",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
    mail: "M4 6h16v12H4zM4 7l8 6 8-6",
    kanban: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z"
};
const NS = "http://www.w3.org/2000/svg";

export function registerIcons(paths) {
    Object.assign(PATHS, paths);
}

export function icon(name) {
    const svg = document.createElementNS(NS, "svg");
    for (const [key, value] of Object.entries({ class: "icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(key, value);
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", PATHS[name] ?? PATHS.grid);
    svg.append(path);
    return svg;
}
