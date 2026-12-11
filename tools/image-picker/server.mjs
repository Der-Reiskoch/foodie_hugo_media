// Local image picker.
//
// Lists every image in the media directory and serves it straight from disk, so the picker never
// touches the hosted media server or the offline server on port 9090. It has no dependency on any
// blog project: the only input is the image directory.
//
//   GET /            picker page (query: ?g=Label:term1,term2&g=...&max=120)
//   GET /api/index   index of all images, rebuilt on every request
//   GET /media/...   images from the media directory
//
// Env: PORT (default 9091), MEDIA_PATH (default media/ of this repository).
//
// Lives in tools/, which the .htaccess rule answers with 404 on bilder.koch-reis.de.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.resolve(process.env.MEDIA_PATH || path.join(HERE, '..', '..', 'media'));
const PORT = parseInt(process.env.PORT || '9091', 10);

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
};

const IMAGE_RE = /\.(jpe?g|png)$/i;

const walk = (dir) => {
    try {
        return fs
            .readdirSync(dir, { recursive: true, withFileTypes: true })
            .filter((d) => d.isFile())
            .map((d) => path.join(d.parentPath || d.path, d.name));
    } catch {
        return [];
    }
};

const toUrl = (file) => '/media/' + path.relative(MEDIA, file).split(path.sep).join('/');

// Date for sorting: YYYYMMDD prefix of the filename, otherwise the file's modification date.
const imageDate = (file) => {
    const m = path.basename(file).match(/^(\d{4})(\d{2})(\d{2})_/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    try {
        return fs.statSync(file).mtime.toISOString().slice(0, 10);
    } catch {
        return '';
    }
};

const buildIndex = () => {
    const started = Date.now();
    const files = walk(MEDIA);
    const urls = new Set(files.map(toUrl));
    const imgs = [];
    files.forEach((file) => {
        const p = toUrl(file);
        if (!IMAGE_RE.test(p)) return;
        imgs.push({ p, w: urls.has(p.replace(IMAGE_RE, '.webp')), d: imageDate(file) });
    });
    return { imgs, ms: Date.now() - started };
};

const sendFile = (res, file, headers = {}) => {
    fs.stat(file, (err, st) => {
        if (err || !st.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404');
            return;
        }
        res.writeHead(200, {
            'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
            'Content-Length': st.size,
            ...headers,
        });
        fs.createReadStream(file).pipe(res);
    });
};

// Resolves a path below base and refuses anything that escapes it.
const inside = (base, rel) => {
    const file = path.resolve(base, '.' + rel);
    return file === base || file.startsWith(base + path.sep) ? file : null;
};

const server = http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
        res.writeHead(400);
        res.end();
        return;
    }

    if (urlPath === '/') {
        sendFile(res, path.join(HERE, 'index.html'), { 'Cache-Control': 'no-store' });
        return;
    }
    if (urlPath === '/api/index') {
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(buildIndex()));
        return;
    }
    if (urlPath === '/picker.js' || urlPath === '/picker.css') {
        sendFile(res, path.join(HERE, urlPath.slice(1)), { 'Cache-Control': 'no-store' });
        return;
    }
    if (urlPath.startsWith('/media/')) {
        const file = inside(MEDIA, urlPath.slice('/media'.length));
        if (file) {
            sendFile(res, file);
            return;
        }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
});

export { buildIndex };

// Listen only when started directly, so buildIndex can be imported for a dry run.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    server.listen(PORT, '127.0.0.1', () => {
        console.log(`Image picker: http://127.0.0.1:${PORT}/ (media: ${MEDIA})`);
    });
}
