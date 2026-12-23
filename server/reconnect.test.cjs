const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { io: connect } = require('node:module').createRequire(
    require.resolve('../client/package.json')
)('socket.io-client');

async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
}

test('two clients: dropped transport, automatic reconnect and duplicate join', {timeout: 60000}, async t => {
    const room = { id: 'demo', admin_id: 'a', status: 'playing', phase_index: 0 };
    const players = ['a', 'b'].map(user_id => ({
        user_id, room_id: room.id, connection_status: 'connected'
    }));
    const writes = [];
    let releaseDisconnect;
    const disconnected = new Promise(resolve => { releaseDisconnect = resolve; });
    const auth = [];
    const stub = createServer(async (req, res) => {
        const { pathname, searchParams } = new URL(req.url, 'http://localhost');
        function reply(data, status = 200) {
            res.writeHead(status, {'Content-Type': 'application/json'});
            res.end(JSON.stringify(data));
        }
        if (pathname === '/auth/v1/user') {
            const user = players.find(p => req.headers.authorization === 'Bearer test-' + p.user_id);
            if (!user) return reply({message: 'invalid'}, 401);
            auth.push(user.user_id);
            return reply({id: user.user_id});
        }
        if (pathname === '/rest/v1/rooms' && searchParams.get('id') === 'eq.demo') {
            if (req.method === 'PATCH') {
                let body = '';
                for await (const chunk of req) body += chunk;
                Object.assign(room, JSON.parse(body));
                return reply([]);
            }
            await delay(15);
            return reply([room]);
        }
        if (pathname !== '/rest/v1/players_in_room' || searchParams.get('room_id') !== 'eq.demo')
            return reply({}, 404);
        if (!searchParams.has('user_id')) return reply([
            {user_id: 'a', role: 'mafia', is_alive: true},
            {user_id: 'b', role: 'civilian', is_alive: true},
            {user_id: 'c', role: 'civilian', is_alive: true},
        ]);
        const player = players.find(p => searchParams.get('user_id') === 'eq.' + p.user_id);
        if (req.method === 'PATCH' && player) {
            let body = '';
            for await (const chunk of req) body += chunk;
            const change = JSON.parse(body);
            if (change.connection_status === 'disconnected') await disconnected;
            Object.assign(player, change);
            writes.push([player.user_id, player.connection_status]);
            return reply([]);
        }
        reply(player ? [player] : []);
    });
    process.env.SUPABASE_URL = await listen(stub);
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test';
    process.env.DOTENV_CONFIG_PATH = require('node:path').join(__dirname, 'dist', 'unused.env');

    const { httpServer, io } = require('./dist/index.js');
    const url = await listen(httpServer);
    const clients = [];
    t.after(async () => {
        for (const socket of io.sockets.sockets.values()) socket.data.roomId = undefined;
        clients.forEach(s => s.disconnect());
        await io.close();
        stub.close();
    });
    function client(id) {
        const socket = connect(url, {
            forceNew: true, transports: ['websocket'], auth: {token: 'test-' + id},
            reconnectionDelay: 300, randomizationFactor: 0
        });
        clients.push(socket);
        socket.on('connect', () => socket.emit('join-room', room.id));
        return socket;
    }
    const a = client('a');
    assert.deepEqual(await once(a, 'room-peers'), [[]]);
    const initialJoin = once(a, 'peer-joined');
    const b = client('b');
    const peers = [[{socketId: a.id, userId: 'a'}]];
    assert.deepEqual(await once(b, 'room-peers'), peers);
    await initialJoin;
    const oldId = b.id;
    const events = [];
    a.onAny(event => events.push(event));
    const paused = once(a, 'game-connection-paused');
    const restored = once(a, 'player-reconnected');
    const state = once(b, 'room-connection-state');
    const snapshot = once(b, 'room-peers');
    b.once('connect', () => b.emit('join-room', room.id));
    b.once('connect', () => setTimeout(releaseDisconnect, 150));
    b.io.engine.close();
    assert.deepEqual(await paused, [{userId: 'b'}]);
    assert.equal(events[0], 'peer-left', 'join overtook unfinished disconnect');
    assert.deepEqual(await restored, [{userId: 'b'}]);
    assert.deepEqual(await snapshot, peers);
    assert.notEqual(b.id, oldId);
    await delay(150);
    assert.deepEqual(auth, ['a', 'b', 'b']);
    assert.deepEqual(events, ['peer-left', 'player-disconnected', 'game-connection-paused',
        'peer-joined', 'player-reconnected', 'game-connection-resumed']);
    const connectedState = [{paused: false, decision: null, disconnectedPlayerIds: []}];
    assert.deepEqual(await state, connectedState);
    assert.deepEqual(writes, [['a','connected'], ['b','connected'],
        ['b','disconnected'], ['b','connected']]);
    assert.equal(io.sockets.adapter.rooms.get(room.id).size, 2);

    async function advance() {
        const result = await fetch(url + '/rooms/demo/next-phase', {
            method: 'POST', headers: {Authorization: 'Bearer test-a'},
        });
        assert.equal(result.status, 200);
    }
    async function pause() {
        const snapshot = once(b, 'room-connection-state', {signal: AbortSignal.timeout(2000)});
        a.emit('connection-decision', 'pause');
        assert.deepEqual(await snapshot, [{paused: true, decision: 'pause', disconnectedPlayerIds: []}]);
    }
    await pause();
    const blocked = await fetch(url + '/rooms/demo/next-phase', {
        method: 'POST', headers: {Authorization: 'Bearer test-a'},
    });
    assert.equal(blocked.status, 409);
    const manualResume = once(b, 'game-connection-resumed');
    a.emit('connection-decision', 'continue');
    await manualResume;
    await advance();
    assert.equal(room.phase, 'introduction');
    const manualDeadline = Date.parse(room.phase_ends_at);
    await pause();
    const dropped = once(a, 'player-disconnected');
    b.disconnect();
    await dropped;
    const restoredPause = once(b, 'room-connection-state');
    b.connect();
    assert.deepEqual(await restoredPause, [{paused: true, decision: 'pause', disconnectedPlayerIds: []}]);
    b.emit('connection-decision', 'continue');
    await delay(100);
    assert.equal(Date.parse(room.phase_ends_at), manualDeadline, 'non-admin cannot resume');
    const manualChanged = once(b, 'phase-changed');
    const manualResumed = once(b, 'game-connection-resumed');
    a.emit('connection-decision', 'continue');
    await manualResumed;
    assert.ok(Date.parse((await manualChanged)[0].phaseEndsAt) > manualDeadline);
    const initialDeadline = Date.parse(room.phase_ends_at);
    const secondPause = once(a, 'game-connection-paused');
    b.disconnect();
    await secondPause;
    const waiting = once(a, 'game-connection-paused');
    a.emit('connection-decision', 'wait');
    assert.deepEqual(await waiting, [{userId: 'b'}]);
    const rejected = await fetch(url + '/rooms/demo/next-phase', {
        method: 'POST', headers: {Authorization: 'Bearer test-a'},
    });
    assert.equal(rejected.status, 409);
    assert.equal(room.phase, 'introduction');
    const resumed = once(a, 'game-connection-resumed');
    const changed = once(a, 'phase-changed');
    const afterWait = once(b, 'room-connection-state');
    b.connect();
    await resumed;
    assert.deepEqual(await afterWait, connectedState);
    assert.equal(players[1].connection_status, 'connected');
    assert.ok(Date.parse(room.phase_ends_at) > initialDeadline);
    assert.equal((await changed)[0].phaseEndsAt, room.phase_ends_at);
    await advance();
    assert.equal(room.phase, 'night');
});
