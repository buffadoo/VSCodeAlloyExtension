// Compares the colouring of Alloy models with the tokens of the C++ Alloy
// lexer: each token must have the scope of its kind, and a name must not have
// the scope of a keyword. It runs with the TextMate library of VS Code:
//   ELECTRON_RUN_AS_NODE=1 <VS Code program> test/colouring.test.js <alloy program> <file or folder> ...
// Leave out models with syntax errors, which have keywords in place of names.
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const [alloy, ...inputs] = process.argv.slice(2);
const modules = path.join(process.resourcesPath, 'app', 'node_modules.asar');
const { Registry, INITIAL, parseRawGrammar } = require(path.join(modules, 'vscode-textmate'));
const oniguruma = require(path.join(modules, 'vscode-oniguruma'));

const keyword = /^(keyword\.(control|other)|storage|constant\.language|variable\.language|support\.type)\./;
const scopeOfKind = { ID: /^(source|entity\.name)\./, NUMBER: /^constant\.numeric\./, STR: /^string\./,
    // The slash of a path such as util/ordering has the scope of the path.
    SLASH: /^(keyword\.operator|entity\.name)\./ };

function modelsIn(input) {
    if (!fs.statSync(input).isDirectory()) return [input];
    return fs.readdirSync(input, { recursive: true }).filter(f => f.endsWith('.als')).map(f => path.join(input, f));
}

const lexerTokens = file => new Promise(resolve =>
    execFile(alloy, ['tokens', file], { maxBuffer: 1 << 28 }, (error, stdout) => resolve(error ? null : stdout)));

function scopesPerLine(grammar, text) {
    let state = INITIAL;
    return text.split(/\r\n|\r|\n/).map(line => {
        const result = grammar.tokenizeLine(line, state);
        state = result.ruleStack;
        return { line, tokens: result.tokens };
    });
}

function differencesIn(file, tokens, grammar) {
    const lines = scopesPerLine(grammar, fs.readFileSync(file, 'utf8'));
    const differences = [];
    let count = 0;
    for (const token of tokens.trim().split('\n')) {
        const [, kind, line, start] = token.match(/^(\w+) (\d+):(\d+)-/) || [];
        if (!kind || kind === 'EOF') continue;
        const { line: text, tokens: coloured } = lines[line - 1];
        // The minus of a negative number has the scope of an operator.
        const column = kind === 'NUMBER' && text[start - 1] === '-' ? +start + 1 : +start;
        const isWord = /[A-Za-z]/.test(text[column - 1]);
        const expected = scopeOfKind[kind] || (isWord ? keyword : /^(keyword\.operator|punctuation|source)\b/);
        const scope = coloured.find(t => column - 1 < t.endIndex)?.scopes.at(-1) ?? 'no such column';
        ++count;
        if (!expected.test(scope)) differences.push(`${file}:${line}:${column} ${kind} has ${scope}: ${text.trim()}`);
    }
    return { count, differences };
}

(async () => {
    await oniguruma.loadWASM(fs.readFileSync(path.join(modules, 'vscode-oniguruma', 'release', 'onig.wasm')).buffer);
    const grammarFile = path.join(__dirname, '..', 'syntaxes', 'alloy.tmLanguage.json');
    const registry = new Registry({
        onigLib: Promise.resolve({ createOnigScanner: p => new oniguruma.OnigScanner(p), createOnigString: s => new oniguruma.OnigString(s) }),
        loadGrammar: async () => parseRawGrammar(fs.readFileSync(grammarFile, 'utf8'), grammarFile)
    });
    const grammar = await registry.loadGrammar('source.alloy');
    const files = inputs.flatMap(modelsIn), rejected = [], differences = [];
    let count = 0;
    for (let i = 0; i < files.length; i += 8)
        await Promise.all(files.slice(i, i + 8).map(async file => {
            const tokens = await lexerTokens(file);
            if (tokens === null) return rejected.push(file);
            const result = differencesIn(file, tokens, grammar);
            count += result.count;
            differences.push(...result.differences);
        }));
    differences.slice(0, 40).forEach(d => console.log(d));
    console.log(`${files.length} models, ${count} tokens, ${differences.length} differences, ${rejected.length} models rejected by the lexer`);
    process.exitCode = differences.length || !count ? 1 : 0;
})();
