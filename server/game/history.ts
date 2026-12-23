import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

type Player = { user_id: string; display_name?: string | null; role: string | null };
let connection: DatabaseSync | undefined;

export function closeHistory() {
    connection?.close();
    connection = undefined;
}

function database() {
    if (connection) return connection;
    const dir = process.env.MAFIA_DATA_DIR;
    if (dir) mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(dir ? join(dir, 'history.sqlite') : ':memory:');
    db.exec(`
        PRAGMA busy_timeout = 3000;
        CREATE TABLE IF NOT EXISTS results (
            game TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL,
            ended TEXT NOT NULL, role TEXT NOT NULL, won INTEGER NOT NULL, delta INTEGER NOT NULL,
            PRIMARY KEY (game, player)
        );
        CREATE INDEX IF NOT EXISTS by_player ON results(player, ended);
        CREATE TABLE IF NOT EXISTS reactions (
            game TEXT NOT NULL, voter TEXT NOT NULL, target TEXT NOT NULL,
            vote INTEGER NOT NULL CHECK(vote IN (1,-1)),
            PRIMARY KEY (game, voter, target),
            FOREIGN KEY (game,voter) REFERENCES results(game,player),
            FOREIGN KEY (game,target) REFERENCES results(game,player),
            CHECK(voter <> target)
        );
        CREATE INDEX IF NOT EXISTS by_target ON reactions(target);
    `);
    connection = db;
    return db;
}

function rating(id: string) {
    return Number(database().prepare('SELECT 1000 + COALESCE(SUM(delta),0) AS score FROM results WHERE player=?').get(id)?.score);
}

// Called only by endGame, using the immutable game ID generated at start.
export function recordGame(gameId: string, winner: 'mafia' | 'civilians', players: Player[]) {
    const active = players.filter(p => p.role);
    if (!gameId || active.length < 2 || new Set(active.map(p => p.user_id)).size !== active.length) return false;
    const db = database();
    db.exec('BEGIN IMMEDIATE');
    try {
        if (db.prepare('SELECT 1 FROM results WHERE game=?').get(gameId)) {
            db.exec('ROLLBACK');
            return false;
        }
        const scores = active.map(p => ({
            ...p, mmr: rating(p.user_id), mafia: p.role === 'mafia' || p.role === 'boss'
        }));
        const ended = new Date().toISOString();
        const add = db.prepare('INSERT INTO results(game,player,name,ended,role,won,delta) VALUES(?,?,?,?,?,?,?)');
        for (const [index,p] of scores.entries()) {
            const opponents = scores.filter(other => other.mafia !== p.mafia);
            const average = opponents.reduce((total,o) => total + o.mmr,0) / opponents.length;
            const expected = 1 / (1 + 10 ** ((average - p.mmr) / 400));
            const won = Number(p.mafia === (winner === 'mafia'));
            // Small test tables are unranked. Elo compares each player with their opposing team.
            const ranked = (active.length === 8 || active.length === 11) && opponents.length;
            const delta = ranked ? Math.round(32 * (won - expected)) : 0;
            add.run(gameId, p.user_id, p.display_name?.trim().slice(0,64) || 'Гравець ' + (index+1),
                ended, p.role!, won, delta);
        }
        db.exec('COMMIT');
        return true;
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }
}

export function ratePlayer(userId: string, gameId: string, targetId: string, vote: unknown) {
    if (typeof gameId !== 'string' || typeof targetId !== 'string' || userId === targetId ||
        (vote !== 1 && vote !== -1 && vote !== 0)) return false;
    const db = database();
    const members = db.prepare('SELECT COUNT(*) AS n FROM results WHERE game=? AND player IN (?,?)')
        .get(gameId,userId,targetId);
    if (members?.n !== 2) return false;
    if (vote === 0) db.prepare('DELETE FROM reactions WHERE game=? AND voter=? AND target=?').run(gameId,userId,targetId);
    else db.prepare(`INSERT INTO reactions(game,voter,target,vote) VALUES(?,?,?,?)
        ON CONFLICT(game,voter,target) DO UPDATE SET vote=excluded.vote`).run(gameId,userId,targetId,vote);
    return true;
}

export function getHistory(userId: string) {
    const db = database();
    const counts = db.prepare('SELECT SUM(vote=1) AS likes, SUM(vote=-1) AS dislikes FROM reactions WHERE target=?').get(userId);
    const likes = Number(counts?.likes ?? 0), dislikes = Number(counts?.dislikes ?? 0);
    // Two prior positive and negative reactions soften the first votes.
    const trust = Math.round(100 * (likes + 2) / (likes + dislikes + 4));
    const peers = db.prepare(`SELECT p.player AS id,p.name,COALESCE(r.vote,0) AS vote FROM results p
        LEFT JOIN reactions r ON p.game=r.game AND r.voter=? AND r.target=p.player
        WHERE p.game=? AND p.player<>? ORDER BY p.name,p.player`);
    const games = db.prepare(`SELECT game AS id,ended AS endedAt,role,won,delta FROM results
        WHERE player=? ORDER BY ended DESC,rowid DESC`).all(userId).map(row => ({
            id: String(row.id), endedAt: String(row.endedAt), role: String(row.role),
            won: Boolean(row.won), delta: Number(row.delta),
            peers: peers.all(userId,String(row.id),userId).map(p => ({
                id: String(p.id), name: String(p.name), vote: Number(p.vote)
            }))
        }));
    return { mmr: rating(userId), trust, likes, dislikes, games };
}
