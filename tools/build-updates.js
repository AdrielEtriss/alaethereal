// Creates one small share page per update, so a link pasted into Discord shows its own preview.
// Run after every change of updates/<game>.json:   node tools/build-updates.js
//
// Fields of an update: id (used in the link, never change it later), date (YYYY-MM-DD), title,
// and optionally version, intro, changes ({ "Added": [...], "Fixed": [...] }), link, image.
const fs = require('fs');
const path = require('path');

const SITE = 'https://alaethereal.com/';
const GAMES = {
    'path-of-sorrow': { title: 'Path of Sorrow and Pleasure', image: 'img/pathofsorrow/share.jpg' }
};
const MAX_DESCRIPTION = 300;

const root = path.join(__dirname, '..');
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function describe(update) {
    const lines = update.intro ? [update.intro] : [];
    for (const [name, items] of Object.entries(update.changes || {})) {
        lines.push(`${name}:`, ...items.map(item => `• ${item}`));
    }
    const text = lines.join('\n');
    return text.length > MAX_DESCRIPTION ? text.slice(0, MAX_DESCRIPTION - 1).trimEnd() + '…' : text;
}

function sharePage(gameId, game, update) {
    const title = escapeHtml([update.title, update.version].filter(Boolean).join(' – '));
    const description = escapeHtml(describe(update));
    const target = `../../../#${gameId}/updates/${update.id}`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title} | ${escapeHtml(game.title)}</title>
    <meta name="description" content="${description}">
    <meta name="theme-color" content="#667eea">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="${escapeHtml(game.title)}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${SITE}updates/${gameId}/${update.id}/">
    <meta property="og:image" content="${SITE}${update.image || game.image}">
    <meta name="twitter:card" content="summary_large_image">
    <script>location.replace('${target}');</script>
</head>
<body>
    <a href="${target}">${title}</a>
</body>
</html>
`;
}

for (const [gameId, game] of Object.entries(GAMES)) {
    const updates = JSON.parse(fs.readFileSync(path.join(root, 'updates', `${gameId}.json`), 'utf8'));
    const seen = new Set();
    for (const update of updates) {
        if (!/^[a-z0-9.-]*[a-z0-9]$/.test(update.id || '') || seen.has(update.id)) throw new Error(`${gameId}: missing, invalid or duplicate id "${update.id}"`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(update.date || '') || !update.title) throw new Error(`${gameId}/${update.id}: needs a date (YYYY-MM-DD) and a title`);
        seen.add(update.id);
        const dir = path.join(root, 'updates', gameId, update.id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), sharePage(gameId, game, update));
        console.log(`updates/${gameId}/${update.id}/`);
    }
}
