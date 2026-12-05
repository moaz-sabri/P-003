// Managed by Foundation — a trigger and its panel on the native popover: top layer, light dismiss, Escape.
export function attachPopover(trigger, panel, onOpen) {
    panel.popover = "auto";
    // Align to the trigger's edge, flip upwards near the bottom, stay on screen.
    const place = () => {
        const at = trigger.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = panel;
        const x = document.documentElement.dir === "rtl" ? at.left : at.right - width;
        const y = at.bottom + height + 8 > innerHeight ? at.top - height - 6 : at.bottom + 6;
        panel.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
        panel.style.top = `${Math.max(8, y)}px`;
    };
    trigger.addEventListener("click", () => panel.togglePopover());
    panel.addEventListener("toggle", event => {
        const open = event.newState === "open";
        trigger.setAttribute("aria-expanded", open);
        if (!open) return removeEventListener("scroll", place);
        place();
        onOpen?.();
        addEventListener("scroll", place, { passive: true });
    });
}
