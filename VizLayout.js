// The places of the cards of a graph: layers from top to bottom, with a layer
// between them for the labels of the arrows. A group of cards without arrows
// to the other cards is laid out by itself, and the groups are placed in rows.
//
// layoutCards(sizes, edges, ratio) gives {places, routes, width, height}:
// sizes maps the name of each card to {w, h}, an edge is {key, from, to,
// labelSize}, ratio is the wanted width divided by the height, places maps a
// name to its {x, y, w, h}, and routes maps the key of an edge to the points
// between its ends and the place of its label.
const layoutGaps = { card: 48, layer: 30, group: 56, thin: 14 };

function layoutCards(sizes, edges, ratio) {
    const groups = connectedGroups([...sizes.keys()], edges).map(names => {
        const inGroup = new Set(names);
        return layoutGroup(names, sizes, edges.filter(e => inGroup.has(e.from)));
    });
    return placeGroups(groups, ratio);
}

function connectedGroups(names, edges) {
    const neighbours = new Map(names.map(name => [name, []]));
    for (const { from, to } of edges) {
        neighbours.get(from).push(to);
        neighbours.get(to).push(from);
    }
    const seen = new Set();
    return names.filter(name => !seen.has(name)).map(name => reachable(name, neighbours, seen)).filter(group => group.length > 0);
}

// The names that can be reached from the name and are not seen yet.
function reachable(name, neighbours, seen) {
    const group = [], todo = [name];
    while (todo.length > 0) {
        const next = todo.pop();
        if (seen.has(next))
            continue;
        seen.add(next);
        group.push(next);
        todo.push(...neighbours.get(next));
    }
    return group;
}

// The edges without cycles: an edge back to a card on the path to it is turned.
function withoutCycles(names, edges) {
    const out = new Map(names.map(name => [name, []])), state = new Map(), turned = new Set();
    for (const e of edges)
        out.get(e.from).push(e);
    const visit = name => {
        state.set(name, "open");
        for (const e of out.get(name))
            if (state.get(e.to) === "open")
                turned.add(e);
            else if (!state.has(e.to))
                visit(e.to);
        state.set(name, "done");
    };
    // The cards without arrows to them are visited first.
    const targets = new Set(edges.map(e => e.to));
    for (const name of [...names.filter(n => !targets.has(n)), ...names])
        if (!state.has(name))
            visit(name);
    return edges.map(e => turned.has(e) ? { edge: e, up: e.to, down: e.from } : { edge: e, up: e.from, down: e.to });
}

// The layer of each card. Cards are in even layers, and labels between them.
function layersOf(names, links) {
    const layer = new Map(names.map(name => [name, 0]));
    const isTooHigh = ({ up, down }) => layer.get(down) < layer.get(up) + 2;
    for (let link = links.find(isTooHigh); link; link = links.find(isTooHigh))
        layer.set(link.down, layer.get(link.up) + 2);
    // A card without arrows to it is placed just above the first card below it.
    const hasUp = new Set(links.map(link => link.down)), below = Map.groupBy(links, link => link.up);
    for (const name of names.filter(n => !hasUp.has(n) && below.has(n)))
        layer.set(name, Math.min(...below.get(name).map(link => layer.get(link.down))) - 2);
    return layer;
}

// The rows of items: cards, labels, and the points where long arrows pass.
function makeRows(names, sizes, links) {
    const layer = layersOf(names, links), rows = [];
    const add = (at, item) => {
        (rows[at] ??= []).push(item);
        return Object.assign(item, { layer: at, up: [], down: [] });
    };
    const cards = new Map(names.map(name => [name, add(layer.get(name), { name: name, ...sizes.get(name) })]));
    const connect = (a, b) => {
        a.down.push(b);
        b.up.push(a);
    };
    for (const link of links) {
        const from = cards.get(link.up), to = cards.get(link.down), middle = Math.floor((from.layer + to.layer) / 4) * 2 + 1;
        const labelLayer = Math.min(middle, to.layer - 1);
        link.items = [];
        let last = from;
        for (let at = from.layer + 1; at < to.layer; at++) {
            const item = add(at, at === labelLayer ? { isLabel: true, ...link.edge.labelSize } : { w: layoutGaps.thin, h: 0 });
            link.items.push(item);
            connect(last, item);
            last = item;
        }
        connect(last, to);
    }
    return { rows: Array.from(rows, row => row ?? []), cards };
}

function crossings(upper) {
    const ends = upper.flatMap((item, i) => item.down.map(other => [i, other.at])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let count = 0;
    for (let i = 0; i < ends.length; i++)
        for (let j = i + 1; j < ends.length; j++)
            if (ends[i][0] < ends[j][0] && ends[i][1] > ends[j][1])
                count++;
    return count;
}

// Orders the items of each row by the average place of the items they are
// connected to, down and up in turn, and keeps the order with the fewest crossings.
function orderRows(rows) {
    const number = row => row.forEach((item, i) => item.at = i);
    const total = () => rows.reduce((sum, row) => sum + crossings(row), 0);
    rows.forEach(number);
    let best = rows.map(row => [...row]), fewest = total();
    for (let round = 0; round < 12 && fewest > 0; round++) {
        const side = round % 2 === 0 ? "up" : "down";
        for (const row of side === "up" ? rows : [...rows].reverse()) {
            const average = new Map(row.map(item => [item, item[side].length === 0 ? item.at :
                item[side].reduce((sum, other) => sum + other.at, 0) / item[side].length]));
            row.sort((a, b) => average.get(a) - average.get(b));
            number(row);
        }
        const count = total();
        if (count < fewest) {
            fewest = count;
            best = rows.map(row => [...row]);
        }
    }
    best.forEach((row, i) => {
        rows[i] = row;
        number(row);
    });
}

// The offset of each item of a row from the first when they are side by side.
function closestOffsets(row) {
    const gap = (a, b) => (a.w + b.w) / 2 + (a.name || b.name ? layoutGaps.card : layoutGaps.thin);
    const offsets = [0];
    for (let i = 1; i < row.length; i++)
        offsets.push(offsets[i - 1] + gap(row[i - 1], row[i]));
    return offsets;
}

// The places closest to the wanted ones, in the least squares, at which the
// items of a row keep their order and distance.
function spreadRow(row, wanted) {
    const offsets = closestOffsets(row), blocks = [], average = block => block.sum / block.weight;
    row.forEach((item, i) => {
        // Straight long arrows matter more than cards in the middle.
        const weight = item.name ? 1 : 3;
        let block = { sum: (wanted[i] - offsets[i]) * weight, weight: weight, count: 1 };
        while (blocks.length > 0 && average(blocks.at(-1)) >= average(block)) {
            const before = blocks.pop();
            block = { sum: before.sum + block.sum, weight: before.weight + block.weight, count: before.count + block.count };
        }
        blocks.push(block);
    });
    const starts = blocks.flatMap(block => Array(block.count).fill(average(block)));
    row.forEach((item, i) => item.x = starts[i] + offsets[i]);
}

function averageX(items, otherwise) {
    return items.length === 0 ? otherwise : items.reduce((sum, item) => sum + item.x, 0) / items.length;
}

function placeRows(rows) {
    for (const row of rows)
        spreadRow(row, row.map(() => 0));
    const fromTop = [...rows], fromBottom = [...rows].reverse(), rounds = 16, lastRounds = 4;
    for (let round = 0; round < rounds; round++) {
        const isDown = round % 2 === 0, usesBoth = round >= rounds - lastRounds;
        const connected = item => usesBoth ? [...item.up, ...item.down] : isDown ? item.up : item.down;
        for (const row of isDown ? fromTop : fromBottom)
            spreadRow(row, row.map(item => averageX(connected(item), item.x)));
    }
    placeDown(rows);
}

// Places the rows below each other, with the labels in the middle of their row.
function placeDown(rows) {
    let y = 0;
    for (const row of rows) {
        const height = Math.max(0, ...row.map(item => item.h));
        for (const item of row)
            item.y = item.name ? y : y + (height - item.h) / 2;
        y += height + layoutGaps.layer;
    }
}

function layoutGroup(names, sizes, edges) {
    const links = withoutCycles(names, edges);
    const { rows, cards } = makeRows(names, sizes, links);
    orderRows(rows);
    placeRows(rows);
    const items = rows.flat(), left = Math.min(...items.map(item => item.x - item.w / 2));
    const places = new Map([...cards].map(([name, { x, y, w, h }]) => [name, { x: x - w / 2 - left, y, w, h }]));
    const routes = new Map(links.map(link => {
        const points = link.items.map(item => ({ x: item.x - left, y: item.y + item.h / 2 }));
        const label = link.items.findIndex(item => item.isLabel);
        const isTurned = link.up !== link.edge.from;
        return [link.edge.key, { points: isTurned ? points.reverse() : points, label: isTurned ? points.length - 1 - label : label }];
    }));
    return { places, routes, width: Math.max(...items.map(item => item.x + item.w / 2)) - left,
             height: Math.max(...items.map(item => item.y + item.h)) };
}

// Places the groups in rows, of the width that fits the wanted ratio best.
function placeGroups(groups, ratio) {
    groups.sort((a, b) => b.height - a.height || b.width - a.width);
    const inRows = limit => {
        let x = 0, y = 0, rowHeight = 0, width = 0;
        const at = groups.map(group => {
            if (x > 0 && x + group.width > limit) {
                x = 0;
                y += rowHeight + layoutGaps.group;
                rowHeight = 0;
            }
            const place = { x: x, y: y };
            x += group.width + layoutGaps.group;
            rowHeight = Math.max(rowHeight, group.height);
            width = Math.max(width, x - layoutGaps.group);
            return place;
        });
        return { at, width, height: y + rowHeight };
    };
    let widest = 0;
    const limits = groups.map(group => widest += group.width + layoutGaps.group);
    // The scale at which a drawing fits a pane of the wanted ratio.
    const scale = drawing => Math.min(ratio / drawing.width, 1 / drawing.height);
    const best = limits.map(inRows).reduce((a, b) => scale(b) > scale(a) ? b : a, inRows(widest));
    const places = new Map(), routes = new Map();
    groups.forEach((group, i) => {
        const { x, y } = best.at[i], moved = point => ({ ...point, x: point.x + x, y: point.y + y });
        for (const [name, place] of group.places)
            places.set(name, moved(place));
        for (const [key, route] of group.routes)
            routes.set(key, { ...route, points: route.points.map(moved) });
    });
    return { places, routes, width: best.width, height: best.height };
}

if (typeof module === "object")
    module.exports = { layoutCards };
