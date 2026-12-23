// Local QA only. Run after npm run build. All data is synthetic and in memory.
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const host = '127.0.0.1';
const port = Number(process.env.FIXTURE_API_PORT || 3301);
const authPort = Number(process.env.FIXTURE_DB_PORT || 3302);
const origin = 'http://127.0.0.1:3300';
process.env.MAFIA_DATA_DIR = require('node:fs').mkdtempSync(require('node:path').join(__dirname,'dist/tmp/club-'));
process.env.MAFIA_DEMO = '1';
const tables = {rooms: [], players_in_room: [], users: []};
const sessions = new Map();
const profiles = new Map();
profiles.set('p2', {mafiaStyle:{camera:4,avatar:2,frame:1}});
const passwords = new Map();
const serviceKey = randomUUID();
const now = () => new Date().toISOString();

function addUser(email, name) {
    const user = {id: 'p' + tables.users.length, email, name, created_at: now(),
        wins: 0, losses: 0, games_played: 0, is_premium: false};
    tables.users.push(user);
    return user;
}
for (let i = 0; i < 11; ++i) addUser('p' + i + '@example.test', 'Player ' + i);

function authUser({id, email, name, created_at}) {
    return {id, email, created_at, aud: 'authenticated', role: 'authenticated',
        app_metadata: {provider: 'email'}, user_metadata: {name, ...profiles.get(id)}};
}

function rest(req, path, params, body, send, res) {
    const table = tables[path.slice('/rest/v1/'.length)];
    if (!Array.isArray(table)) return send({message:'Unknown table'}, 404);
    let rows = table.filter(row => [...params].every(([key, value]) => {
        if (['columns','order','select','limit'].includes(key)) return true;
        if (value.startsWith('in.(')) return value.slice(4,-1).split(',').includes(String(row[key]));
        return value === 'eq.' + row[key];
    }));
    if (params.has('order')) {
        const [key, dir] = params.get('order').split('.');
        rows.sort((a,b) => String(a[key]).localeCompare(String(b[key])) * (dir === 'desc' ? -1 : 1));
    }
    if (params.has('limit')) rows = rows.slice(0, Number(params.get('limit')));
    if (req.method === 'HEAD') {
        res.setHeader('Content-Range', '*/' + rows.length);
        return send([]);
    }
    if (req.method === 'POST') {
        rows = [body].flat().map(row => ({
            id: randomUUID(), created_at: now(), joined_at: now(), ...row
        }));
        if (table === tables.players_in_room && rows.some(r => table.some(p =>
            p.room_id === r.room_id && p.user_id === r.user_id))) {
            return send({code:'23505',message:'Already joined'}, 409);
        }
        table.push(...rows);
    } else if (req.method === 'PATCH') {
        rows.forEach(row => Object.assign(row, body));
    } else if (req.method === 'DELETE') {
        for (const row of rows) table.splice(table.indexOf(row), 1);
    } else if (req.method !== 'GET') return send({}, 405);
    const columns = params.get('select');
    if (columns && columns !== '*') {
        rows = rows.map(r => Object.fromEntries(columns.split(',').map(k => [k, r[k] ?? null])));
    }
    if (req.headers.accept?.includes('vnd.pgrst.object')) {
        return rows.length === 1 ? send(rows[0]) : send({message:'Expected one row'}, 406);
    }
    return send(rows);
}

const db = http.createServer(async (req, res) => {
    const {pathname, searchParams} = new URL(req.url, 'http://localhost');
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin === origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
    }
    const send = (data, status = 200) => {
        res.writeHead(status, {'Content-Type':'application/json'});
        res.end(JSON.stringify(data));
    };
    try {
        if (req.method === 'OPTIONS') return send({});
        if (pathname === '/auth/v1/settings') return send({external:{google:false}});
        if (pathname === '/fixture' && req.method === 'GET' && !req.headers.origin) return send(tables);
        let raw = '';
        for await (const part of req) raw += part;
        const body = raw ? JSON.parse(raw) : {};
        const token = req.headers.authorization?.replace(/^Bearer /i, '');
        if (pathname.startsWith('/rest/v1/') && token === serviceKey)
            return rest(req, pathname, searchParams, body, send, res);
        if (pathname === '/auth/v1/logout') {
            sessions.delete(token);
            return send({});
        }
        if (pathname === '/auth/v1/user' && sessions.has(token)) {
            const user = sessions.get(token);
            if (req.method === 'PUT') {
                if (body.password !== undefined) {
                    if (typeof body.password !== 'string' || body.password.length < 6)
                        return send({message:'Password too short'}, 422);
                    passwords.set(user.id, body.password);
                }
                if (body.data) profiles.set(user.id, {...profiles.get(user.id), ...body.data});
            }
            return send(authUser(user));
        }
        if (pathname === '/auth/v1/token' || pathname === '/auth/v1/signup') {
            const email = String(body.email || '').toLowerCase();
            let user = tables.users.find(u => u.email === email);
            if (searchParams.get('grant_type') === 'refresh_token') {
                user = sessions.get(body.refresh_token);
            } else {
                if (body.password !== (passwords.get(user?.id) ?? 'mafia-test'))
                    return send({message:'Use the fixture password'}, 400);
                if (pathname === '/auth/v1/signup' && !user && email.endsWith('@example.test'))
                    user = addUser(email, body.data?.name || email.split('@')[0]);
            }
            if (user) {
                const access_token = randomUUID();
                sessions.set(access_token, user);
                return send({access_token, refresh_token: access_token, token_type: 'bearer',
                    expires_in: 3600, user: authUser(user)});
            }
        }
        send({message:'Local fixture only'}, 401);
    } catch {
        send({message:'Unsupported fixture request'}, 400);
    }
});

db.listen(authPort, host, () => {
    Object.assign(process.env, {
        DOTENV_CONFIG_PATH: require('node:path').join(__dirname, 'dist', 'unused.env'),
        SUPABASE_URL: 'http://' + host + ':' + authPort,
        SUPABASE_SERVICE_ROLE_KEY: serviceKey,
        CLIENT_ORIGINS: origin, LIVEKIT_API_KEY: 'devkey', LIVEKIT_API_SECRET: 'secret',
    });
    const {httpServer} = require('./dist/index.js');
    httpServer.listen(port, host, () => console.log('Local fixture ready', port, authPort));
});
