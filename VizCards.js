// The graphs of the modern theme: the server sends the boxes and the arrows
// without places, and the page shows the boxes as cards. The graphs before and
// after a step have the same layout, so that an atom is at the same place in both.
const svgTag = "http://www.w3.org/2000/svg";

function element(tag, className, ...children) {
    const e = document.createElement(tag);
    e.className = className;
    e.append(...children);
    return e;
}

// The text without the paths of modules before its names, as "Full" for
// "relay/battery/Full". Text in quotes stays.
function withoutModulePaths(text) {
    return text.replace(/"[^"]*"|(?:[\p{L}_$][\p{L}\p{N}_$'\u2019]*\/)+(?=[\p{L}_$])/gu, part => part.startsWith('"') ? part : "");
}

// The lines of a box as its kind, title, notes and values.
function contentOf(box) {
    const values = new Map(), notes = [], lines = box.lines.map(withoutModulePaths);
    for (const line of lines.slice(box.titleLine + 1)) {
        const at = line.indexOf(": ");
        if (at > 0)
            values.set(line.slice(0, at), line.slice(at + 2));
        else
            notes.push(line.replace(/^\((.*)\)$/, "$1"));
    }
    return { kind: lines.slice(0, box.titleLine).join(" "), title: lines[box.titleLine] || box.atom, notes, values };
}

function allBoxes(boxes) {
    return boxes.flatMap(box => [box, ...allBoxes(box.parts)]);
}

// The value of a line as the server writes a change, or null.
function changeOf(value) {
    const at = value.indexOf(" \u2192 ");
    return at < 0 ? null : { before: value.slice(0, at), after: value.slice(at + 3) };
}

// The values that differ, by name. Without values before, only those that the
// server writes as a change.
function changedValues(valuesBefore = new Map(), valuesAfter) {
    const changed = new Map();
    for (const [name, value] of valuesAfter) {
        const before = valuesBefore.get(name) ?? value;
        const change = changeOf(value) || { before: before, after: value };
        if (change.before !== change.after)
            changed.set(name, change);
    }
    return changed;
}

// The colour of the card of a box: its border, or its inside when the border is black.
function cardColor({ border, fill }) {
    return border === "#000000" ? fill : border;
}

function isGray(color) {
    return ["#ffffff", "#000000", "#5e5e5e"].includes(color);
}

function valueElement(value, change) {
    if (!change)
        return element("span", "value", value);
    return element("span", "value", element("span", "old", change.before), " \u2192 ", element("b", "", change.after));
}

class VizCards {
    constructor(container) {
        this.container = container;
        this.opened = new Set();
        this.moved = new Map();
        this.view = { x: 0, y: 0, scale: 1 };
        this.isFitted = true;
        this.panes = [];
        new ResizeObserver(() => { if (this.isFitted) this.fit(); }).observe(container);
    }

    // graphs: {title, graph} or {title, error} for each state shown.
    // The cards that the user moved go back to their places.
    show(graphs) {
        this.moved.clear();
        this.showAgain(graphs);
    }

    showAgain(graphs) {
        this.graphs = graphs;
        this.container.replaceChildren();
        this.panes = graphs.map(({ title, graph, error }) => this.makePane(title, graph, error));
        this.findChanges();
        for (const pane of this.panes)
            this.makeCards(pane);
        this.layout();
    }

    makePane(title, graph, error) {
        const svg = document.createElementNS(svgTag, "svg");
        const world = element("div", "world", svg), div = element("div", "card-pane", world);
        if (title)
            div.append(element("div", "pane-title", title));
        if (graph === undefined)
            div.append(element("pre", "pane-error", error || ""));
        this.container.append(div);
        const pane = { div, world, svg, graph: graph || { boxes: [], edges: [] }, cards: new Map(), roots: new Map() };
        pane.boxes = new Map(allBoxes(pane.graph.boxes).map(box => [box.atom, { box, content: contentOf(box) }]));
        this.listen(pane);
        return pane;
    }

    // The names of the values that differ between the two states, by atom.
    findChanges() {
        this.changes = new Map();
        const [first, second] = this.panes;
        for (const [atom, { content }] of second ? second.boxes : []) {
            const changed = changedValues(first.boxes.get(atom)?.content.values, content.values);
            if (changed.size > 0)
                this.changes.set(atom, changed);
        }
    }

    makeCards(pane) {
        for (const box of pane.graph.boxes) {
            const card = this.makeCard(pane, box);
            card.classList.add("root");
            pane.world.append(card);
            pane.roots.set(box.atom, card);
        }
    }

    makeCard(pane, box) {
        const { content } = pane.boxes.get(box.atom);
        const changed = this.changes.get(box.atom) || new Map(), isAfter = pane === this.panes[1];
        const card = element("div", "card", element("div", "card-title", content.title));
        card.style.setProperty("--hue", cardColor(box));
        card.classList.toggle("plain", isGray(cardColor(box)));
        card.classList.toggle("changed", isAfter && changed.size > 0);
        card.dataset.atom = box.atom;
        if (content.kind)
            card.append(element("div", "card-kind", content.kind));
        card.append(...content.notes.map(note => element("span", "card-note", note)));
        card.append(...this.makeValues(box.atom, content.values, changed, isAfter));
        if (box.parts.length > 0)
            card.append(element("div", box.parts.length > 3 ? "parts wide" : "parts", ...box.parts.map(part => this.makeCard(pane, part))));
        card.addEventListener("mouseover", ev => {
            ev.stopPropagation();
            this.highlight(box.atom);
        });
        card.addEventListener("mouseleave", () => this.highlight(null));
        pane.cards.set(box.atom, card);
        return card;
    }

    // The values that changed, and the others folded when there are many.
    makeValues(atom, values, changed, isAfter) {
        const most = 4, shownWhenFolded = 2;
        const names = [...values.keys()], unchanged = names.filter(name => !changed.has(name));
        const isFolded = unchanged.length > most && !this.opened.has(atom);
        const shown = isFolded ? unchanged.slice(0, shownWhenFolded) : unchanged;
        const cells = [...names.filter(name => changed.has(name)), ...shown].flatMap(name =>
            [element("span", "name", name), valueElement(values.get(name), isAfter && changed.get(name))]);
        const rows = cells.length > 0 ? [element("div", "values", ...cells)] : [];
        if (unchanged.length > most)
            rows.push(this.foldButton(atom, isFolded ? unchanged.length - shown.length + " more values" : "Fewer values"));
        return rows;
    }

    foldButton(atom, text) {
        const button = element("button", "fold", text);
        button.addEventListener("click", () => {
            if (!this.opened.delete(atom))
                this.opened.add(atom);
            this.showAgain(this.graphs);
        });
        return button;
    }

    // The arrows of all panes, by their ends and their relation.
    collectEdges() {
        this.edges = new Map();
        for (const pane of this.panes) {
            const rootOf = atom => pane.cards.get(atom)?.closest(".root").dataset.atom;
            for (const e of pane.graph.edges) {
                const [atFrom, atTo] = e.heads, isBack = atFrom && !atTo;
                const [from, to] = isBack ? [e.to, e.from] : [e.from, e.to];
                const key = JSON.stringify([from, to, e.relation, e.label]);
                const edge = this.edges.get(key) || { ...e, key, from, to, isBoth: atFrom && atTo, panes: new Set(),
                                                      ends: { from: rootOf(from), to: rootOf(to) } };
                edge.panes.add(pane);
                this.edges.set(key, edge);
            }
        }
    }

    makeLabels() {
        for (const edge of this.edges.values()) {
            const isStep = this.panes.length === 2, isIn = i => edge.panes.has(this.panes[i]);
            edge.sign = !isStep || (isIn(0) && isIn(1)) ? "" : isIn(1) ? "added" : "removed";
            edge.labels = new Map([...edge.panes].map(pane => {
                const label = element("div", "edge-label " + edge.sign, withoutModulePaths(edge.label));
                label.classList.toggle("contradiction", this.isContradiction(edge));
                label.style.setProperty("--hue", edge.color);
                label.hidden = edge.label === "";
                pane.world.append(label);
                return [pane, label];
            }));
            const label = [...edge.labels.values()][0];
            edge.labelSize = { w: label.offsetWidth, h: label.offsetHeight };
        }
    }

    isContradiction(edge) {
        return edge.isBold && edge.color === "#ff0000";
    }

    layout() {
        this.collectEdges();
        this.makeLabels();
        const sizes = new Map();
        for (const pane of this.panes)
            for (const [atom, card] of pane.roots) {
                const old = sizes.get(atom) || { w: 0, h: 0 };
                sizes.set(atom, { w: Math.max(old.w, card.offsetWidth + 2), h: Math.max(old.h, card.offsetHeight) });
            }
        if (sizes.size === 0)
            return;
        const edges = [...this.edges.values()].filter(e => e.ends.from !== e.ends.to)
            .map(e => ({ key: e.key, from: e.ends.from, to: e.ends.to, labelSize: e.labelSize }));
        const pane = this.panes[0].div;
        this.places = layoutCards(sizes, edges, pane.clientWidth / Math.max(1, pane.clientHeight));
        for (const [atom, { x, y }] of this.moved)
            if (this.places.places.has(atom))
                Object.assign(this.places.places.get(atom), { x, y });
        this.placeCards();
        if (this.isFitted)
            this.fit();
        else
            this.applyView();
    }

    placeCards() {
        for (const pane of this.panes) {
            for (const [atom, card] of pane.roots) {
                const place = this.places.places.get(atom);
                Object.assign(card.style, { left: place.x + "px", top: place.y + "px", width: place.w + "px", minHeight: place.h + "px" });
            }
            this.drawEdges(pane);
        }
    }

    // The place of a card in its pane, without the zoom.
    areaOf(pane, atom) {
        const card = pane.cards.get(atom), root = card.closest(".root"), place = this.places.places.get(root.dataset.atom);
        let x = place.x, y = place.y;
        for (let e = card; e !== root; e = e.offsetParent) {
            x += e.offsetLeft + e.offsetParent.clientLeft;
            y += e.offsetTop + e.offsetParent.clientTop;
        }
        return { x, y, w: card.offsetWidth, h: card.offsetHeight, root: place, isPart: card !== root };
    }

    drawEdges(pane) {
        pane.svg.replaceChildren();
        const drawn = [...this.edges.values()].filter(edge => edge.panes.has(pane));
        const isLoop = edge => !this.places.routes.has(edge.key);
        const lines = drawn.filter(edge => !isLoop(edge)).map(edge => this.lineOf(pane, edge));
        const ends = lines.flatMap(line => [line.start, line.end]);
        // The ends at each side of a card are spread over that side.
        for (const group of Map.groupBy(ends, end => end.edge[end.which] + end.side).values())
            this.spreadEnds(group);
        // The arrows beside the same outermost card each have their own lane.
        const inside = ends.filter(end => end.area.isPart);
        for (const group of Map.groupBy(inside, end => end.edge.ends[end.which] + end.side).values())
            group.forEach((end, i) => end.lane = i);
        for (const line of lines)
            this.drawLine(pane, line);
        for (const edge of drawn.filter(isLoop))
            this.drawLoop(pane, edge);
    }

    lineOf(pane, edge) {
        const route = this.places.routes.get(edge.key), from = this.areaOf(pane, edge.from), to = this.areaOf(pane, edge.to);
        const endOf = (which, area, next) => ({ edge, which, area, next, side: this.sideOf(area, which, next) });
        return { edge, route, start: endOf("from", from, route.points[0]), end: endOf("to", to, route.points.at(-1)) };
    }

    // The side at which an arrow reaches a card. Arrows to a card inside another
    // one from about above or below come in at the left and go out at the right.
    sideOf(area, which, next) {
        const { root } = area;
        if (!area.isPart)
            return next.y < area.y + area.h / 2 ? "top" : "bottom";
        const fromMiddle = next.x - (root.x + root.w / 2);
        if (Math.abs(fromMiddle) < root.w / 3)
            return which === "to" ? "left" : "right";
        return fromMiddle < 0 ? "left" : "right";
    }

    spreadEnds(group) {
        const { area, side } = group[0], isSideways = side === "left" || side === "right";
        group.sort((a, b) => isSideways ? a.next.y - b.next.y : a.next.x - b.next.x);
        group.forEach((end, i) => {
            const share = (i + 1) / (group.length + 1);
            if (isSideways)
                end.point = { x: side === "left" ? area.x : area.x + area.w, y: area.y + Math.min(area.h * share, 12 + 14 * i) };
            else {
                // A single arrow goes straight down when it can.
                const wanted = group.length === 1 ? end.next.x : area.x + area.w * share;
                end.point = { x: Math.max(area.x + 14, Math.min(area.x + area.w - 14, wanted)), y: side === "top" ? area.y : area.y + area.h };
            }
        });
    }

    // The way beside the outermost card to an end at a card inside it: the
    // corner above or below the outermost card, and the end's own height.
    laneOf({ point, side, area, next, lane }) {
        const { root } = area, distance = 16 + 9 * lane, isAbove = next.y < root.y + root.h / 2;
        return { x: side === "left" ? root.x - distance : root.x + root.w + distance,
                 corner: isAbove ? root.y - 6 : root.y + root.h + 6, y: point.y, down: isAbove ? 1 : -1, inward: side === "left" ? 1 : -1 };
    }

    // A smooth line through the points, from the start to the end, which
    // passes beside the cards around an end.
    pathOf(start, points, end) {
        const isSideways = e => e.side === "left" || e.side === "right", round = 10;
        const stops = [...points];
        let path = `M${start.point.x} ${start.point.y}`, last = start.point;
        if (isSideways(start)) {
            const lane = this.laneOf(start);
            path += `L${lane.x + lane.inward * round} ${lane.y}Q${lane.x} ${lane.y} ${lane.x} ${lane.y - lane.down * round}L${lane.x} ${lane.corner}`;
            last = { x: lane.x, y: lane.corner };
        }
        const lane = isSideways(end) ? this.laneOf(end) : null;
        stops.push(lane ? { x: lane.x, y: lane.corner } : end.point);
        for (const stop of stops) {
            const bend = (stop.y - last.y) / 2;
            path += `C${last.x} ${last.y + bend} ${stop.x} ${stop.y - bend} ${stop.x} ${stop.y}`;
            last = stop;
        }
        if (lane)
            path += `L${lane.x} ${lane.y - lane.down * round}Q${lane.x} ${lane.y} ${lane.x + lane.inward * round} ${lane.y}L${end.point.x} ${end.point.y}`;
        return path;
    }

    addPath(pane, edge, d) {
        const path = document.createElementNS(svgTag, "path");
        path.setAttribute("d", d);
        path.setAttribute("class", "edge " + edge.sign + (this.isContradiction(edge) ? " contradiction" : ""));
        path.style.setProperty("--hue", edge.color);
        path.dataset.ends = JSON.stringify([edge.from, edge.to]);
        pane.svg.append(path);
        return path;
    }

    // The head of an arrow at a point, in the direction of the last piece.
    addHead(pane, edge, end) {
        const angle = { top: 90, bottom: -90, left: 0, right: 180 }[end.side], { x, y } = end.point;
        const head = this.addPath(pane, edge, "M-8 -4.5L0 0L-8 4.5Z");
        head.setAttribute("transform", `translate(${x} ${y}) rotate(${angle})`);
        head.classList.add("head");
    }

    drawLine(pane, { edge, route, start, end }) {
        this.addPath(pane, edge, this.pathOf(start, route.points, end));
        this.addHead(pane, edge, end);
        if (edge.isBoth)
            this.addHead(pane, edge, start);
        const at = route.points[route.label];
        this.placeLabel(edge.labels.get(pane), at, "-50%");
        edge.labels.get(pane).dataset.ends = JSON.stringify([edge.from, edge.to]);
    }

    // An arrow from a card to itself or to a card in the same card.
    drawLoop(pane, edge) {
        const from = this.areaOf(pane, edge.from);
        const x = from.root.x + from.root.w, y = from.y + 16;
        this.addPath(pane, edge, `M${x} ${y}C${x + 26} ${y} ${x + 26} ${y + 22} ${x} ${y + 22}`);
        this.addHead(pane, edge, { side: "right", point: { x: x, y: y + 22 } });
        this.placeLabel(edge.labels.get(pane), { x: x + 24, y: y + 11 }, "0");
    }

    placeLabel(label, { x, y }, shift) {
        Object.assign(label.style, { left: x + "px", top: y + "px", transform: `translate(${shift}, -50%)` });
    }

    // Shows only the arrows of an atom clearly, in all panes. An atom without
    // arrows, or null, shows everything.
    highlight(atom) {
        const touching = [...this.edges.values()].filter(edge => edge.from === atom || edge.to === atom);
        const near = new Set(touching.flatMap(edge => [edge.from, edge.to]));
        for (const pane of this.panes) {
            pane.world.classList.toggle("highlighting", near.size > 0);
            const cards = [...near].map(name => pane.cards.get(name)).filter(card => card !== undefined);
            for (const root of pane.roots.values())
                root.classList.toggle("near", cards.some(card => root.contains(card)));
            for (const e of pane.world.querySelectorAll("[data-ends]"))
                e.classList.toggle("near", JSON.parse(e.dataset.ends).includes(atom));
        }
    }

    applyView() {
        const { x, y, scale } = this.view;
        for (const pane of this.panes) {
            pane.world.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
            pane.div.style.backgroundPosition = `${x}px ${y}px`;
        }
    }

    fit() {
        this.isFitted = true;
        if (!this.places || this.panes.length === 0)
            return;
        const { clientWidth, clientHeight } = this.panes[0].div, { width, height } = this.places;
        const margin = 24, top = 52;
        const scale = Math.min(1.15, (clientWidth - 2 * margin) / width, (clientHeight - top - margin) / height);
        this.view = { scale: Math.max(0.1, scale), x: Math.max(margin, (clientWidth - width * scale) / 2), y: top };
        this.applyView();
    }

    // Zooms by the factor and keeps the point of the pane at its place.
    zoom(factor, at) {
        if (this.panes.length === 0)
            return;
        const { clientWidth, clientHeight } = this.panes[0].div, point = at || { x: clientWidth / 2, y: clientHeight / 2 };
        const scale = Math.max(0.1, Math.min(4, this.view.scale * factor)), change = scale / this.view.scale;
        this.isFitted = false;
        this.view = { scale, x: point.x - (point.x - this.view.x) * change, y: point.y - (point.y - this.view.y) * change };
        this.applyView();
    }

    move(dx, dy) {
        this.isFitted = false;
        this.view.x += dx;
        this.view.y += dy;
        this.applyView();
    }

    // Dragging moves a card, or all graphs when it begins next to the cards.
    // The wheel moves the graphs, and with Ctrl or Cmd it zooms.
    listen(pane) {
        pane.div.addEventListener("wheel", ev => {
            ev.preventDefault();
            const r = pane.div.getBoundingClientRect();
            if (ev.ctrlKey || ev.metaKey)
                this.zoom(Math.exp(-ev.deltaY / 200), { x: ev.clientX - r.left, y: ev.clientY - r.top });
            else
                this.move(-ev.deltaX, -ev.deltaY);
        }, { passive: false });
        pane.div.addEventListener("dblclick", ev => {
            if (!ev.target.closest(".card"))
                this.fit();
        });
        pane.div.addEventListener("pointerdown", ev => {
            const isDrag = ev.button === 0 && !ev.ctrlKey && !ev.target.closest("button");
            if (!isDrag)
                return;
            const root = ev.target.closest(".root");
            const drag = move => {
                if (root)
                    this.moveCard(root.dataset.atom, move.movementX / this.view.scale, move.movementY / this.view.scale);
                else
                    this.move(move.movementX, move.movementY);
            };
            const stop = () => {
                window.removeEventListener("pointermove", drag);
                window.removeEventListener("pointerup", stop);
            };
            window.addEventListener("pointermove", drag);
            window.addEventListener("pointerup", stop);
        });
    }

    moveCard(atom, dx, dy) {
        const place = this.places.places.get(atom);
        place.x += dx;
        place.y += dy;
        this.moved.set(atom, { x: place.x, y: place.y });
        this.placeCards();
    }
}
