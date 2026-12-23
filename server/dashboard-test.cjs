// Run with the local build prepared by browser-test.ps1 after the game tests exit.
const assert = require('node:assert/strict');
const express = require('express');
const path = require('node:path');
const {chromium} = require('./dist/tmp/browser/node_modules/playwright-core');
const out = path.resolve(__dirname, '../screenshots');
const origin = 'http://127.0.0.1:3300';
const sections = ['profile','avatar','camera','frame','security','history','billing'];
const ui = path.join(__dirname,'dist/tmp/browser-ui');
require('node:fs').accessSync(path.join(ui,'index.html'));
express().use(express.static(ui))
    .get('/dashboard',(_,res)=>res.sendFile(path.join(ui,'index.html')))
    .listen(3300,'127.0.0.1');
require('./browser-fixture.cjs');
require('./dashboard-seed.cjs');

async function verifyUpdates(page) {
    const open = name => page.locator('[data-page="'+name+'"]:visible').first().click();
    const submit = page.locator('button[type=submit]:visible').first();
    const save = async () => {
        const response = page.waitForResponse(r => r.url().startsWith('http://127.0.0.1:3302/auth/v1/user')
            && r.request().method()==='PUT');
        await submit.click();
        assert.equal((await response).status(),200);
        await page.getByRole('status').filter({hasText:/Збережено/i}).waitFor();
    };
    const nickname = page.locator('[name=nickname]');
    const choices = {avatar:1, camera:2, frame:1};
    await open('profile');
    await nickname.fill('Марко');
    await save();
    for (const [section,index] of Object.entries(choices)) {
        await open(section);
        await page.locator('[data-choice="'+index+'"]').click();
        await save();
    }
    await open('security');
    const password = 'Local-only-1234!';
    await page.locator('[name=password]').fill(password);
    await page.locator('[name=confirm]').fill(password);
    await save();
    const login = value => page.request.post('http://127.0.0.1:3302/auth/v1/token?grant_type=password',
        {data:{email:'p0@example.test',password:value}});
    assert.equal((await login('mafia-test')).status(),400);
    assert.equal((await login(password)).status(),200);
    await page.goto(origin+'/dashboard');
    await page.reload();
    await open('profile');
    await nickname.waitFor();
    assert.equal(await nickname.inputValue(),'Марко');
    for (const [section,index] of Object.entries(choices)) {
        await open(section);
        await page.locator('[data-choice="'+index+'"][aria-pressed=true]').waitFor();
    }
    console.log('Saved profile, style, password and reload verified');
}

async function verifyClub(page,capture) {
    const open = name => page.locator('[data-page="'+name+'"]:visible').first().click();
    await open('avatar');
    const png = await page.evaluate(()=>{
        const canvas = document.createElement('canvas');
        canvas.width=600;canvas.height=400;
        const ctx=canvas.getContext('2d');
        const sky=ctx.createLinearGradient(0,0,0,400);
        sky.addColorStop(0,'#203060');sky.addColorStop(1,'#f99281');
        ctx.fillStyle=sky;ctx.fillRect(0,0,600,400);
        ctx.fillStyle='#ffdc8b';ctx.beginPath();ctx.arc(300,176,74,0,2*Math.PI);ctx.fill();
        for(let i=0;i<2;i++){
            ctx.fillStyle=i?'#14243a':'#39385f';
            ctx.beginPath();ctx.moveTo(0,400);
            for(let x=0;x<=600;x+=50)ctx.lineTo(x,225+i*60+Math.sin(x/45+i*3)*40);
            ctx.lineTo(600,400);ctx.fill();
        }
        return canvas.toDataURL().split(',')[1];
    });
    await page.locator('.avatarCrop input[type=file]').setInputFiles({
        name:'sunset.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
    });
    const preview=page.locator('.avatarCrop canvas');
    await preview.waitFor();
    await page.locator('.avatarCrop input[type=range]').press('PageUp');
    const before=await preview.evaluate(el=>el.toDataURL());
    await preview.hover();
    await page.mouse.down();
    await page.mouse.move(...await preview.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return [r.x+r.width/2+24,r.y+r.height/2+8];
    }),{steps:4});
    await page.mouse.up();
    await page.waitForFunction(value=>document.querySelector('.avatarCrop canvas').toDataURL()!==value,before);
    await capture('crop');
    await page.getByRole('button',{name:'Застосувати фото'}).click();
    await page.locator('button[type=submit]:visible').first().click();
    await page.getByRole('status').filter({hasText:/Збережено/i}).waitFor();
    await page.reload();
    await open('avatar');
    const custom=page.locator('img[data-avatar=custom]').first();
    await custom.waitFor();
    assert.deepEqual(await custom.evaluate(async img=>{
        await img.decode();
        return [img.naturalWidth,img.naturalHeight];
    }),[256,256]);

    await open('billing');
    await page.locator('[data-buy=club]').click();
    await page.locator('[data-equip=halo]').click();
    const halo=page.locator('[data-equip=halo][aria-pressed=true]');
    await halo.waitFor();
    await page.reload();
    await open('billing');
    await halo.waitFor();
    await capture('club');
    await open('history');
    await page.locator('[data-match]').first().waitFor();
    await page.locator('[data-match]').first().evaluate(el => { el.open = true; });
    const like=page.locator('[data-vote="1"]').first();
    await like.click();
    await page.locator('[data-vote="1"][aria-pressed=true]').first().waitFor();
    await page.reload();
    await open('history');
    await page.locator('[data-match]').first().evaluate(el => { el.open = true; });
    await page.locator('[data-vote="1"][aria-pressed=true]').first().waitFor();
    console.log('Custom avatar, club, frame, game history and trust verified');
}
async function run(channel, viewport, mobile) {
    const browser = await chromium.launch({channel, headless:true});
    try {
        const page = await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
        await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
            ? route.continue() : route.abort());
        page.setDefaultTimeout(7000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(origin);
        await page.locator('[type=email]').fill(mobile?'p1@example.test':'p0@example.test');
        await page.locator('[type=password]').fill('mafia-test');
        await page.locator('[type=submit]').click();
        await page.getByRole('button',{name:/Кабінет/i}).click();
        const menu = page.locator('[aria-label="Меню"]');
        const capture = async name => {
            await page.evaluate(async () => {await document.fonts.ready;window.scrollTo(0,0)});
            await page.waitForTimeout(300);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow');
            await page.screenshot({path:path.join(out,name+'-'+(mobile?'mobile':'desktop')+'.png'),
                animations:'disabled',fullPage:true});
            console.log(channel,name);
        };
        for(const name of sections) {
            if(mobile) {
                await menu.click();
                if(name==='profile') await capture('menu');
            }
            const link = page.locator('[data-page="'+name+'"]:visible').first();
            await link.click();
            if(mobile) await link.waitFor({state:'hidden'});
            await capture(name);
        }
        if(!mobile) { await verifyUpdates(page); await verifyClub(page,capture); }
        assert.deepEqual(errors,[]);
    } finally {
        await browser.close();
    }
}
(async()=>{
    await run('chrome',{width:1440,height:940},false);
    await run('msedge',{width:390,height:844},true);
})().then(()=>process.exit(0),err=>{console.error(err);process.exit(1)});
