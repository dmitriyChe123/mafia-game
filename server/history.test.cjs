const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('game history survives restart, isolates participants and counts each vote once', t => {
    const root = path.join(__dirname,'dist','tmp');
    fs.mkdirSync(root,{recursive:true});
    const dir = fs.mkdtempSync(path.join(root,'history-'));
    t.after(() => {
        fs.unlinkSync(path.join(dir,'history.sqlite'));
        fs.rmdirSync(dir);
    });
    const run = code => {
        const result = spawnSync(process.execPath,['-e',`
            const assert = require('node:assert/strict');
            const {recordGame,getHistory,ratePlayer} = require('./dist/game/history');
            const players = Array.from({length:8},(_,i)=>({
                user_id:'p'+i,display_name:'Name '+i,role:i<2?'mafia':'civilian'
            })).concat({user_id:'host',role:null});
            ${code}`],{cwd:__dirname,env:{...process.env,MAFIA_DATA_DIR:dir},encoding:'utf8'});
        assert.equal(result.status,0,result.stderr);
    };
    run(`
        assert.equal(recordGame('g','mafia',players),true);
        assert.equal(recordGame('g','civilians',players),false);
        assert.equal(getHistory('host').games.length,0);
        assert.equal(getHistory('p0').mmr,1016);
        assert.equal(getHistory('p2').mmr,984);
        const game=getHistory('p2').games[0];
        assert.equal(game.won,false);
        assert.equal(game.role,'civilian');
        assert.equal(game.peers.length,7);
        assert.deepEqual(game.peers[0],{id:'p0',name:'Name 0',vote:0});
        for (const [from,to] of [['p0','p0'],['host','p0'],['p0','host'],['outsider','p0']])
            assert.equal(ratePlayer(from,'g',to,1),false);
        assert.equal(ratePlayer('p2','fake','p0',1),false);
        assert.equal(ratePlayer('p2','g','p0','1'),false);
        assert.ok(ratePlayer('p2','g','p0',1));
        assert.ok(ratePlayer('p2','g','p0',1));
    `);
    run(`
        assert.equal(getHistory('p0').likes,1);
        assert.equal(getHistory('p0').trust,60);
        assert.equal(getHistory('p2').games[0].peers[0].vote,1);
        assert.equal(getHistory('p3').games[0].peers[0].vote,0);
        assert.ok(ratePlayer('p2','g','p0',-1));
        assert.equal(getHistory('p0').likes,0);
        assert.equal(getHistory('p0').trust,40);
        assert.ok(ratePlayer('p2','g','p0',0));
        assert.equal(getHistory('p0').trust,50);
        assert.ok(recordGame('g2','civilians',players.slice(0,4)));
        assert.equal(getHistory('p0').games[0].delta,0);
        assert.equal(getHistory('p0').games.length,2);
        assert.equal(getHistory('p0').mmr,1016);
    `);
});
