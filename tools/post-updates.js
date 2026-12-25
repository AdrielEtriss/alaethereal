// Announces updates on Discord. Run by .github/workflows/updates.yml, not by hand.
//   node tools/post-updates.js since <commit>        posts updates that did not exist in that commit
//   node tools/post-updates.js only <game>/<update>  posts one update
// Needs the webhook address in the DISCORD_WEBHOOK_URL environment variable.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { SITE, GAMES } = require('./site');

const MAX_DESCRIPTION = 4000;
const root = path.join(__dirname, '..');

function updatesBefore(commit, gameId) {
    execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd: root });
    const file = `updates/${gameId}.json`;
    const exists = execFileSync('git', ['ls-tree', '--name-only', commit, '--', file], { cwd: root, encoding: 'utf8' }).trim();
    return exists ? JSON.parse(execFileSync('git', ['show', `${commit}:${file}`], { cwd: root, encoding: 'utf8' })) : [];
}

function selectUpdates(mode, value) {
    const selected = [];
    for (const [gameId, game] of Object.entries(GAMES)) {
        const updates = JSON.parse(fs.readFileSync(path.join(root, 'updates', `${gameId}.json`), 'utf8'));
        const known = mode === 'since' ? new Set(updatesBefore(value, gameId).map(u => u.id)) : null;
        updates
            .filter(u => known ? !known.has(u.id) : `${gameId}/${u.id}` === value)
            .forEach(update => selected.push({ gameId, game, update }));
    }
    return selected.sort((a, b) => a.update.date.localeCompare(b.update.date));
}

function buildMessage({ gameId, game, update }) {
    const parts = update.intro ? [update.intro] : [];
    for (const [name, items] of Object.entries(update.changes || {})) {
        parts.push(`**${name}**\n${items.map(item => `• ${item}`).join('\n')}`);
    }
    const text = parts.join('\n\n');
    return {
        allowed_mentions: { parse: [] },
        embeds: [{
            author: { name: game.title },
            title: [update.title, update.version].filter(Boolean).join(' – ').slice(0, 256),
            url: `${SITE}updates/${gameId}/${update.id}/`,
            description: text.length > MAX_DESCRIPTION ? text.slice(0, MAX_DESCRIPTION - 1).trimEnd() + '…' : text,
            color: 0x667eea,
            image: { url: SITE + (update.image || game.image) }
        }]
    };
}

async function main() {
    const [mode, value] = process.argv.slice(2);
    if (!['since', 'only'].includes(mode) || !value) throw new Error('Usage: post-updates.js since <commit> | only <game>/<update>');

    const selected = selectUpdates(mode, value);
    if (mode === 'only' && !selected.length) throw new Error(`Update "${value}" not found`);
    if (!selected.length) return console.log('No new updates to announce.');

    const webhook = process.env.DISCORD_WEBHOOK_URL;
    if (!webhook) throw new Error('The DISCORD_WEBHOOK_URL secret is not set');
    for (const item of selected) {
        const response = await fetch(webhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildMessage(item))
        });
        if (!response.ok) throw new Error(`Discord refused ${item.update.id}: ${response.status} ${await response.text()}`);
        console.log(`Announced ${item.gameId}/${item.update.id}`);
    }
}

main().catch(e => {
    console.error(e.message);
    process.exit(1);
});
