// Test helper: builds card markup (cards, list, accordion, pills) for the browser checks in qa/viewer.mjs.
var DEFAULT_KICK = "Document";
var esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
var isHttps = (u) => /^https:[/][/][^\s"<>]+$/.test(u);
function nameFrom(u) {
	let s = String(u).split("?")[0].split("#")[0];
	s = s.substring(s.lastIndexOf("/") + 1);
	try {
		s = decodeURIComponent(s);
	} catch {}
	return s.replace(/[.]pdf$/i, "").replace(/[_-]*[0-9]{10,}/g, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
}
function normalizeYear(name) {
	const t = String(name || "").replace(/\s+/g, " ").trim();
	const m = /^(?:ay[ .:-]*)?([0-9]{4}(?:\s*[-\u2013\u2014/]\s*[0-9]{2,4})?)$/i.exec(t);
	if (!m) return t;
	const [from, to] = m[1].split(/\s*[-\u2013\u2014/]\s*/);
	if (!to) return `AY ${from}`;
	return `AY ${from} - ${to.length === 2 ? from.slice(0, 2) + to : to}`;
}
var titleFor = (label, group) => group ? `${label} (${group})` : label;
var counter = 0;
var newId = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`;
export function parseLines(text) {
	const items = [];
	const bad = [];
	for (const raw of String(text).split(/\r?\n/)) {
		const line = raw.trim();
		if (!line) continue;
		const parts = line.split("|").map((x) => x.trim());
		const pdf = parts[0];
		if (isHttps(pdf)) items.push({
			pdf,
			label: parts[1] || "",
			tag: (parts[2] || "").slice(0, 40),
			date: (parts[3] || "").slice(0, 80)
		});
		else bad.push(line.length > 70 ? `${line.slice(0, 70)}...` : line);
	}
	return {
		items,
		bad
	};
}
export function addDocs(rows, { group, items, where, kick = DEFAULT_KICK, defaultTag = "" }) {
	const g = normalizeYear(group);
	const have = new Set(rows.filter((r) => r.group === g).map((r) => r.pdf));
	const fresh = [];
	const skipped = [];
	for (const it of items) {
		if (have.has(it.pdf)) {
			skipped.push(it.label || nameFrom(it.pdf));
			continue;
		}
		have.add(it.pdf);
		const label = it.label || nameFrom(it.pdf) || "Document";
		fresh.push({
			id: newId(),
			pdf: it.pdf,
			label,
			title: titleFor(label, g),
			kick,
			group: g,
			tag: it.tag || String(defaultTag || "").slice(0, 40),
			date: it.date || "",
			sha256: "",
			auto: false
		});
	}
	const next = rows.slice();
	let at;
	if (where === "top") {
		at = next.findIndex((r) => r.group === g);
		if (at < 0) at = 0;
	} else {
		at = -1;
		next.forEach((r, i) => {
			if (r.group === g) at = i + 1;
		});
		if (at < 0) at = next.length;
	}
	next.splice(at, 0, ...fresh);
	return {
		rows: next,
		added: fresh.length,
		skipped
	};
}
var yearKey = (name) => {
	const m = /([0-9]{4})(?:\D+([0-9]{2,4}))?/.exec(name);
	return m ? [Number(m[1]), m[2] ? Number(m[2]) : 0] : null;
};
var groupNames = (rows) => {
	const names = [...new Set(rows.filter((r) => r.group).map((r) => r.group))];
	return [...names.filter((n) => yearKey(n)).sort((a, b) => {
		const x = yearKey(a), y = yearKey(b);
		return y[0] - x[0] || y[1] - x[1];
	}), ...names.filter((n) => !yearKey(n))];
};
var icon = (d) => `<svg aria-hidden="true" class="pdffolio-i" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round">${d}</svg>`;
function rowHtml(r) {
	const meta = r.tag || r.date ? `<span class="pdffolio-yl-m">${r.tag ? `<span class="pdffolio-yl-tag">${esc(r.tag)}</span>` : ""}${r.date ? `<span class="pdffolio-yl-date">${esc(r.date)}</span>` : ""}</span>` : "";
	return `<a aria-label="View ${esc(r.title)}" class="pdffolio-yl-row" ${linkAttrs(r)}><span aria-hidden="true" class="pdffolio-yl-ic">${icon("<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"></path><path d=\"M14 3v5h5\"></path><path d=\"M9 13h6\"></path><path d=\"M9 17h4\"></path>")}</span><span class="pdffolio-yl-t"><span class="pdffolio-yl-y">${esc(r.label)}</span>${meta}</span><span aria-hidden="true" class="pdffolio-yl-go">${icon("<path d=\"M5 12h14\"></path><path d=\"M13 6l6 6-6 6\"></path>")}</span></a>`;
}
function groupHtml(name, rows, n) {
	const count = `${rows.length} ${rows.length === 1 ? "document" : "documents"}`;
	return `<section class="pdffolio-grp" data-pdffolio-group><h3 class="pdffolio-grp-h"><button aria-controls="pdffolio-g-${n}" aria-expanded="true" class="pdffolio-grp-b" type="button"><span class="pdffolio-grp-t">${esc(name)}</span><span class="pdffolio-grp-n">${count}</span><span aria-hidden="true" class="pdffolio-grp-c">${icon("<path d=\"M6 9l6 6 6-6\"></path>")}</span></button></h3><div class="pdffolio-grp-p" id="pdffolio-g-${n}"><div class="pdffolio-yl">${rows.map(rowHtml).join("\n")}</div></div></section>`;
}
var DEFAULT_BUTTON = "View report";
var linkAttrs = (r) => `data-pdffolio-kick="${esc(r.kick)}" data-pdffolio-pdf="${esc(r.pdf)}" data-pdffolio-title="${esc(r.title)}"${r.sha256 ? ` data-pdffolio-sha256="${esc(r.sha256)}"` : ""}${r.auto ? " data-pdffolio-autoopen=\"\"" : ""} href="${esc(r.pdf)}" rel="noopener noreferrer" target="_blank"`;
var DOC_ICON = "<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"></path><path d=\"M14 3v5h5\"></path><path d=\"M9 13h6\"></path><path d=\"M9 17h4\"></path>";
function listRowHtml(r, button = DEFAULT_BUTTON) {
	const b = button || "View report";
	return "<li class=\"pdffolio-row\">" + (r.tag ? `<span class="pdffolio-type">${esc(r.tag)}</span>` : `<span aria-hidden="true" class="pdffolio-ico">${icon(DOC_ICON)}</span>`) + `<div class="pdffolio-body"><h3 class="pdffolio-title">${esc(r.label)}</h3>${r.date ? `<p class="pdffolio-date">${esc(r.date)}</p>` : ""}</div><a aria-label="${esc(b)} (PDF): ${esc(r.title)}" class="pdffolio-btn" ${linkAttrs(r)}>${esc(b)}</a></li>`;
}
function listHtml(rows, button) {
	const plain = rows.filter((r) => !r.group);
	const names = groupNames(rows);
	let html = "";
	if (plain.length) html += `<ul class="pdffolio-rows">${plain.map((r) => listRowHtml(r, button)).join("\n")}</ul>\n`;
	if (names.length === 1) html += `<h3 class="pdffolio-year">${esc(names[0])}</h3>\n<ul class="pdffolio-rows">${rows.filter((r) => r.group === names[0]).map((r) => listRowHtml(r, button)).join("\n")}</ul>\n`;
	else if (names.length > 1) {
		html += `<div aria-label="Academic year" class="pdffolio-tabs" role="tablist">${names.map((n, i) => `<button aria-controls="pdffolio-p${i}" aria-selected="${i === 0}" class="pdffolio-tab" id="pdffolio-t${i}" role="tab" tabindex="${i === 0 ? 0 : -1}" type="button">${esc(n)}</button>`).join("")}</div>\n`;
		html += names.map((n, i) => `<div aria-labelledby="pdffolio-t${i}" class="pdffolio-panel" id="pdffolio-p${i}" role="tabpanel"><ul class="pdffolio-rows">${rows.filter((r) => r.group === n).map((r) => listRowHtml(r, button)).join("\n")}</ul></div>`).join("\n") + "\n";
	}
	return `<div class="pdffolio-ls">${html}</div>\n`;
}
function accordionHtml(rows) {
	const plain = rows.filter((r) => !r.group);
	const names = groupNames(rows);
	let html = "";
	if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join("\n")}</div>\n`;
	if (names.length) html += `<div class="pdffolio-grps">${names.map((n, i) => groupHtml(n, rows.filter((r) => r.group === n), i + 1)).join("\n")}</div>\n`;
	return html;
}
function cardsHtml(rows) {
	const plain = rows.filter((r) => !r.group);
	const names = groupNames(rows);
	let html = "";
	if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join("\n")}</div>\n`;
	for (const n of names) html += `<h3 class="pdffolio-year">${esc(n)}</h3>\n<div class="pdffolio-yl">${rows.filter((r) => r.group === n).map(rowHtml).join("\n")}</div>\n`;
	return `<div class="pdffolio-ls">${html}</div>\n`;
}
function pillsHtml(rows, opts) {
	const more = Number.isFinite(Number(opts.more)) ? Math.max(0, Math.min(50, Math.floor(Number(opts.more)))) : 6;
	const overflow = opts.overflow === "scroll" ? "scroll" : "more";
	const plain = rows.filter((r) => !r.group);
	const names = groupNames(rows);
	const panel = (n, i, role) => `<div ${role ? `aria-labelledby="pdffolio-t${i}" ` : ""}class="pdffolio-pl-panel${overflow === "scroll" ? " pdffolio-scroll" : ""}" id="pdffolio-p${i}"${role ? " role=\"region\"" : ""}${overflow === "scroll" ? " tabindex=\"0\"" : ""}${overflow === "scroll" && !role ? " aria-label=\"Documents\"" : ""}><div class="pdffolio-yl">${rows.filter((r) => r.group === n).map(rowHtml).join("\n")}</div></div>`;
	let html = "";
	if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join("\n")}</div>\n`;
	if (names.length === 1) html += `<h3 class="pdffolio-year">${esc(names[0])}</h3>\n${panel(names[0], 0, false)}\n`;
	else if (names.length > 1) {
		html += `<div aria-label="Academic year" class="pdffolio-tabs" role="group">${names.map((n, i) => `<button aria-controls="pdffolio-p${i}" aria-expanded="${i === 0}" class="pdffolio-tab" id="pdffolio-t${i}" type="button">${esc(n)}</button>`).join("")}</div>\n`;
		html += names.map((n, i) => panel(n, i, true)).join("\n") + "\n";
	}
	return `<div class="pdffolio-ls pdffolio-pl" data-pdffolio-more="${more}" data-pdffolio-overflow="${overflow}">${html}</div>\n`;
}
export function buildHtml(rows, opts = {}) {
	if (!rows.length) return "";
	if (opts.look === "accordion") return accordionHtml(rows);
	if (opts.look === "list") return listHtml(rows, opts.button);
	if (opts.look === "pills") return pillsHtml(rows, opts);
	return cardsHtml(rows);
}
