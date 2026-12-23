const assert = require('node:assert/strict');
const express = require('express');
const {chromium} = require('./dist/tmp/browser/node_modules/playwright-core');
const path = require('node:path');
const fixture = () => fetch('http://127.0.0.1:3302/fixture').then(r=>r.json());
const pages = [], browsers = [];
const ui = path.join(__dirname,'dist/tmp/browser-ui');
const app = express();
app.use(express.static(ui));
app.get('/room', (_,res)=>res.sendFile(path.join(ui,'index.html')));
app.listen(3300,'127.0.0.1');
require('./browser-fixture.cjs');

async function stats(page) {
    return page.evaluate(async () => {
        let audio = 0, video = 0, energy = 0;
        for (const pc of window.connections) {
            (await pc.getStats()).forEach(s => {
                if (s.type !== 'inbound-rtp') return;
                if (s.kind === 'video') video += s.framesDecoded || 0;
                if (s.kind === 'audio') {
                    audio += s.packetsReceived || 0;
                    energy += s.totalAudioEnergy || 0;
                }
            });
        }
        const playing = [...document.querySelectorAll('video')].filter(v =>
            !v.muted && !v.paused && v.videoWidth && v.srcObject?.getAudioTracks().some(t=>t.readyState==='live')).length;
        return {video,audio,energy,playing};
    });
}
async function run() {
    for (const channel of ['chrome','msedge']) {
        const browser = await chromium.launch({channel,headless:true,args:[
            '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
            '--allow-loopback-in-peer-connection','--webrtc-ip-handling-policy=default','--disable-background-networking','--disable-extensions','--mute-audio'
        ]});
        browsers.push(browser);
        console.log(channel,browser.version());
    }
    async function capture(page,name) {
        if (!process.env.QA_SCREENSHOTS) return;
        for(const width of [1280,390]) {
            await page.setViewportSize({width,height:840});
            await page.waitForTimeout(250);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            await page.screenshot({path:path.join(__dirname,'dist/tmp',name+width+'.jpg'),quality:80});
        }
        await page.setViewportSize({width:1340,height:880});
    }
    for (let i=0;i<4;i++) {
        const page = await browsers[i%2].newPage({viewport:{width:1340,height:880}});
        pages.push(page);
        page.setDefaultTimeout(9000);
        await page.addInitScript(()=>{
            window.connections = [];
            window.RTCPeerConnection = class extends RTCPeerConnection {
                constructor(...args) { super(...args); window.connections.push(this); }
            };
        });
        page.on('requestfailed',r=>console.log('failed',new URL(r.url()).pathname,r.failure()?.errorText));
        page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().split('?')[0].slice(0,85))});
        page.on('pageerror',e=>console.log('page error',i,e.name,e.message.slice(0,120)));
        page.on('dialog',async d=>{console.log('dialog',i,d.message().slice(0,100));await d.accept()});
        page.on('response',r=>{if(r.status()>=400) console.log(i,new URL(r.url()).pathname,r.status())});

        await page.goto('http://127.0.0.1:3300');
        if(!i) {
            await capture(page,'auth');
            await page.getByRole('button',{name:/Google/}).click();
            await page.getByText(/Google поки недоступний/).waitFor();
        }
        await page.locator('[type=email]').fill('p'+i+'@example.test');
        assert.equal(await page.locator('[type=text]').count(),0);
        if (!i) {
            await page.locator('[type=password]').fill('invalid');
            await page.locator('[type=submit]').click();
            await page.getByText('Use the fixture password').waitFor();
        }
        await page.locator('[type=password]').fill('mafia-test');
        await page.locator('[type=submit]').click();
        await page.getByPlaceholder('Ваше ім’я').clear();
        await page.getByPlaceholder('Ваше ім’я').fill('Player '+i);
        if(!i) await capture(page,'lobby');
        if (i) await page.getByPlaceholder(/Код кімнати/).fill((await fixture()).rooms[0].id);
        await page.getByRole('button',{name:i?'Приєднатися':'Створити кімнату'}).click();
        await page.waitForURL('**/room');
        await page.locator('aside').waitFor();
        console.log('joined',i);
    }
    await pages[1].reload();
    await pages[1].locator('aside').waitFor();
    let samples;
    for(let n=0;n<15;n++) {
        await pages[0].waitForTimeout(1000);
        samples=await Promise.all(pages.map(stats));
        if(samples.every(s=>s.playing===3 && s.energy>0)) break;
    }
    console.log('media',samples);
    await pages[1].locator('[data-camera="4"]').waitFor();
    await capture(pages[0],'room');
    let micOk = true;
    async function checkDead(page) {
        const sending = () => page.evaluate(()=>window.connections.some(pc=>pc.getSenders().some(s=>
            s.track?.kind==='audio' && s.track.readyState==='live' && s.track.enabled)));
        await page.waitForTimeout(500);
        console.log('dead mic active',await sending());
        micOk = !await sending();
        await page.reload();
        await page.locator('aside').waitFor();
        await page.waitForFunction(()=>window.connections.some(pc=>pc.connectionState==='connected'));
        await page.waitForTimeout(1700);
        console.log('dead mic after reload',await sending());
        micOk &&= !await sending();
    }
    await require('./browser-party.cjs')({pages,fixture,checkDead});
    await pages[0].waitForTimeout(2000);
    const restart = await Promise.all(pages.map(stats));
    console.log('restart media',restart);
    assert.ok(micOk && restart.every(s=>s.playing===3),'dead mic or restart video');
    const left = pages[3].waitForResponse(r=>r.request().method()==='DELETE' && r.url().endsWith('/leave'));
    const signedOut = pages[3].waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/auth/v1/logout');
    await pages[3].getByRole('button',{name:/Вийти з акаунта/}).click();
    await pages[3].waitForURL('http://127.0.0.1:3300/');
    assert.ok((await left).ok() && (await signedOut).ok());
    assert.ok(!(await fixture()).players_in_room.some(p=>p.user_id==='p3'));
    await pages[3].locator('[type=email]').waitFor();
    await pages[3].reload();
    await pages[3].locator('[type=email]').waitFor();
    assert.equal(await pages[3].evaluate(()=>localStorage.getItem('roomId')),null);

    assert.ok(samples.every(s=>s.playing===3 && s.energy>0 && s.video>0 && s.audio>0),'media incomplete');
    console.log('party passed, logout passed');
}
setTimeout(()=>{console.error('QA timeout');process.exit(2)},100000).unref();
run().catch(async e=>{
    console.error(e.stack.slice(0,900));
    for (const page of pages) console.log((await page.locator('body').innerText().catch(()=>'' )).slice(-430));
    process.exitCode=1;
}).finally(async()=>{
    await Promise.all(browsers.map(b=>b.close()));
    process.exit(process.exitCode||0);
});
