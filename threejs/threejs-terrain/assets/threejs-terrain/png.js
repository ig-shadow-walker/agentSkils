
async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

// Undoes the filters of one (sub-)image's scanlines, in place: `data` from `offset`, `rows`
// lines of `stride` bytes after their filter byte. Returns the offset after it.
function unfilter(data, offset, rows, stride, bpp, out) {
    let prev = -1;
    for (let y = 0; y < rows; y++) {
        const filter = data[offset];
        const line = offset + 1;
        const at = y * stride;
        for (let x = 0; x < stride; x++) {
            const raw = data[line + x];
            const a = x >= bpp ? out[at + x - bpp] : 0;
            const b = prev >= 0 ? out[prev + x] : 0;
            const c = prev >= 0 && x >= bpp ? out[prev + x - bpp] : 0;
            let v = raw;
            if (filter === 1)
                v = raw + a;
            else if (filter === 2)
                v = raw + b;
            else if (filter === 3)
                v = raw + ((a + b) >> 1);
            else if (filter === 4)
                v = raw + paeth(a, b, c);
            else if (filter !== 0)
                throw new Error(`unknown PNG filter ${filter}`);
            out[at + x] = v & 0xff;
        }
        prev = at;
        offset = line + stride;
    }
    return offset;
}

/** Decodes a PNG file's bytes to RGBA8. */
export async function decodePng(bytes, options = {}) {
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length < 8 || signature.some((b, i) => bytes[i] !== b))
        throw new Error("not a PNG file");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
    let palette = null;
    let transparency = null;
    const parts = [];
    for (let at = 8; at + 8 <= bytes.length;) {
        const length = view.getUint32(at);
        const kind = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
        const body = bytes.subarray(at + 8, at + 8 + length);
        if (kind === "IHDR") {
            width = view.getUint32(at + 8);
            height = view.getUint32(at + 12);
            depth = body[8];
            type = body[9];
            interlace = body[12];
        }
        else if (kind === "PLTE")
            palette = body;
        else if (kind === "tRNS")
            transparency = body;
        else if (kind === "IDAT")
            parts.push(body);
        else if (kind === "IEND")
            break;
        at += 12 + length;
    }
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    if (!channels || ![1, 2, 4, 8, 16].includes(depth))
        throw new Error(`unsupported PNG (colour type ${type}, ${depth} bits)`);
    const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
        joined.set(p, o);
        o += p.length;
    }
    const raw = await inflate(joined);
    const bitsPerPixel = channels * depth;
    const bpp = Math.max(1, bitsPerPixel >> 3);
    const data = new Uint8Array(width * height * 4);
    const grey = options.grey ? new Uint16Array(width * height) : undefined;
    const hasAlpha = type === 4 || type === 6 || transparency !== null;

    // One sample of a scanline (0-255; 16-bit samples rounded).
    const sample = (line, index) => {
        if (depth === 8)
            return line[index];
        if (depth === 16)
            return Math.round(((line[index * 2] << 8) | line[index * 2 + 1]) / 257);
        const perByte = 8 / depth;
        const byte = line[Math.floor(index / perByte)];
        const shift = 8 - depth * ((index % perByte) + 1);
        return (byte >> shift) & ((1 << depth) - 1);
    };
    const scale = depth < 8 && type !== 3 ? 255 / ((1 << depth) - 1) : 1;
    const sixteen = (line, index) => (depth === 16 ? (line[index * 2] << 8) | line[index * 2 + 1] : sample(line, index));
    const writePixel = (line, x, target) => {
        const s = x * channels;
        let r, g, b, a = 255;
        if (type === 3) {
            const i = sample(line, x);
            if (!palette)
                throw new Error("a palette PNG without its palette");
            r = palette[i * 3];
            g = palette[i * 3 + 1];
            b = palette[i * 3 + 2];
            if (transparency && i < transparency.length)
                a = transparency[i];
        }
        else if (type === 0 || type === 4) {
            r = g = b = Math.round(sample(line, s) * scale);
            if (type === 4)
                a = sample(line, s + 1);
            else if (transparency && sixteen(line, s) === ((transparency[0] << 8) | transparency[1]))
                a = 0;
        }
        else {
            r = sample(line, s);
            g = sample(line, s + 1);
            b = sample(line, s + 2);
            if (type === 6)
                a = sample(line, s + 3);
            else if (transparency) {
                const key = (k) => (transparency[k * 2] << 8) | transparency[k * 2 + 1];
                if (sixteen(line, s) === key(0) && sixteen(line, s + 1) === key(1) && sixteen(line, s + 2) === key(2))
                    a = 0;
            }
        }
        if (grey)
            grey[target / 4] = depth === 16 ? sixteen(line, s) : r * 257;
        data[target] = r;
        data[target + 1] = g;
        data[target + 2] = b;
        data[target + 3] = a;
    };

    // Adam7's passes (or one pass covering everything).
    const passes = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
    let offset = 0;
    for (const [x0, y0, dx, dy] of passes) {
        const w = Math.ceil((width - x0) / dx);
        const h = Math.ceil((height - y0) / dy);
        if (w <= 0 || h <= 0)
            continue;
        const stride = Math.ceil((w * bitsPerPixel) / 8);
        const pixels = new Uint8Array(stride * h);
        offset = unfilter(raw, offset, h, stride, bpp, pixels);
        for (let y = 0; y < h; y++) {
            const line = pixels.subarray(y * stride, (y + 1) * stride);
            for (let x = 0; x < w; x++)
                writePixel(line, x, ((y0 + y * dy) * width + x0 + x * dx) * 4);
        }
    }
    return grey ? { width, height, data, hasAlpha, grey } : { width, height, data, hasAlpha };
}
