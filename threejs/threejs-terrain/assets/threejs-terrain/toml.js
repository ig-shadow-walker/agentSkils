
class Reader {
    text;
    at = 0;
    line = 1;
    constructor(text) {
        this.text = text;
    }

    fail(message) {
        throw new Error(`line ${this.line}: ${message}`);
    }

    peek() {
        return this.text[this.at] ?? "";
    }

    next() {
        const c = this.text[this.at++] ?? "";
        if (c === "\n")
            this.line++;
        return c;
    }

    // Spaces and tabs (and, with `lines`, newlines and comments).
    skip(lines) {
        for (;;) {
            const c = this.peek();
            if (c === " " || c === "\t" || c === "\r")
                this.at++;
            else if (lines && c === "\n")
                this.next();
            else if (lines && c === "#")
                this.comment();
            else
                return;
        }
    }

    comment() {
        while (this.at < this.text.length && this.peek() !== "\n")
            this.at++;
    }

    // The rest of the line must be empty (or a comment).
    endLine() {
        this.skip(false);
        if (this.peek() === "#")
            this.comment();
        const c = this.peek();
        if (c !== "\n" && c !== "")
            this.fail(`unexpected \`${c}\` after the value`);
    }

    key() {
        this.skip(false);
        const c = this.peek();
        if (c === '"' || c === "'")
            return this.string();
        const start = this.at;
        while (/[A-Za-z0-9_-]/.test(this.peek()))
            this.at++;
        if (start === this.at)
            this.fail(`expected a key, found \`${c}\``);
        return this.text.slice(start, this.at);
    }

    keyPath() {
        const parts = [this.key()];
        this.skip(false);
        while (this.peek() === ".") {
            this.at++;
            parts.push(this.key());
            this.skip(false);
        }
        return parts;
    }

    string() {
        const quote = this.next();
        let out = "";
        for (;;) {
            const c = this.next();
            if (c === "" || c === "\n")
                this.fail("a string isn't closed");
            if (c === quote)
                return out;
            if (c === "\\" && quote === '"') {
                const e = this.next();
                const simple = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", b: "\b", f: "\f" };
                if (e in simple)
                    out += simple[e];
                else if (e === "u" || e === "U") {
                    const digits = this.text.slice(this.at, this.at + (e === "u" ? 4 : 8));
                    this.at += digits.length;
                    out += String.fromCodePoint(parseInt(digits, 16));
                }
                else
                    this.fail(`unknown escape \\${e}`);
            }
            else
                out += c;
        }
    }

    value() {
        this.skip(false);
        const c = this.peek();
        if (c === '"' || c === "'")
            return this.string();
        if (c === "[") {
            this.next();
            const items = [];
            for (;;) {
                this.skip(true);
                if (this.peek() === "]") {
                    this.next();
                    return items;
                }
                items.push(this.value());
                this.skip(true);
                if (this.peek() === ",")
                    this.next();
                else if (this.peek() !== "]")
                    this.fail("expected `,` or `]` in an array");
            }
        }
        if (c === "{") {
            this.next();
            const table = {};
            this.skip(false);
            if (this.peek() === "}") {
                this.next();
                return table;
            }
            for (;;) {
                const path = this.keyPath();
                if (this.next() !== "=")
                    this.fail("expected `=` in an inline table");
                assign(table, path, this.value(), this);
                this.skip(false);
                const d = this.next();
                if (d === "}")
                    return table;
                if (d !== ",")
                    this.fail("expected `,` or `}` in an inline table");
            }
        }
        const start = this.at;
        while (this.at < this.text.length && !/[\s,\]}#]/.test(this.peek()))
            this.at++;
        const word = this.text.slice(start, this.at);
        if (word === "true" || word === "false")
            return word === "true";
        if (word === "inf" || word === "+inf")
            return Infinity;
        if (word === "-inf")
            return -Infinity;
        if (word === "nan" || word === "+nan" || word === "-nan")
            return NaN;
        const n = Number(word.replace(/_/g, ""));
        if (word === "" || Number.isNaN(n))
            this.fail(`\`${word || c}\` isn't a value`);
        return n;
    }
}

function assign(table, path, value, reader) {
    let at = table;
    for (const key of path.slice(0, -1)) {
        at[key] ??= {};
        if (typeof at[key] !== "object" || Array.isArray(at[key]))
            reader.fail(`${key} isn't a table`);
        at = at[key];
    }
    const last = path[path.length - 1];
    if (last in at)
        reader.fail(`${path.join(".")} is set twice`);
    at[last] = value;
}

/** Parses TOML text, saying the line of the first mistake. */
export function parseToml(text) {
    const root = {};
    let current = root;
    const reader = new Reader(text);
    for (;;) {
        reader.skip(true);
        if (reader.at >= text.length)
            return root;
        if (reader.peek() === "[") {
            reader.next();
            const many = reader.peek() === "[";
            if (many)
                reader.next();
            const path = reader.keyPath();
            if (reader.next() !== "]" || (many && reader.next() !== "]"))
                reader.fail("a table's name isn't closed");
            reader.endLine();
            current = root;
            for (const [i, key] of path.entries()) {
                const last = i === path.length - 1;
                if (last && many) {
                    current[key] ??= [];
                    if (!Array.isArray(current[key]))
                        reader.fail(`${key} isn't an array of tables`);
                    const table = {};
                    current[key].push(table);
                    current = table;
                }
                else {
                    current[key] ??= {};
                    let next = current[key];
                    if (Array.isArray(next))
                        next = next[next.length - 1];
                    if (typeof next !== "object" || Array.isArray(next))
                        reader.fail(`${key} isn't a table`);
                    current = next;
                }
            }
            continue;
        }
        const path = reader.keyPath();
        if (reader.next() !== "=")
            reader.fail(`expected \`=\` after ${path.join(".")}`);
        assign(current, path, reader.value(), reader);
        reader.endLine();
    }
}
