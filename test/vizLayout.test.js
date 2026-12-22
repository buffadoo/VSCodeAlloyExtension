// The layout of the cards of the visualizer: node --test test/vizLayout.test.js
const test = require("node:test"), assert = require("node:assert");
const { layoutCards } = require("../VizLayout.js");

// Numbers that are the same in each run.
function numbers(seed) {
    return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

function randomGraph(seed, count) {
    const next = numbers(seed), sizes = new Map(), edges = [];
    for (let i = 0; i < count; i++)
        sizes.set("n" + i, { w: 80 + Math.floor(next() * 300), h: 30 + Math.floor(next() * 200) });
    for (let i = 0; i < count * 1.3; i++) {
        const from = Math.floor(next() * count), to = Math.floor(next() * count);
        if (from !== to)
            edges.push({ key: "e" + i, from: "n" + from, to: "n" + to, labelSize: { w: 60, h: 18 } });
    }
    return { sizes, edges };
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("cards do not overlap, and each arrow has a place for its label", () => {
    for (let seed = 1; seed <= 60; seed++) {
        const { sizes, edges } = randomGraph(seed, 2 + seed % 25), { places, routes, width, height } = layoutCards(sizes, edges, 1.2);
        const all = [...places.values()];
        assert.strictEqual(all.length, sizes.size);
        for (const [i, a] of all.entries()) {
            assert.ok(a.x >= -0.01 && a.y >= -0.01 && a.x + a.w <= width + 0.01 && a.y + a.h <= height + 0.01, "inside, seed " + seed);
            for (const b of all.slice(i + 1))
                assert.ok(!overlap(a, b), "overlap, seed " + seed);
        }
        for (const { key, labelSize: { w, h } } of edges) {
            const route = routes.get(key), at = route.points[route.label];
            for (const card of all)
                assert.ok(!overlap(card, { x: at.x - w / 2 + 0.01, y: at.y - h / 2 + 0.01, w: w - 0.02, h: h - 0.02 }), "label, seed " + seed);
        }
    }
});

test("an arrow goes down, and an arrow back goes up", () => {
    const sizes = new Map([["a", { w: 100, h: 40 }], ["b", { w: 100, h: 40 }]]), labelSize = { w: 50, h: 18 };
    const { places, routes } = layoutCards(sizes, [{ key: "down", from: "a", to: "b", labelSize }, { key: "up", from: "b", to: "a", labelSize }], 1);
    assert.ok(places.get("a").y < places.get("b").y);
    assert.notDeepStrictEqual(routes.get("down").points, routes.get("up").points);
});

test("a large graph is laid out within a second", () => {
    const { sizes, edges } = randomGraph(7, 200), start = Date.now();
    layoutCards(sizes, edges, 1.2);
    assert.ok(Date.now() - start < 1000, Date.now() - start + " ms");
});
