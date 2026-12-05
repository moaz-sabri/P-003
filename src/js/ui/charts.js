import { h } from "../foundation/ui/dom.js";
import { t } from "../i18n.js";

/** Bar chart from buckets [{key,total,know}]. Heights go through CSSOM (strict CSP); each bar has a text label for screen readers. */
export function activityChart(title, buckets) {
    const max = Math.max(1, ...buckets.map((b) => b.total));
    const bars = buckets.map((b) => {
        const bar = h("div", { class: "bar", role: "img", "aria-label": `${b.key}: ${t("stats.reviewsCount", { count: b.total })}`, title: `${b.key} — ${b.total}` },
            h("div", { class: "bar__fill", style: { height: `${(b.total / max) * 100}%` } },
                b.know > 0 && h("div", { class: "bar__know", style: { height: `${(b.know / b.total) * 100}%` } })));
        return h("div", { class: "barcol" }, bar, h("span", { class: "barcol__label" }, b.key.length > 7 ? b.key.slice(5) : b.key.slice(-5)));
    });
    return h("section", { class: "stack" }, h("h3", {}, title),
        buckets.some((b) => b.total > 0) ? h("div", { class: "chart" }, bars) : h("p", { class: "muted" }, t("stats.noData")));
}
