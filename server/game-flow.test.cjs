const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');

async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
}

// Only the Auth and PostgREST operations used by private games.
function localDatabase(tables) {
    return createServer(async (req, res) => {
        const { pathname, searchParams } = new URL(req.url, 'http://localhost');
        function send(value, status = 200) {
            res.writeHead(status, {'Content-Type': 'application/json'});
            res.end(JSON.stringify(value));
        }
        if (pathname === '/auth/v1/user') {
            const match = /^Bearer test-(p[0-9]+)$/.exec(req.headers.authorization || '');
            return match ? send({id: match[1]}) : send({message: 'invalid'}, 401);
        }
        const table = tables[pathname.split('/').pop()];
        if (!Array.isArray(table)) return send({message: pathname}, 404);
        let body = '';
        for await (const chunk of req) body += chunk;
        let rows = table.filter(row => [...searchParams].every(([key, value]) =>
            ['columns', 'select', 'order'].includes(key) || value === 'eq.' + row[key]));
        if (req.method === 'HEAD') {
            res.setHeader('Content-Range', '*/' + rows.length);
            return send([]);
        }
        if (req.method === 'POST') {
            rows = JSON.parse(body).map((row, i) => ({id: 'id-' + (table.length + i), ...row}));
            table.push(...rows);
        } else if (req.method === 'PATCH') {
            const changes = JSON.parse(body);
            rows.forEach(row => Object.assign(row, changes));
        } else if (req.method !== 'GET') return send({message: req.method}, 405);
        const columns = searchParams.get('select');
        if (columns && columns !== '*') {
            rows = rows.map(row => Object.fromEntries(columns.split(',').map(k => [k, row[k]])));
        }
        if (req.headers.accept?.includes('vnd.pgrst.object')) {
            return rows.length === 1 ? send(rows[0]) : send({message: 'Expected one row'}, 406);
        }
        send(rows);
    });
}

test('private game: eight players plus host, two nights, two votes and a civilian win', async t => {
    const tables = {rooms: [], players_in_room: [], users: []};
    const fs = require('node:fs');
    const path = require('node:path');
    const tmp = process.env.MAFIA_DATA_DIR = fs.mkdtempSync(path.join(__dirname,'dist','minute-test-'));
    const subscribe = (...ids) => fs.writeFileSync(path.join(tmp,'subscriptions.json'),
        JSON.stringify(Object.fromEntries(ids.map(id => [id,Date.now()+120000]))));
    const db = localDatabase(tables);
    process.env.SUPABASE_URL = await listen(db);
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test';
    process.env.DOTENV_CONFIG_PATH = require('node:path').join(__dirname, 'dist', 'unused.env');
    const {httpServer, io} = require('./dist/index.js');
    t.after(async () => {
        await io.close();
        db.close();
        require('./dist/game/history.js').closeHistory();
        fs.rmSync(tmp,{recursive:true,force:true});
    });
    const url = await listen(httpServer);
    async function post(user, path, data = {}, status = 200) {
        const res = await fetch(url + '/rooms' + path, {
            method: 'POST',
            headers: {'Content-Type': 'application/json', authorization: 'Bearer test-' + user},
            body: JSON.stringify(data),
        });
        const body = await res.json();
        assert.equal(res.status, status, path + ' ' + JSON.stringify(body));
        assert.equal(body.ok, status === 200);
        return body.data;
    }
    const host = 'p0';
    const {id} = await post(host, '', {playerName: host, roomSize: 'small'});
    for (let i = 1; i < 8; i++) {
        await post('p' + i, '/join', {roomId: id, playerName: 'p' + i});
    }
    const room = tables.rooms[0];
    const players = tables.players_in_room;
    const action = (user, name, data, status) => post(user, '/' + id + '/' + name, data, status);
    const advance = async phase => {
        await action(host, 'next-phase');
        assert.equal(room.phase, phase);
    };
    await action('p1', 'start', {}, 403);
    await action(host, 'start', {}, 400);
    await post('p8', '/join', {roomId: id, playerName: 'p8'});
    await post('p9', '/join', {roomId: id, playerName: 'p9'}, 400);
    await action(host, 'start');
    assert.equal(room.phase, 'role_distribution');
    const byRole = role => players.filter(p => p.role === role);
    const mafia = byRole('mafia');
    const civilians = byRole('civilian');
    assert.equal(mafia.length, 2);
    assert.equal(civilians.length, 3);
    await t.test('host has no role and sees no private roles', async () => {
        const res = await fetch(url + '/rooms/' + id + '/players', {
            headers: {authorization: 'Bearer test-' + host}
        });
        assert.equal(res.status, 200);
        const {data} = await res.json();
        assert.equal(data.length, 9);
        assert.deepEqual(data.filter(p => p.role).map(p => p.user_id), []);
        assert.equal(data.find(p => p.user_id === host).status, 'host');
    });
    await advance('introduction');
    for (let round = 0; round < 2; round++) {
        await advance('night');
        const targetUserId = civilians[round].user_id;
        const kill = {type: 'mafia_kill', targetUserId};
        await action(host, 'night-action', kill, 403);
        await action(mafia[round].user_id, 'night-action', {...kill, targetUserId: host}, 400);
        await action(targetUserId, 'night-action', kill, 403);
        await action(mafia[round].user_id, 'night-action', kill);
        await action(mafia[round].user_id, 'night-action', kill, 400);
        if (round === 0) {
            await action(byRole('doctor')[0].user_id, 'night-action', {type: 'doctor_heal', targetUserId});
        }
        await advance('morning');
        assert.equal(civilians[round].status, round ? 'dead' : 'alive');
        await advance('chaos');
        await action(host,'extra-minute',{},409);
        await advance('discussion');
        const phaseStart = Date.parse(room.phase_started_at);
        const extend = (uid,status) => action(uid,'extra-minute',{phaseStart},status);
        assert.equal(Date.parse(room.phase_ends_at)-phaseStart,60000);
        if (!round) {
            const user = civilians[2].user_id;
            await extend(user,403);
            subscribe(host,user,mafia[1].user_id);
            await extend(host,403);
            await action(user,'extra-minute',{phaseStart:phaseStart-1},409);
            await extend(user,200);
            assert.equal(Date.parse(room.phase_ends_at)-phaseStart,120000);
            await extend(mafia[1].user_id,409);
        } else {
            await extend(mafia[1].user_id,409);
        }
        await advance('defense');
        await advance('voting');
        const vote = {targetUserId: mafia[round].user_id};
        await action(host, 'vote', vote, 403);
        await action(mafia[round].user_id, 'vote', {targetUserId: host}, 400);
        if (round) await action(targetUserId, 'vote', vote, 403);
        for (const voter of civilians.filter(p => p.status === 'alive')) {
            await action(voter.user_id, 'vote', vote);
        }
    }
    await advance('end');
    assert.equal(room.status, 'finished');
    assert.equal(room.winner, 'civilians');
    assert.ok(mafia.every(p => p.status === 'dead'));
    await action(host, 'next-phase', {}, 400);
    await t.test('host restarts and mafia win at parity', async () => {
        await action(host, 'start');
        assert.equal(room.phase, 'role_distribution');
        assert.equal(room.status, 'playing');
        assert.equal(room.winner, null);
        assert.equal(room.day_number, 1);
        assert.ok(players.filter(p => p.user_id !== host).every(p => p.role && p.status === 'alive'));
        const killers = byRole('mafia');
        assert.equal(killers.length, 2);
        const victims = [...byRole('civilian'), ...byRole('detective')];
        await advance('introduction');
        for (let day = 1; day <= 2; day++) {
            await advance('night');
            assert.equal(room.day_number, day);
            const victim = victims.shift();
            const suspect = victims.shift();
            for (const killer of killers) {
                await action(killer.user_id, 'night-action', {
                    type: 'mafia_kill', targetUserId: victim.user_id,
                });
            }
            if (day === 1) {
                const doctor = byRole('doctor')[0];
                await action(doctor.user_id, 'night-action', {
                    type: 'doctor_heal', targetUserId: victim.user_id,
                });
                await action(byRole('lover')[0].user_id, 'night-action', {
                    type: 'lover_action', targetUserId: doctor.user_id,
                });
            }
            await advance('morning');
            assert.equal(victim.status, 'dead');
            await advance('chaos');
            await advance('discussion');
            if (day === 1) {
                subscribe(victim.user_id,killers[0].user_id);
                const request = {phaseStart:Date.parse(room.phase_started_at)};
                await action(victim.user_id,'extra-minute',request,403);
                await action(killers[0].user_id,'extra-minute',request);
            }
            await advance('defense');
            await advance('voting');
            for (const killer of killers) {
                await action(killer.user_id, 'vote', {targetUserId: suspect.user_id});
            }
        }
        await advance('end');
        assert.equal(room.status, 'finished');
        assert.equal(room.winner, 'mafia');
        assert.equal(players.filter(p => p.role && p.status === 'alive').length, 4);
        assert.ok(killers.every(p => p.status === 'alive'));
    });
    await t.test('large room needs eleven players plus a non-playing host', async () => {
        const {id: roomId} = await post(host, '', {playerName: host, roomSize: 'large'});
        for (let i = 1; i <= 10; i++) {
            await post('p' + i, '/join', {roomId, playerName: 'p' + i});
        }
        const start = '/' + roomId + '/start';
        await post(host, start, {}, 400);
        await post('p11', '/join', {roomId, playerName: 'p11'});
        await post('p12', '/join', {roomId, playerName: 'p12'}, 400);
        await post(host, start);
        const roster = players.filter(p => p.room_id === roomId);
        assert.equal(roster.find(p => p.user_id === host).role, null);
        assert.equal(roster.filter(p => p.role).length, 11);
        assert.equal(roster.filter(p => p.role === 'boss').length, 1);
        assert.equal(roster.filter(p => p.role === 'mafia').length, 2);
    });
});
