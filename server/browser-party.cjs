'use strict';

const assert = require('node:assert/strict');

async function play({ pages, fixture, checkDead }) {
    assert.equal(pages.length, 4);
    assert.equal(new Set(pages.map(page => page.context())).size, 4);
    const host = pages[0];
    const { rooms, users } = await fixture();
    const roomId = rooms.find(r => r.admin_id === 'p0' && r.status === 'waiting')?.id;
    assert.ok(roomId, 'Missing waiting room owned by p0');

    const sidebar = page => page.locator('aside');
    const button = (page, name) => sidebar(page).getByRole('button', { name });
    const pageFor = player => pages[Number(player.user_id.slice(1))];
    const nameOf = player => player.display_name?.trim() ||
        users.find(user => user.id === player.user_id).name.trim();

    async function postViaClick(page, locator, action) {
        const [response] = await Promise.all([
            page.waitForResponse(res => res.request().method() === 'POST' &&
                new URL(res.url()).pathname === '/rooms/' + roomId + '/' + action),
            locator.click(),
        ]);
        assert.equal(response.status(), 200, action + ' returned ' + response.status());
        console.log('action', action);
    }
    async function advance(phase, label = /Наступна фаза/) {
        const start = phase === 'role_distribution';
        await postViaClick(host, button(host, label), start ? 'start' : 'next-phase');
        const state = await fixture(); console.log('phase',phase);
        const room = state.rooms.find(r => r.id === roomId);
        assert.equal(room.phase, phase);
        assert.equal(room.status, phase === 'end' ? 'finished' : 'playing');
        const players = state.players_in_room.filter(p => p.room_id === roomId);
        assert.equal(players.length, 4);
        if (start) {
            assert.equal(room.winner, null);
            assert.ok(players.every(p => p.role && p.status === 'alive'));
            await Promise.all(pages.map(page =>
                sidebar(page).getByText('Роздача ролей', { exact: true }).waitFor()));
        }
        return { room, players };
    }
    const { players } = await advance('role_distribution', /Старт гри/);
    const mafia = players.find(p => p.role === 'mafia');
    const detective = players.find(p => p.role === 'detective');
    const victim = players.find(p => p.role === 'civilian' && p.user_id !== 'p0');
    assert.ok(mafia && detective && victim);
    await advance('introduction');
    await button(host,/Пауза/).click();
    await button(host,/Продовжити/).click();
    await button(host,/Пауза/).waitFor();
    await advance('night');
    await Promise.all(pages.map(async page => {
        await sidebar(page).getByText(/Камери й мікрофони вимкнено/).waitFor();
        await page.locator('.mafia-room video').first().waitFor({state:'detached'});
        await page.waitForFunction(() => window.connections.length > 0 &&
            window.connections.every(pc => pc.connectionState === 'closed' ||
                pc.getSenders().every(sender => !sender.track ||
                    sender.track.readyState === 'ended' || !sender.track.enabled)));
    }));
    for (const [actor, target] of [[detective, mafia], [mafia, victim]]) {
        const page = pageFor(actor);
        await postViaClick(page, sidebar(page).getByRole('button', {
            name: nameOf(target), exact: true,
        }), 'night-action');
        await sidebar(page).getByText(/Дію передано/).waitFor();
    }
    const morning = await advance('morning');
    assert.deepEqual(morning.players.filter(p => p.status === 'dead').map(p => p.user_id),
        [victim.user_id]);
    await checkDead(pageFor(victim));
    for (const phase of ['chaos', 'discussion', 'defense', 'voting']) await advance(phase);
    for (const voter of morning.players.filter(p => p.status === 'alive')) {
        const page = pageFor(voter);
        const choice = voter.user_id === mafia.user_id ? button(page, /Утриматись/) :
            sidebar(page).getByText(nameOf(mafia), { exact: true }).locator('xpath=ancestor::button');
        await postViaClick(page, choice, 'vote');
        await sidebar(page).getByText(/Голос враховано/).waitFor();
    }
    const result = await advance('end');
    assert.equal(result.room.winner, 'civilians');
    assert.equal(result.players.find(p => p.user_id === mafia.user_id).status, 'dead');
    await Promise.all(pages.map(page => sidebar(page).getByText(/Перемогли мирні/).waitFor()));
    await advance('role_distribution', /Зіграти ще раз/);
    await Promise.all(pages.map(page => sidebar(page).getByText(/Перемогли мирні/).waitFor({ state: 'hidden' })));
}

module.exports = play;
